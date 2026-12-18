/** 平台库存：按 SKU 维护当前可用库存与累计出入库 */
interface Inventory extends BaseModel {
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
	/** 当前库存数量 */
	quantity: number;
	/** 冻结数量：已被订单或质检占用，出库与报损只能消耗「可用库存 = 当前库存 - 冻结数量 - 预占数量」 */
	frozenQuantity: number;
	/** 预占数量：销售订单「已确认」时预占，取消或出库确认后释放 */
	reservedQuantity: number;
	/** 安全库存阈值，低于该值进入库存预警 */
	safetyStock: number;
	/** 累计入库数量 */
	totalInbound: number;
	/** 累计出库数量（含销售/领用/报损出库、盘亏、到货退回，库存减少统一归集于此） */
	totalOutbound: number;
	/** 累计退货数量（仅退货业务统计，不参与库存恒等式；库存减少统一计入 totalOutbound） */
	totalReturned: number;
}

/** 入库明细：复用为入库单的行级明细，一个库位一行 */
interface StockIn extends BaseModel {
	/** 明细编码，格式 {入库单号}-{行号}，保证全局唯一 */
	code: string;
	/** 所属入库单主键 */
	inboundId: number;
	/** 来源采购订单主键，其他入库无来源 */
	orderId?: number;
	/** 来源采购订单编码快照 */
	orderCode?: string;
	/** 供应商主键，其他入库无来源 */
	supplierId?: number;
	/** 供应商名称快照 */
	supplierName?: string;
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
	/** 入库数量 */
	quantity: number;
	/** 入库库位主键，采购收货无可用库位时为空 */
	slotId?: number;
	/** 入库库位编码快照 */
	slotCode?: string;
	/** 入库时间 */
	receivedAt: Date;
	/** 入库批次号，格式 P{yyyyMMdd}{序号}，同一批次共享到期日 */
	batchNo: string;
	/** 生产日期（批次），默认取入库当日 */
	productionDate: Date;
	/** 到期日 = 生产日期 + 商品品类保质期天数 */
	expiryDate: Date;
	/** 操作人主键 */
	operatorId: number;
	/** 操作人姓名快照 */
	operatorName: string;
}

/** 采购退货单：收货短收或到货异常时按订单行生成，需在退货管理中处理 */
interface ReturnOrder extends BaseModel {
	/** 退货单号，格式 TH{unix}{序号} */
	code: string;
	/** 来源采购订单主键 */
	orderId: number;
	/** 来源采购订单编码快照 */
	orderCode: string;
	/** 供应商主键 */
	supplierId: number;
	/** 供应商名称快照 */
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
	/** 退货数量（短收差异为订单数量 - 实收数量） */
	quantity: number;
	/** 采购单价快照（取自来源订单明细，用于计算退货金额与应付冲销） */
	price?: number;
	/** 退货金额 = 退货数量 × 采购单价快照 */
	amount?: number;
	/** 差异原因，收货时必填 */
	reason: string;
	/** 退货来源：短收差异由收货生成，到货退回归供应商换货 */
	source: ReturnOrderSource;
	/** 处理状态：待处理 → 已确认 → 已关闭 */
	state: ReturnOrderState;
	/** 处理时间 */
	handledAt?: Date;
	/** 处理人主键 */
	handlerId?: number;
	/** 处理人姓名快照 */
	handlerName?: string;
	/** 处理备注 */
	remark?: string;
	/** 退货物流公司（到货退回确认时填写，短收差异无） */
	carrier?: string;
	/** 退货物流运单号（到货退回确认时填写，短收差异无） */
	trackingNo?: string;
	/** 关联报损出库单号（到货退回确认时生成，用于库存出口追溯） */
	outboundCode?: string;
	/** 已红字冲销的应付单号（到货退回确认时回写，用于应付冲减追溯） */
	payableCode?: string;
	/** 已冲销应付金额（元），与 amount 一致表示全额冲销 */
	offsetAmount?: number;
}

/** 退货单操作日志业务类型 */
const RETURN_BIZ_TYPE = "采购退货";

/** 退货单操作日志类型 */
const RETURN_OPERATE_TYPE = {
	CREATE: "生成退货单",
	CONFIRM: "确认退货",
	CLOSE: "关闭退货单",
} as const;

/**
 * 初始化库存种子数据：为已完成订单的每个 SKU 建立库存台账，并生成短收差异与到货退回退货单
 *
 * 短收差异单货物从未入库，确认只做单据流转；到货退回单货物已入库，
 * 用于演示「确认退货 → 生成报损出库单 → 应付红字冲销」的逆向闭环。
 *
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initInventory(status: boolean): Promise<void> {
	const completed = await db.purchaseOrders.filter((item) => item.state === ORDER_INFO.STATE[4]).first();

	if (completed === undefined) return;

	const items = await db.purchaseOrderItems.where("orderId").equals(completed.id).toArray();
	const inboundItems = items.filter((item) => item.receivedQuantity > 0);

	if (inboundItems.length === 0) return;

	const now = currentDate();

	// 库存台账只记录数量口径，入库明细由 initInbound 生成，避免两处重复写入
	await db.inventories.bulkAdd(
		inboundItems.map((item) => ({
			goodsId: item.goodsId,
			skuId: item.skuId,
			name: item.name,
			spec: item.spec,
			unit: item.unit,
			quantity: item.receivedQuantity,
			frozenQuantity: 0,
			// 预占由销售订单「已确认」时写入，库存初始化阶段还没有销售订单
			reservedQuantity: 0,
			// 安全库存取实收量减 5，使种子数据在销售出库后刚好进入预警区间
			safetyStock: item.receivedQuantity - 5,
			totalInbound: item.receivedQuantity,
			totalOutbound: 0,
			totalReturned: 0,
			status,
			createdAt: now,
			updatedAt: now,
		})),
	);

	// 已完成订单存在短收行时同步生成待处理退货单，保证退货管理页有可演示数据
	const shortItem = items.find((item) => item.quantity > item.receivedQuantity);

	if (shortItem !== undefined) {
		await db.returnOrders.add({
			code: `TH${dayjs(now).unix()}1`,
			orderId: completed.id,
			orderCode: completed.code,
			supplierId: completed.supplierId,
			supplierName: completed.supplierName,
			goodsId: shortItem.goodsId,
			skuId: shortItem.skuId,
			name: shortItem.name,
			spec: shortItem.spec,
			unit: shortItem.unit,
			quantity: shortItem.quantity - shortItem.receivedQuantity,
			reason: "供应商少发，短收部分已生成退货单待供应商处理",
			source: RETURN_INFO.SOURCE[0],
			state: RETURN_INFO.STATE[0],
			status,
			createdAt: completed.receivedAt ?? now,
		});
	}

	// 到货退回种子：货物已入库后抽检发现外观问题，登记「待处理」退货单。
	// 确认时才会生成报损出库单扣减库存并红字冲销应付，因此种子阶段不动库存与库位。
	const arrivalItem = inboundItems[0];
	const arrivalQuantity = 2;

	if (arrivalItem !== undefined && arrivalItem.receivedQuantity > arrivalQuantity) {
		await db.returnOrders.add({
			code: `TH${dayjs(now).unix()}2`,
			orderId: completed.id,
			orderCode: completed.code,
			supplierId: completed.supplierId,
			supplierName: completed.supplierName,
			goodsId: arrivalItem.goodsId,
			skuId: arrivalItem.skuId,
			name: arrivalItem.name,
			spec: arrivalItem.spec,
			unit: arrivalItem.unit,
			quantity: arrivalQuantity,
			// 单价取自订单明细快照，确认退货时按「数量 × 单价」红字冲销应付
			price: arrivalItem.price,
			amount: roundAmount(arrivalQuantity * arrivalItem.price),
			reason: "到货抽检发现外观划痕，退回供应商换货",
			source: RETURN_INFO.SOURCE[1],
			state: RETURN_INFO.STATE[0],
			status,
			createdAt: dayjs(now).subtract(2, "hour").toDate(),
		});
	}
}

export type { Inventory, ReturnOrder, StockIn };
export { RETURN_BIZ_TYPE, RETURN_OPERATE_TYPE, initInventory };
