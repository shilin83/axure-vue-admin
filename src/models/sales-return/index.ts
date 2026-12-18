import type { SalesReturnState } from "../../constants";

/** 销售退货单单头：客户退回已出库商品，确认后退货回库并冲减来源应收 */
interface SalesReturn extends BaseModel {
	/** 退货单号，格式 XT{unix}{序号} */
	code: string;
	/** 来源销售订单主键 */
	orderId: number;
	/** 来源销售订单号快照 */
	orderCode: string;
	/** 来源销售出库单主键 */
	outboundId?: number;
	/** 来源销售出库单号快照 */
	outboundCode?: string;
	/** 客户主键 */
	customerId: number;
	/** 客户名称快照 */
	customerName: string;
	/** 退货总额（元）= ∑明细金额 */
	amount: number;
	/** 退货状态：待确认 → 已退货 */
	state: SalesReturnState;
	/** 退货原因，建单必填 */
	reason: string;
	/** 确认退货时间 */
	handledAt?: Date;
	/** 处理人主键 */
	handlerId?: number;
	/** 处理人姓名快照 */
	handlerName?: string;
	/** 备注（含应收冲减与线下退款说明） */
	remark: string;
	/** 已冲减的应收单号（确认时回写，用于财务追溯） */
	receivableCode?: string;
	/** 已冲减应收金额（元），与 amount 一致表示全额冲减 */
	offsetAmount?: number;
	/** 是否需线下退款：实收金额超过冲减后净应收时置真 */
	needOfflineRefund?: boolean;
	/** 需线下退款金额（元）= 实收金额 − 冲减后净应收 */
	refundAmount?: number;
}

/** 销售退货明细：一行一个 SKU，指定退回的库位 */
interface SalesReturnItem extends BaseModel {
	/** 所属退货单主键 */
	returnId: number;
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
	/** 退货数量 */
	quantity: number;
	/** 销售单价快照（取自来源出库明细，用于计算退货金额与应收回冲） */
	price: number;
	/** 明细金额（元）= roundAmount(退货数量 × 销售单价) */
	amount: number;
	/** 回库库位主键 */
	slotId: number;
	/** 回库库位编码快照 */
	slotCode: string;
}

/** 销售退货操作日志业务类型 */
const SALES_RETURN_BIZ_TYPE = "销售退货";

/** 销售退货操作日志类型 */
const SALES_RETURN_OPERATE_TYPE = {
	CREATE: "新增销售退货",
	CONFIRM: "确认退货",
} as const;

/**
 * 初始化销售退货种子数据：基于已完成销售订单生成「已退货」与「待确认」两张单据
 *
 * 已退货单同步回库（库存与库位数量回增，并按退货金额冲减来源应收），
 * 待确认单只登记不改变库存与应收，保证列表覆盖全部状态且可继续演示确认流程。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initSalesReturn(createdAt: Date, status: boolean): Promise<void> {
	const now = currentDate();
	const operatorId = 1;
	const operatorName = "超管";

	const order = (await db.salesOrders.toArray()).find(
		(row) => row.state === SALES_ORDER_INFO.STATE[4] && row.outboundId !== undefined,
	);

	if (order === undefined || order.outboundId === undefined) return;

	const outbound = await db.outbounds.get(order.outboundId);

	if (outbound === undefined) return;

	const outboundItems = await db.outboundItems.where("outboundId").equals(outbound.id).toArray();
	const seedItem = outboundItems.find((item) => item.quantity > 0);

	if (seedItem === undefined) return;

	const slot = await db.shelfSlots.get(seedItem.slotId);

	if (slot === undefined) return;

	const inventory = await db.inventories.where("skuId").equals(seedItem.skuId).first();
	const receivable = await db.receivables.where("outboundId").equals(outbound.id).first();
	const unix = dayjs(createdAt).unix();
	// 退货金额按出库单价快照计算，与应收回冲口径一致
	const price = seedItem.price;
	const amount = roundAmount(price);

	// 已退货单：回库并冲减来源应收，退款口径仅冲减应收金额，不生成退款单
	const confirmedAt = dayjs(now).subtract(1, "day").toDate();
	const confirmedId = await db.salesReturns.add({
		code: `XT${unix}1`,
		orderId: order.id,
		orderCode: order.code,
		outboundId: outbound.id,
		outboundCode: outbound.code,
		customerId: order.customerId,
		customerName: order.customerName,
		amount,
		state: SALES_RETURN_INFO.STATE[1],
		reason: "客户签收后反馈外观划痕，协商退回一台",
		handledAt: confirmedAt,
		handlerId: operatorId,
		handlerName: operatorName,
		remark: receivable === undefined ? "来源订单未挂应收，仅回库" : `已冲减应收单 ${receivable.code}`,
		receivableCode: receivable?.code,
		offsetAmount: receivable === undefined ? undefined : amount,
		status,
		createdAt: confirmedAt,
	});

	await db.salesReturnItems.add({
		returnId: confirmedId,
		goodsId: seedItem.goodsId,
		skuId: seedItem.skuId,
		name: seedItem.name,
		spec: seedItem.spec,
		unit: seedItem.unit,
		quantity: 1,
		price,
		amount,
		slotId: slot.id,
		slotCode: slot.code,
		status,
		createdAt: confirmedAt,
	});

	await db.shelfSlots.update(slot.id, {
		quantity: slot.quantity + 1,
		// 空置库位回库时写入 SKU 快照，已占用同 SKU 库位只回增数量
		skuId: slot.skuId ?? seedItem.skuId,
		goodsId: slot.goodsId ?? seedItem.goodsId,
		name: slot.name ?? seedItem.name,
		spec: slot.spec ?? seedItem.spec,
		unit: slot.unit ?? seedItem.unit,
		updatedAt: confirmedAt,
	});

	if (inventory !== undefined) {
		await db.inventories.update(inventory.id, {
			quantity: inventory.quantity + 1,
			// 退货回库属于库存回增，计入累计入库以保持「当前库存 = 累计入库 − 累计出库」恒等
			totalInbound: inventory.totalInbound + 1,
			updatedAt: confirmedAt,
		});
	}

	if (receivable !== undefined) {
		const after = roundAmount(receivable.amount - amount);
		const over = roundAmount(receivable.receivedAmount - after);

		await db.receivables.update(receivable.id, {
			amount: after,
			state:
				over > 0 || after === 0
					? FINANCE_INFO.RECEIVABLE.STATE[2]
					: receivable.receivedAmount > 0
						? FINANCE_INFO.RECEIVABLE.STATE[1]
						: FINANCE_INFO.RECEIVABLE.STATE[0],
			closedAt: over > 0 || after === 0 ? confirmedAt : undefined,
			remark: `${receivable.remark}；销售退货单 XT${unix}1 冲减 ${amount.toFixed(2)} 元`,
			updatedAt: confirmedAt,
		});
	}

	// 待确认单：仅登记明细与回库库位，确认前不改变库存与应收
	const pendingId = await db.salesReturns.add({
		code: `XT${unix}2`,
		orderId: order.id,
		orderCode: order.code,
		outboundId: outbound.id,
		outboundCode: outbound.code,
		customerId: order.customerId,
		customerName: order.customerName,
		amount,
		state: SALES_RETURN_INFO.STATE[0],
		reason: "客户申请七天无理由退货，待仓库验收",
		remark: "待仓库确认商品完好后回库",
		status,
		createdAt: now,
	});

	await db.salesReturnItems.add({
		returnId: pendingId,
		goodsId: seedItem.goodsId,
		skuId: seedItem.skuId,
		name: seedItem.name,
		spec: seedItem.spec,
		unit: seedItem.unit,
		quantity: 1,
		price,
		amount,
		slotId: slot.id,
		slotCode: slot.code,
		status,
		createdAt: now,
	});
}

export type { SalesReturn, SalesReturnItem };
export {
	SALES_RETURN_BIZ_TYPE,
	SALES_RETURN_OPERATE_TYPE,
	initSalesReturn,
};
