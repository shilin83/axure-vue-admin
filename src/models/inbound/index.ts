type InboundType = "采购入库" | "其他入库";

type InboundState = "待入库" | "已入库";

/** 入库单：单头 + 明细（stockIns），明细精确到库位与批次 */
interface Inbound extends BaseModel {
	/** 入库单号，格式 RK{unix}{序号} */
	code: string;
	/** 入库类型 */
	type: InboundType;
	/** 入库状态 */
	state: InboundState;
	/** 来源供应商主键，其他入库可空 */
	supplierId?: number;
	/** 来源供应商名称快照 */
	supplierName?: string;
	/** 来源采购订单主键，其他入库可空 */
	orderId?: number;
	/** 来源采购订单编码快照 */
	orderCode?: string;
	/** 来源盘点单主键：盘点审核自动生成的报溢（其他）入库单携带 */
	stocktakeId?: number;
	/** 来源盘点单号快照，用于盘盈入库追溯 */
	stocktakeCode?: string;
	/** 确认入库时间 */
	inboundAt?: Date;
	/** 制单人主键 */
	operatorId: number;
	/** 制单人姓名快照 */
	operatorName: string;
	/** 备注 */
	remark: string;
}

/** 入库单操作日志业务类型 */
const INBOUND_BIZ_TYPE = "入库管理";

/** 入库单操作日志类型 */
const INBOUND_OPERATE_TYPE = {
	CREATE: "新增入库单",
	UPDATE: "编辑入库单",
	DELETE: "删除入库单",
	CONFIRM: "确认入库",
	RECEIVE: "收货生成入库单",
} as const;

/**
 * 取入库当日已用到的最大批次序号
 *
 * 批次号按「P{yyyyMMdd}{序号}」生成，序号以当日已有批次为基准递增，
 * 保证同一天多次收货的批次号不重复且可读。
 *
 * 该函数放在模型层：批次序号需要读取 `stockIns` 表，而工具层 `utils`
 * 若反向依赖 `models` 会与模型种子形成循环引用（种子在顶层使用 dayjs）。
 *
 * @param now 业务发生时间
 *
 * @returns 当日已用最大序号，无历史批次时为 0
 */
async function currentBatchSeq(now: Date): Promise<number> {
	const prefix = `P${dayjs(now).format("YYYYMMDD")}`;
	const rows = await db.stockIns.toArray();

	return rows.reduce((prev, item) => {
		if (item.batchNo === undefined || !item.batchNo.startsWith(prefix)) return prev;

		const sequence = Number(item.batchNo.slice(prefix.length));

		return Number.isInteger(sequence) ? Math.max(prev, sequence) : prev;
	}, 0);
}

/**
 * 初始化入库种子数据：一张已入库采购单（明细按各 SKU 预置库位生成）、
 * 一张待入库其他单，以及一张来源「已收货」订单的待入库采购单
 *
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initInbound(status: boolean): Promise<void> {
	const completed = await db.purchaseOrders.filter((item) => item.state === ORDER_INFO.STATE[4]).first();

	if (completed === undefined) return;

	const items = await db.purchaseOrderItems.where("orderId").equals(completed.id).toArray();
	// 逐条已收明细展开：只取第一条会让入库单缺少其余商品行，与库存台账、订单实收数量对不上
	const receivedList = items.filter((item) => item.receivedQuantity > 0);
	const [firstReceived] = receivedList;

	if (firstReceived === undefined) return;

	const now = currentDate();
	const unix = dayjs(now).unix();
	const inboundAt = completed.receivedAt ?? now;
	const purchaseCode = `RK${unix}1`;
	// 批次序号以当日已有批次为基准递增，保证种子批次与运行时收货批次不重号
	let batchSeq = await currentBatchSeq(now);

	const inboundId = await db.inbounds.add({
		code: purchaseCode,
		type: INBOUND_INFO.TYPE[0],
		state: INBOUND_INFO.STATE[1],
		supplierId: completed.supplierId,
		supplierName: completed.supplierName,
		orderId: completed.id,
		orderCode: completed.code,
		inboundAt,
		operatorId: 1,
		operatorName: "超管",
		remark: "采购订单收货自动生成",
		status,
		createdAt: inboundAt,
	});

	// 每个 SKU 的入库明细与该 SKU 的预置库位一一对应，保证库位数量之和等于库存台账
	const stockIns: Omit<StockIn, "id">[] = [];

	for (const received of receivedList) {
		const slots = await db.shelfSlots.where("skuId").equals(received.skuId).toArray();
		const goods = await db.goods.get(received.goodsId);
		const lines =
			slots.length > 0
				? slots.map((slot) => ({ slotId: slot.id, slotCode: slot.code, quantity: slot.quantity }))
				: [{ slotId: undefined, slotCode: undefined, quantity: received.receivedQuantity }];

		for (const line of lines) {
			batchSeq += 1;

			const { productionDate, expiryDate } = buildBatchDates(inboundAt, goods?.category);

			stockIns.push({
				code: `${purchaseCode}-${stockIns.length + 1}`,
				inboundId,
				orderId: completed.id,
				orderCode: completed.code,
				supplierId: completed.supplierId,
				supplierName: completed.supplierName,
				goodsId: received.goodsId,
				skuId: received.skuId,
				name: received.name,
				spec: received.spec,
				unit: received.unit,
				quantity: line.quantity,
				slotId: line.slotId,
				slotCode: line.slotCode,
				receivedAt: inboundAt,
				batchNo: formatBatchNo(inboundAt, batchSeq),
				productionDate,
				expiryDate,
				operatorId: 1,
				operatorName: "超管",
				status,
				createdAt: inboundAt,
			});
		}
	}

	await db.stockIns.bulkAdd(stockIns);

	// 待入库的其他入库单用于演示「确认入库」，预置一个空闲库位便于直接累加
	const emptySlot = await db.shelfSlots.filter((slot) => slot.skuId === undefined && slot.status !== false).first();
	const otherCode = `RK${unix}2`;
	const otherCreatedAt = dayjs(now).subtract(1, "hour").toDate();

	const otherId = await db.inbounds.add({
		code: otherCode,
		type: INBOUND_INFO.TYPE[1],
		state: INBOUND_INFO.STATE[0],
		operatorId: 1,
		operatorName: "超管",
		remark: "线下零星补货，待确认入库",
		status,
		createdAt: otherCreatedAt,
	});

	batchSeq += 1;

	const otherGoods = await db.goods.get(firstReceived.goodsId);
	const otherBatch = buildBatchDates(otherCreatedAt, otherGoods?.category);

	await db.stockIns.add({
		code: `${otherCode}-1`,
		inboundId: otherId,
		goodsId: firstReceived.goodsId,
		skuId: firstReceived.skuId,
		name: firstReceived.name,
		spec: firstReceived.spec,
		unit: firstReceived.unit,
		quantity: 3,
		slotId: emptySlot?.id,
		slotCode: emptySlot?.code,
		receivedAt: otherCreatedAt,
		batchNo: formatBatchNo(otherCreatedAt, batchSeq),
		productionDate: otherBatch.productionDate,
		expiryDate: otherBatch.expiryDate,
		operatorId: 1,
		operatorName: "超管",
		status,
		createdAt: otherCreatedAt,
	});

	// 待入库的采购入库单：来源「已收货」订单，用于演示收货后必须确认入库才会增加库存
	const receivedOrder = await db.purchaseOrders.filter((item) => item.state === ORDER_INFO.STATE[3]).first();

	if (receivedOrder === undefined) return;

	const receivedItems = (
		await db.purchaseOrderItems.where("orderId").equals(receivedOrder.id).toArray()
	).filter((item) => item.receivedQuantity > 0);

	if (receivedItems.length === 0) return;

	let pendingSeq = (await db.inbounds.count()) + 1;
	let pendingCode = `RK${unix}${pendingSeq}`;

	while ((await db.inbounds.where("code").equals(pendingCode).count()) > 0) {
		pendingCode = `RK${unix}${++pendingSeq}`;
	}

	const pendingAt = receivedOrder.receivedAt ?? now;
	const pendingId = await db.inbounds.add({
		code: pendingCode,
		type: INBOUND_INFO.TYPE[0],
		state: INBOUND_INFO.STATE[0],
		supplierId: receivedOrder.supplierId,
		supplierName: receivedOrder.supplierName,
		orderId: receivedOrder.id,
		orderCode: receivedOrder.code,
		operatorId: 1,
		operatorName: "超管",
		remark: "采购订单收货自动生成，待确认入库",
		status,
		createdAt: pendingAt,
	});

	const [shelves, slots] = await Promise.all([db.shelves.toArray(), db.shelfSlots.toArray()]);
	const pendingStockIns: Omit<StockIn, "id">[] = [];

	for (const item of receivedItems) {
		const goods = await db.goods.get(item.goodsId);
		// 库位预分配与收货逻辑一致：优先同 SKU 已有库位，其次同品类货架的空闲库位
		const slot =
			slots.find((entry) => entry.skuId === item.skuId) ??
			slots.find((entry) => {
				if (entry.skuId !== undefined || entry.status === false) return false;

				const shelf = shelves.find((row) => row.id === entry.shelfId);

				return shelf !== undefined && shelf.status !== false && shelf.category === goods?.category;
			});

		batchSeq += 1;

		const { productionDate, expiryDate } = buildBatchDates(pendingAt, goods?.category);

		pendingStockIns.push({
			code: `${pendingCode}-${pendingStockIns.length + 1}`,
			inboundId: pendingId,
			orderId: receivedOrder.id,
			orderCode: receivedOrder.code,
			supplierId: receivedOrder.supplierId,
			supplierName: receivedOrder.supplierName,
			goodsId: item.goodsId,
			skuId: item.skuId,
			name: item.name,
			spec: item.spec,
			unit: item.unit,
			quantity: item.receivedQuantity,
			slotId: slot?.id,
			slotCode: slot?.code,
			receivedAt: pendingAt,
			batchNo: formatBatchNo(pendingAt, batchSeq),
			productionDate,
			expiryDate,
			operatorId: 1,
			operatorName: "超管",
			status,
			createdAt: pendingAt,
		});
	}

	await db.stockIns.bulkAdd(pendingStockIns);
}

export type { Inbound, InboundState, InboundType };
export { INBOUND_BIZ_TYPE, INBOUND_OPERATE_TYPE, currentBatchSeq, initInbound };
