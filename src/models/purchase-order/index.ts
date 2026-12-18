type PurchaseOrderState = "待确认" | "待发货" | "已发货" | "已收货" | "已完成" | "已拒绝" | "部分收货" | "已取消" | "部分发货";

interface PurchaseOrder extends BaseModel {
	/** 采购订单编码，格式 CG{unix}{序号} */
	code: string;
	/** 来源申请主键 */
	requisitionId: number;
	/** 来源申请编码快照 */
	requisitionCode: string;
	/** 重新下单的来源订单主键：仅「已拒绝订单重新下单」生成的新订单携带，用于拦截重复重新下单 */
	sourceOrderId?: number;
	/** 供应商主键 */
	supplierId: number;
	/** 供应商名称快照 */
	supplierName: string;
	/** 期望到货日 */
	expectDate: Date;
	/** 订单总额（元） */
	totalAmount: number;
	/** 订单状态 */
	state: PurchaseOrderState;
	/** 物流公司 */
	carrier: string;
	/** 运单号 */
	trackingNo: string;
	/** 预计到货日 */
	estimatedArrival: Date | null;
	/** 拒绝原因 */
	rejectReason: string;
	/** 供应商确认时间 */
	confirmedAt?: Date;
	/** 发货时间 */
	shippedAt?: Date;
	/** 收货时间，参与绩效交付统计 */
	receivedAt?: Date;
	/** 履约完成时间 */
	completedAt?: Date;
}

interface PurchaseOrderItem extends BaseModel {
	/** 所属订单主键 */
	orderId: number;
	/** 来源申请明细主键 */
	requisitionItemId: number;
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
	/** 订单数量 */
	quantity: number;
	/** 采购单价（元） */
	price: number;
	/** 小计金额（元） */
	amount: number;
	/** 实收数量，初始为 0 */
	receivedQuantity: number;
	/** 累计已发货数量（供应商分批发货逐批累加，初始为 0） */
	shippedQuantity: number;
}

/** 采购订单操作日志业务类型，供申请、订单、日志模块共用 */
const ORDER_BIZ_TYPE = "采购订单";

/** 采购订单操作日志类型 */
const ORDER_OPERATE_TYPE = {
	CREATE: "生成订单",
	CONFIRM: "供应商确认",
	REJECT: "供应商拒绝",
	SHIP: "供应商发货",
	RECEIVE: "平台收货",
	COMPLETE: "履约完成",
	REORDER: "重新下单",
	CANCEL: "取消订单",
	UPDATE: "编辑订单",
} as const;

/**
 * 初始化采购订单种子数据：待确认、已发货、已完成、已拒绝各一张，均来自已生成订单的申请
 *
 * 「已拒绝」订单用于演示供应商拒单后的「重新下单」逆向流程，原订单保留用于履约统计。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param seeds 已生成订单的申请快照
 *
 * @returns 无内容
 */
async function initPurchaseOrder(createdAt: Date, status: boolean, seeds: RequisitionOrderSeed[]): Promise<void> {
	if (seeds.length < 5) return;

	const now = currentDate();
	const unix = dayjs(now).unix();
	const [confirmSeed, shippedSeed, completedSeed, rejectedSeed, receivedSeed] = seeds as [
		RequisitionOrderSeed,
		RequisitionOrderSeed,
		RequisitionOrderSeed,
		RequisitionOrderSeed,
		RequisitionOrderSeed,
	];

	// 已完成订单的收货时间固定为当天，保证落在当前考核周期内
	const receivedAt = dayjs(now).startOf("day").toDate();

	const orderPayloads: Omit<PurchaseOrder, "id">[] = [
		{
			code: `CG${unix}1`,
			requisitionId: confirmSeed.requisitionId,
			requisitionCode: confirmSeed.requisitionCode,
			supplierId: confirmSeed.item.supplierId,
			supplierName: confirmSeed.item.supplierName,
			expectDate: confirmSeed.expectDate,
			totalAmount: confirmSeed.item.amount,
			state: ORDER_INFO.STATE[0],
			carrier: "",
			trackingNo: "",
			estimatedArrival: null,
			rejectReason: "",
			status,
			createdAt: dayjs(now).subtract(4, "day").toDate(),
		},
		{
			code: `CG${unix}2`,
			requisitionId: shippedSeed.requisitionId,
			requisitionCode: shippedSeed.requisitionCode,
			supplierId: shippedSeed.item.supplierId,
			supplierName: shippedSeed.item.supplierName,
			expectDate: shippedSeed.expectDate,
			totalAmount: shippedSeed.item.amount,
			state: ORDER_INFO.STATE[2],
			carrier: "顺丰速运",
			trackingNo: "SF1234567890123",
			estimatedArrival: dayjs(now).add(1, "day").toDate(),
			rejectReason: "",
			confirmedAt: dayjs(now).subtract(3, "day").toDate(),
			shippedAt: dayjs(now).subtract(1, "day").toDate(),
			status,
			createdAt: dayjs(now).subtract(6, "day").toDate(),
		},
		{
			code: `CG${unix}3`,
			requisitionId: completedSeed.requisitionId,
			requisitionCode: completedSeed.requisitionCode,
			supplierId: completedSeed.item.supplierId,
			supplierName: completedSeed.item.supplierName,
			expectDate: completedSeed.expectDate,
			totalAmount: completedSeed.item.amount,
			state: ORDER_INFO.STATE[4],
			carrier: "京东物流",
			trackingNo: "JD9876543210987",
			estimatedArrival: receivedAt,
			rejectReason: "",
			confirmedAt: dayjs(now).subtract(4, "day").toDate(),
			shippedAt: dayjs(now).subtract(2, "day").toDate(),
			receivedAt,
			completedAt: receivedAt,
			status,
			createdAt: dayjs(now).subtract(7, "day").toDate(),
		},
		{
			code: `CG${unix}4`,
			requisitionId: rejectedSeed.requisitionId,
			requisitionCode: rejectedSeed.requisitionCode,
			supplierId: rejectedSeed.item.supplierId,
			supplierName: rejectedSeed.item.supplierName,
			expectDate: rejectedSeed.expectDate,
			totalAmount: rejectedSeed.item.amount,
			state: ORDER_INFO.STATE[5],
			carrier: "",
			trackingNo: "",
			estimatedArrival: null,
			rejectReason: "产能排期冲突，无法在期望到货日前交付，请重新下单",
			status,
			createdAt: dayjs(now).subtract(4, "day").toDate(),
		},
		{
			code: `CG${unix}5`,
			requisitionId: receivedSeed.requisitionId,
			requisitionCode: receivedSeed.requisitionCode,
			supplierId: receivedSeed.item.supplierId,
			supplierName: receivedSeed.item.supplierName,
			expectDate: receivedSeed.expectDate,
			totalAmount: receivedSeed.item.amount,
			// 已收货但入库单仍待确认入库：用于演示「收货 → 确认入库 → 完成订单」的完整链路
			state: ORDER_INFO.STATE[3],
			carrier: "京东物流",
			trackingNo: "JD1234567890987",
			estimatedArrival: receivedAt,
			rejectReason: "",
			confirmedAt: dayjs(now).subtract(5, "day").toDate(),
			shippedAt: dayjs(now).subtract(1, "day").toDate(),
			receivedAt: dayjs(now).subtract(2, "hour").toDate(),
			status,
			createdAt: dayjs(now).subtract(7, "day").toDate(),
		},
	];

	const orderIds = (await db.purchaseOrders.bulkAdd(orderPayloads, {
		allKeys: true,
	})) as number[];

	await db.purchaseOrderItems.bulkAdd(
		orderPayloads.map((payload, index) => {
			const seed = seeds[index]!;

			return {
				orderId: orderIds[index]!,
				requisitionItemId: seed.item.id,
				goodsId: seed.item.goodsId,
				skuId: seed.item.skuId,
				name: seed.item.name,
				spec: seed.item.spec,
				unit: seed.item.unit,
				quantity: seed.item.quantity,
				price: seed.item.price,
				amount: seed.item.amount,
				// 已完成订单保留 1 件短收，用于演示差异退货与数量准确率扣分；
				// 已收货订单全部收齐，货物待入库
				receivedQuantity:
					payload.state === ORDER_INFO.STATE[4]
						? Math.max(1, seed.item.quantity - 1)
						: payload.state === ORDER_INFO.STATE[3]
							? seed.item.quantity
							: 0,
				// 已发货/已完成订单的全部数量已发出，待确认与被拒订单尚未发货
				shippedQuantity:
					payload.state === ORDER_INFO.STATE[0] || payload.state === ORDER_INFO.STATE[5]
						? 0
						: seed.item.quantity,
				status,
				createdAt: payload.createdAt ?? createdAt,
			};
		}),
	);
}

export type { PurchaseOrder, PurchaseOrderItem, PurchaseOrderState };
export { ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE, initPurchaseOrder };
