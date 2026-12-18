type RequisitionState = "待审核" | "已通过" | "已驳回" | "已生成订单" | "已取消";

interface Requisition extends BaseModel {
	/** 申请编码，格式 SQ{unix} */
	code: string;
	/** 申请标题 */
	title: string;
	/** 申请人主键 */
	applicantId: number;
	/** 申请人姓名快照 */
	applicantName: string;
	/** 期望到货日 */
	expectDate: Date;
	/** 申请状态 */
	state: RequisitionState;
	/** 预估总额（元） */
	estimatedAmount: number;
	/** 备注 */
	remark: string;
	/** 审核人主键 */
	reviewerId?: number;
	/** 审核人姓名快照 */
	reviewerName?: string;
	/** 审核时间 */
	reviewedAt?: Date;
	/** 驳回原因 */
	rejectReason: string;
	/** 已生成的采购订单数量 */
	orderCount: number;
}

interface RequisitionItem extends BaseModel {
	/** 所属申请主键 */
	requisitionId: number;
	/** 建议供应商主键 */
	supplierId: number;
	/** 建议供应商名称快照 */
	supplierName: string;
	/** 平台商品 SPU 主键 */
	goodsId: number;
	/** 平台商品 SKU 主键 */
	skuId: number;
	/** 商品名称快照 */
	name: string;
	/** 规格快照 */
	spec: string;
	/** 单位快照 */
	unit: UnitName;
	/** 申请数量 */
	quantity: number;
	/** 预估单价（元） */
	price: number;
	/** 小计金额（元） */
	amount: number;
	/** 来源询价单主键，仅询价定标生成的申请行有值 */
	inquiryId?: number;
	/** 来源询价单编码快照 */
	inquiryCode?: string;
	/** 来源报价单主键 */
	quoteId?: number;
}

/** 种子数据中已生成订单的申请，用于构造采购订单 */
interface RequisitionOrderSeed {
	/** 申请主键 */
	requisitionId: number;
	/** 申请编码 */
	requisitionCode: string;
	/** 期望到货日 */
	expectDate: Date;
	/** 申请明细（已落库，含主键） */
	item: RequisitionItem;
}

/** 申请明细草稿：金额由数量与单价推导 */
type RequisitionItemDraft = Omit<RequisitionItem, "id" | "requisitionId" | "amount" | "status" | "createdAt">;

/**
 * 计算申请明细小计金额
 *
 * @param draft 申请明细草稿
 *
 * @returns 小计金额
 */
function draftAmount(draft: RequisitionItemDraft): number {
	return draft.quantity * draft.price;
}

/**
 * 初始化采购申请种子数据：待审核、已通过、已驳回各一条，已生成订单四条（对应四张采购订单）
 *
 * 第四条「已生成订单」的申请被供应商拒绝，用于演示「已拒绝订单重新下单」的逆向流程。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 已生成订单的申请快照，用于构造采购订单
 */
async function initRequisition(createdAt: Date, status: boolean): Promise<RequisitionOrderSeed[]> {
	const [goodsList, skus, suppliers] = await Promise.all([
		db.goods.orderBy(TABLE_COLUMN.KEY.ID).toArray(),
		db.skus.toArray(),
		db.suppliers.toArray(),
	]);

	if (goodsList.length < 3) return [];

	const iphone = goodsList[0]!;
	const airConditioner = goodsList[1]!;
	const laptop = goodsList[2]!;

	// 申请行必须归属经营对应品类的合作供应商，避免出现「苹果卖空调」的数据
	const supplierOf = (keyword: string): Optional<Supplier> =>
		suppliers.find((supplier) => supplier.name.includes(keyword) && supplier.state === SUPPLIER_INFO.STATE[1]);

	const apple = supplierOf("苹果");
	const haier = supplierOf("海尔");
	const lenovo = supplierOf("联想");

	if (apple === undefined || haier === undefined || lenovo === undefined) return [];

	/**
	 * 取出指定商品的第 N 个 SKU
	 *
	 * @param goodsId 商品主键
	 * @param index SKU 序号
	 *
	 * @returns SKU（不存在时为 undefined）
	 */
	const skuOf = (goodsId: number, index: number): Optional<Sku> =>
		skus.filter((sku) => sku.goodsId === goodsId)[index];

	const iphoneBlack = skuOf(iphone.id, 0);
	const iphoneCyan = skuOf(iphone.id, 1);
	const airConditionerSku = skuOf(airConditioner.id, 0);
	const laptopBasic = skuOf(laptop.id, 0);
	const laptopPro = skuOf(laptop.id, 1);

	const picked = [iphoneBlack, iphoneCyan, airConditionerSku, laptopBasic, laptopPro];

	if (picked.some((sku) => sku === undefined)) return [];

	/**
	 * 将 SKU、商品与经营该品类的供应商组合为申请明细草稿
	 *
	 * @param supplier 建议供应商
	 * @param goods 商品
	 * @param sku SKU
	 * @param quantity 数量
	 * @param price 预估单价
	 *
	 * @returns 申请明细草稿
	 */
	const draftOf = (
		supplier: Supplier,
		goods: Goods,
		sku: Sku,
		quantity: number,
		price: number,
	): RequisitionItemDraft => ({
		supplierId: supplier.id,
		supplierName: supplier.name,
		goodsId: goods.id,
		skuId: sku.id,
		name: goods.name,
		spec: sku.spec,
		unit: sku.unit,
		quantity,
		price,
	});

	const now = currentDate();
	const unix = dayjs(now).unix();
	const pendingExpect = dayjs(now).add(7, "day").toDate();
	const approvedExpect = dayjs(now).add(10, "day").toDate();
	const confirmExpect = dayjs(now).add(5, "day").toDate();
	const shippedExpect = dayjs(now).add(2, "day").toDate();
	const completedExpect = dayjs(now).add(1, "day").toDate();

	// 7 条申请的商品行，顺序与申请一一对应；按商品品类归属对应供应商
	const groups: RequisitionItemDraft[][] = [
		[draftOf(apple, iphone, iphoneBlack!, 120, 4599), draftOf(apple, iphone, iphoneCyan!, 80, 4799)],
		[draftOf(lenovo, laptop, laptopBasic!, 30, 8999), draftOf(lenovo, laptop, laptopPro!, 10, 12999)],
		[draftOf(apple, iphone, iphoneCyan!, 60, 4799)],
		[draftOf(haier, airConditioner, airConditionerSku!, 40, 2899)],
		[draftOf(apple, iphone, iphoneBlack!, 50, 4599)],
		// 被供应商拒绝的订单来源申请：申请本身仍是「已生成订单」，订单侧才是「已拒绝」
		[draftOf(apple, iphone, iphoneBlack!, 20, 4599)],
		// 已驳回申请：用于演示驳回原因展示与「修改重提」入口
		[draftOf(lenovo, laptop, laptopPro!, 6, 12999)],
		// 已收货订单的来源申请：订单已完成收货，采购入库单仍待确认入库
		[draftOf(apple, iphone, iphoneBlack!, 30, 4599)],
	];

	const payloads: Omit<Requisition, "id">[] = [
		{
			code: `SQ${unix}`,
			title: "iPhone 16 四季度补货申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: pendingExpect,
			state: REQUISITION_INFO.STATE[0],
			estimatedAmount: groups[0]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "四季度主推机型，需在双十二前到货",
			rejectReason: "",
			orderCount: 0,
			status,
			createdAt: dayjs(now).subtract(1, "day").toDate(),
		},
		{
			code: `SQ${unix + 1}`,
			title: "联想商务本 Q4 办公设备采购",
			applicantId: 1,
			applicantName: "超管",
			expectDate: approvedExpect,
			state: REQUISITION_INFO.STATE[1],
			estimatedAmount: groups[1]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "新员工入职办公设备，审核通过待生成订单",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(2, "day").toDate(),
			rejectReason: "",
			orderCount: 0,
			status,
			createdAt: dayjs(now).subtract(3, "day").toDate(),
		},
		{
			code: `SQ${unix + 2}`,
			title: "iPhone 16 首批到货申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: confirmExpect,
			state: REQUISITION_INFO.STATE[3],
			estimatedAmount: groups[2]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "已生成订单，等待供应商确认",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(5, "day").toDate(),
			rejectReason: "",
			orderCount: 1,
			status,
			createdAt: dayjs(now).subtract(6, "day").toDate(),
		},
		{
			code: `SQ${unix + 3}`,
			title: "海尔空调夏季备货申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: shippedExpect,
			state: REQUISITION_INFO.STATE[3],
			estimatedAmount: groups[3]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "已生成订单，供应商已发货",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(7, "day").toDate(),
			rejectReason: "",
			orderCount: 1,
			status,
			createdAt: dayjs(now).subtract(8, "day").toDate(),
		},
		{
			code: `SQ${unix + 4}`,
			title: "iPhone 16 演示机补充申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: completedExpect,
			state: REQUISITION_INFO.STATE[3],
			estimatedAmount: groups[4]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "已生成订单并完成履约，用于绩效交付统计",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(9, "day").toDate(),
			rejectReason: "",
			orderCount: 1,
			status,
			createdAt: dayjs(now).subtract(10, "day").toDate(),
		},
		{
			code: `SQ${unix + 5}`,
			title: "iPhone 16 双十二紧急补货申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: dayjs(now).add(4, "day").toDate(),
			state: REQUISITION_INFO.STATE[3],
			estimatedAmount: groups[5]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "已生成订单，供应商产能冲突拒单，待重新下单",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(4, "day").toDate(),
			rejectReason: "",
			orderCount: 1,
			status,
			createdAt: dayjs(now).subtract(5, "day").toDate(),
		},
		{
			code: `SQ${unix + 6}`,
			title: "联想工作站小批量申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: dayjs(now).subtract(2, "day").toDate(),
			state: REQUISITION_INFO.STATE[2],
			estimatedAmount: groups[6]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "设计部工作站更换申请",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(1, "day").toDate(),
			rejectReason: "预算超出本季度设备采购额度，请合并至下季度申请",
			orderCount: 0,
			status,
			createdAt: dayjs(now).subtract(2, "day").toDate(),
		},
		{
			code: `SQ${unix + 7}`,
			title: "iPhone 16 到货待入库申请",
			applicantId: 1,
			applicantName: "超管",
			expectDate: dayjs(now).subtract(1, "day").toDate(),
			state: REQUISITION_INFO.STATE[3],
			estimatedAmount: groups[7]!.reduce((sum, draft) => sum + draftAmount(draft), 0),
			remark: "已生成订单并登记收货，入库单待确认入库",
			reviewerId: 1,
			reviewerName: "超管",
			reviewedAt: dayjs(now).subtract(6, "day").toDate(),
			rejectReason: "",
			orderCount: 1,
			status,
			createdAt: dayjs(now).subtract(7, "day").toDate(),
		},
	];

	const requisitionIds = (await db.requisitions.bulkAdd(payloads, {
		allKeys: true,
	})) as number[];

	const itemPayloads = payloads.flatMap((payload, groupIndex) =>
		groups[groupIndex]!.map((draft) => ({
			...draft,
			requisitionId: requisitionIds[groupIndex]!,
			amount: draftAmount(draft),
			status,
			createdAt: payload.createdAt ?? createdAt,
		})),
	);

	const itemIds = (await db.requisitionItems.bulkAdd(itemPayloads, {
		allKeys: true,
	})) as number[];

	return [2, 3, 4, 5, 7].map((groupIndex) => {
		const itemIndex = itemPayloads.findIndex((item) => item.requisitionId === requisitionIds[groupIndex]);

		return {
			requisitionId: requisitionIds[groupIndex]!,
			requisitionCode: payloads[groupIndex]!.code,
			expectDate: payloads[groupIndex]!.expectDate,
			item: {
				...itemPayloads[itemIndex]!,
				id: itemIds[itemIndex]!,
			} as RequisitionItem,
		};
	});
}

export type { Requisition, RequisitionItem, RequisitionOrderSeed, RequisitionState };
export { initRequisition };
