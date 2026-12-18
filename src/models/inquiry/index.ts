type InquiryState = "待报价" | "已定标" | "已取消";

interface Inquiry extends BaseModel {
	/** 询价单编码 */
	code: string;
	/** 询价标题 */
	title: string;
	/** 邀约供应商主键（仅「合作」状态） */
	supplierIds: number[];
	/** 报价截止时间 */
	deadline: Date;
	/** 询价状态 */
	state: InquiryState;
	/** 中标供应商主键 */
	awardSupplierId?: number;
	/** 中标总额（元） */
	awardAmount?: number;
	/** 取消原因：人工取消或报价截止自动关闭 */
	cancelReason?: string;
	/** 关闭时间：写入的原因与时间用于解释「为什么关闭」，避免已取消单无法追溯 */
	closedAt?: Date;
	/** 备注 */
	remark: string;
}

interface InquiryItem extends BaseModel {
	/** 所属询价单主键 */
	inquiryId: number;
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
	/** 询价数量 */
	quantity: number;
	/** 期望到货日 */
	expectDate: Date | null;
}

/**
 * 初始化询价单种子数据：一条待报价、一条已定标（三家合作供应商报价）、一条已取消、一条报价已截止待自动关单
 *
 * 已定标询价必须有至少两家报价，否则「比价、中标、未中标」三态无法演示：
 * 首个供应商为中标方，其余两家为未中标报价，单价略高以体现价格竞争力差异。
 * 已截止单保持「待报价」状态且截止时间早于当前时间，进入询价页时由自动关单逻辑关闭并打「已过期」标记。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initInquiry(createdAt: Date, status: boolean): Promise<void> {
	const goods = await db.goods.orderBy(TABLE_COLUMN.KEY.ID).first();
	const skus = goods === undefined ? [] : await db.skus.where("goodsId").equals(goods.id).toArray();
	// 邀约供应商必须是「合作」状态，停止合作/待审的供应商不参与询价
	const partners = (await db.suppliers.toArray()).filter((row) => row.state === SUPPLIER_INFO.STATE[1]);

	if (goods === undefined || skus.length < 2 || partners.length === 0) return;

	const supplierIds = partners.map((row) => row.id);
	const awardSupplierId = supplierIds[0]!;
	const now = currentDate();
	const deadline = dayjs(now).add(3, "day").toDate();
	const closedDeadline = dayjs(now).subtract(2, "day").toDate();
	const quotedAt = dayjs(now).subtract(5, "day").toDate();
	const expectDate = dayjs(now).add(7, "day").toDate();
	const awardPrice = 4250;
	const awardQuantity = 300;
	// 首家中标，其余两家未中标：报价逐家上浮，便于演示价差与中标理由
	const quotePriceStep = [0, 130, 60];

	const [pendingId, awardedId, cancelledId, expiredId] = (await db.inquiries.bulkAdd(
		[
			{
				code: `XJ${dayjs().unix()}`,
				title: "iPhone 系列补货询价",
				supplierIds,
				deadline,
				state: INQUIRY_INFO.STATE[0],
				remark: "季度补货，请优先保障供货周期",
				status,
				createdAt,
			},
			{
				code: `XJ${dayjs().unix() + 1}`,
				title: "iPhone 深青色季度补货询价",
				supplierIds,
				deadline: closedDeadline,
				state: INQUIRY_INFO.STATE[1],
				awardSupplierId,
				awardAmount: awardPrice * awardQuantity,
				remark: "已定标，等待供应商确认排产",
				status,
				createdAt,
			},
			{
				code: `XJ${dayjs().unix() + 2}`,
				title: "iPhone 春节礼盒专项询价",
				supplierIds: [awardSupplierId],
				deadline: dayjs(now).subtract(10, "day").toDate(),
				state: INQUIRY_INFO.STATE[2],
				remark: "礼盒包装方案成本过高，需求已取消",
				status,
				createdAt: dayjs(now).subtract(12, "day").toDate(),
			},
			{
				code: `XJ${dayjs().unix() + 3}`,
				title: "iPhone 充电套装补货询价",
				supplierIds: [awardSupplierId],
				deadline: dayjs(now).subtract(1, "day").toDate(),
				state: INQUIRY_INFO.STATE[0],
				remark: "报价截止仍无响应，等待系统自动关闭",
				status,
				createdAt: dayjs(now).subtract(4, "day").toDate(),
			},
		],
		{
			allKeys: true,
		},
	)) as [number, number, number, number];

	const itemIds = (await db.inquiryItems.bulkAdd(
		[
			{
				inquiryId: pendingId,
				goodsId: goods.id,
				skuId: skus[0]!.id,
				name: goods.name,
				spec: skus[0]!.spec,
				unit: skus[0]!.unit,
				quantity: 200,
				expectDate,
				status,
				createdAt,
			},
			{
				inquiryId: pendingId,
				goodsId: goods.id,
				skuId: skus[1]!.id,
				name: goods.name,
				spec: skus[1]!.spec,
				unit: skus[1]!.unit,
				quantity: 100,
				expectDate,
				status,
				createdAt,
			},
			{
				inquiryId: awardedId,
				goodsId: goods.id,
				skuId: skus[1]!.id,
				name: goods.name,
				spec: skus[1]!.spec,
				unit: skus[1]!.unit,
				quantity: awardQuantity,
				expectDate: null,
				status,
				createdAt,
			},
			{
				inquiryId: cancelledId,
				goodsId: goods.id,
				skuId: skus[0]!.id,
				name: goods.name,
				spec: skus[0]!.spec,
				unit: skus[0]!.unit,
				quantity: 50,
				expectDate: null,
				status,
				createdAt: dayjs(now).subtract(12, "day").toDate(),
			},
			{
				inquiryId: expiredId,
				goodsId: goods.id,
				skuId: skus[1]!.id,
				name: goods.name,
				spec: skus[1]!.spec,
				unit: skus[1]!.unit,
				quantity: 80,
				expectDate: null,
				status,
				createdAt: dayjs(now).subtract(4, "day").toDate(),
			},
		],
		{
			allKeys: true,
		},
	)) as number[];

	// 已定标询价逐家生成报价：首个供应商即中标方，报价金额与中标总额一致
	const quotedPartners = partners.slice(0, 3);
	const quoteIds = (await db.quotes.bulkAdd(
		quotedPartners.map((supplier, index) => {
			const unitPrice = awardPrice + (quotePriceStep[index] ?? 0);

			return {
				inquiryId: awardedId,
				supplierId: supplier.id,
				totalAmount: unitPrice * awardQuantity,
				quotedAt: dayjs(quotedAt).add(index, "hour").toDate(),
				status,
				createdAt: quotedAt,
			};
		}),
		{
			allKeys: true,
		},
	)) as number[];

	await db.quoteItems.bulkAdd(
		quoteIds.map((quoteId, index) => ({
			quoteId,
			inquiryItemId: itemIds[2]!,
			unitPrice: awardPrice + (quotePriceStep[index] ?? 0),
			// 中标方交期最短，未中标方交期递增，便于演示交期对比
			leadTime: 7 + index * 2,
			remark: index === 0 ? "" : "含运费，排产周期略长",
			status,
			createdAt: quotedAt,
		})),
	);
}

export type { Inquiry, InquiryItem, InquiryState };
export { initInquiry };
