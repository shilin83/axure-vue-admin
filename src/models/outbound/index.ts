type OutboundType = "销售出库" | "领用出库" | "报损出库";

type OutboundState = "待出库" | "已出库";

/** 出库单：单头 + 明细，明细精确到库位 */
interface Outbound extends BaseModel {
	/** 出库单号，格式 CK{unix}{序号} */
	code: string;
	/** 出库类型 */
	type: OutboundType;
	/** 出库状态 */
	state: OutboundState;
	/** 出库对象：客户名称 / 领用部门 / 报损说明 */
	target: string;
	/** 往来客户主键：销售出库取来源销售订单的客户，手工出库按客户名称匹配档案，未匹配为空 */
	customerId?: number;
	/** 出库总金额（元）：销售出库为应收来源，领用/报损为 0 */
	totalAmount: number;
	/** 来源销售订单主键（销售订单生成出库单时回写，手工出库单为空） */
	salesOrderId?: number;
	/** 来源销售订单号快照，用于出库列表追溯 */
	salesOrderCode?: string;
	/** 来源盘点单主键：盘点审核自动生成的报损出库单携带 */
	stocktakeId?: number;
	/** 来源盘点单号快照，用于盘亏出库追溯 */
	stocktakeCode?: string;
	/** 确认出库时间 */
	outboundAt?: Date;
	/** 经办人主键 */
	operatorId: number;
	/** 经办人姓名快照 */
	operatorName: string;
	/** 备注 */
	remark: string;
}

/** 出库明细：一个库位一行，数量不得超过该库位当前数量 */
interface OutboundItem extends BaseModel {
	/** 所属出库单主键 */
	outboundId: number;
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
	/** 出库数量 */
	quantity: number;
	/** 销售单价（元）：销售出库必填且大于 0，领用/报损为 0 */
	price: number;
	/** 明细金额（元）= 数量 × 单价 */
	amount: number;
	/** 出库库位主键 */
	slotId: number;
	/** 出库库位编码快照 */
	slotCode: string;
}

/** 出库单操作日志业务类型 */
const OUTBOUND_BIZ_TYPE = "出库管理";

/** 出库单操作日志类型 */
const OUTBOUND_OPERATE_TYPE = {
	CREATE: "新增出库单",
	UPDATE: "编辑出库单",
	DELETE: "删除出库单",
	CONFIRM: "确认出库",
} as const;

/**
 * 初始化出库种子数据：一张已出库销售单（同步扣减库存与库位）与一张待出库领用单
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initOutbound(createdAt: Date, status: boolean): Promise<void> {
	const slot = await db.shelfSlots.where("code").equals("A-1-2").first();

	if (slot === undefined || slot.skuId === undefined) return;

	const inventory = await db.inventories.where("skuId").equals(slot.skuId).first();

	if (inventory === undefined) return;

	const now = currentDate();
	const unix = dayjs(now).unix();
	const outboundAt = dayjs(now).subtract(1, "day").toDate();
	const quantity = 5;
	// 销售单价用于生成应收账款，种子取京东公开售价量级
	const price = 5999;
	const amount = roundAmount(quantity * price);
	const salesCode = `CK${unix}1`;

	// 已出库单直接落库为终态，同时把库存与库位数量扣到与台账一致
	const salesId = await db.outbounds.add({
		code: salesCode,
		type: OUTBOUND_INFO.TYPE[0],
		state: OUTBOUND_INFO.STATE[1],
		target: "京东自营旗舰店",
		totalAmount: amount,
		outboundAt,
		operatorId: 1,
		operatorName: "超管",
		remark: "双十二预售订单发货",
		status,
		createdAt: outboundAt,
	});

	await db.outboundItems.add({
		outboundId: salesId,
		goodsId: inventory.goodsId,
		skuId: inventory.skuId,
		name: inventory.name,
		spec: inventory.spec,
		unit: inventory.unit,
		quantity,
		price,
		amount,
		slotId: slot.id,
		slotCode: slot.code,
		status,
		createdAt: outboundAt,
	});

	await db.shelfSlots.update(slot.id, {
		quantity: slot.quantity - quantity,
		updatedAt: outboundAt,
	});

	await db.inventories.update(inventory.id, {
		quantity: inventory.quantity - quantity,
		totalOutbound: inventory.totalOutbound + quantity,
		updatedAt: outboundAt,
	});

	// 待出库领用单用于演示「确认出库」，不预扣库存
	const pickupCode = `CK${unix}2`;
	const pickupId = await db.outbounds.add({
		code: pickupCode,
		type: OUTBOUND_INFO.TYPE[1],
		state: OUTBOUND_INFO.STATE[0],
		target: "市场部",
		totalAmount: 0,
		operatorId: 1,
		operatorName: "超管",
		remark: "市场部活动演示机领用",
		status,
		createdAt,
	});

	await db.outboundItems.add({
		outboundId: pickupId,
		goodsId: inventory.goodsId,
		skuId: inventory.skuId,
		name: inventory.name,
		spec: inventory.spec,
		unit: inventory.unit,
		quantity: 2,
		price: 0,
		amount: 0,
		slotId: slot.id,
		slotCode: slot.code,
		status,
		createdAt,
	});
}

export type { Outbound, OutboundItem, OutboundState, OutboundType };
export { OUTBOUND_BIZ_TYPE, OUTBOUND_OPERATE_TYPE, initOutbound };
