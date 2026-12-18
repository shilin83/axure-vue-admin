import { buildOutboundCode } from "../../views/outbound/components/helpers";

type SalesOrderState = (typeof SALES_ORDER_INFO.STATE)[number];

/** 销售订单单头：客户下单凭证，下单即确认并预占库存，后续驱动生成销售出库单 */
interface SalesOrder extends BaseModel {
	/** 销售订单号，格式 XS{unix}{序号} */
	code: string;
	/** 客户主键 */
	customerId: number;
	/** 客户名称快照 */
	customerName: string;
	/** 订单状态 */
	state: SalesOrderState;
	/** 订单总额（元）：按明细行取整后累加再取整 */
	totalAmount: number;
	/** 下单日期 */
	orderAt: Date;
	/** 期望发货日 */
	expectDate: Date;
	/** 审核人主键 */
	auditorId?: number;
	/** 审核人姓名快照 */
	auditorName?: string;
	/** 审核时间 */
	auditAt?: Date;
	/** 驳回原因 */
	rejectReason: string;
	/** 关联出库单主键（生成出库单后回写） */
	outboundId?: number;
	/** 关联出库单号快照 */
	outboundCode?: string;
	/** 备注 */
	remark: string;
	/** 制单人主键 */
	operatorId: number;
	/** 制单人姓名快照 */
	operatorName: string;
}

/** 销售订单明细：一行一个 SKU，单价取自 SKU 销售价可改 */
interface SalesOrderItem extends BaseModel {
	/** 所属订单主键 */
	orderId: number;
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
	/** 销售数量 */
	quantity: number;
	/** 销售单价（元） */
	price: number;
	/** 小计金额（元）= roundAmount(数量 × 单价) */
	amount: number;
}

/** 预占状态：预占中 → 已消耗（出库确认）/ 已释放（订单取消） */
type ReservationState = "预占中" | "已消耗" | "已释放";

const RESERVATION_STATE = {
	ACTIVE: "预占中",
	CONSUMED: "已消耗",
	RELEASED: "已释放",
} as const;

/**
 * 销售订单库存预占台账
 *
 * 客户下单即「已确认」，按 SKU 占用可用库存，避免多张订单同时承诺同一批货；
 * 出库确认时转为「已消耗」，订单取消时转为「已释放」，两者都会同步回滚
 * `Inventory.reservedQuantity`，保证「可用 = 库存 - 冻结 - 预占」始终成立。
 */
interface SalesOrderReservation extends BaseModel {
	/** 来源销售订单主键 */
	orderId: number;
	/** 来源销售订单号快照 */
	orderCode: string;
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
	/** 预占数量 */
	quantity: number;
	/** 预占状态 */
	state: ReservationState;
	/** 释放或消耗时间 */
	closedAt?: Date;
}

/** 库位分配结果行 */
interface AllocatedSlot {
	/** 库位主键 */
	slotId: number;
	/** 库位编码 */
	slotCode: string;
	/** 从该库位出库的数量 */
	quantity: number;
}

/** 销售订单操作日志业务类型 */
const SALES_ORDER_BIZ_TYPE = "销售订单";

/** 销售订单操作日志类型（`AUDIT_PASS / AUDIT_REJECT` 为历史保留，当前流程不再写入） */
const SALES_ORDER_OPERATE_TYPE = {
	CREATE: "新增销售订单",
	UPDATE: "编辑销售订单",
	AUDIT_PASS: "审核通过",
	AUDIT_REJECT: "审核驳回",
	GENERATE_OUTBOUND: "生成出库单",
	CANCEL: "取消订单",
	DELETE: "删除销售订单",
} as const;

/**
 * 生成未占用的销售订单号
 *
 * @returns 销售订单号，格式 XS{unix}{序号}
 */
async function buildSalesOrderCode(): Promise<string> {
	const base = `XS${dayjs().unix()}`;
	let sequence = 1;
	let code = `${base}${sequence}`;

	while ((await db.salesOrders.where("code").equals(code).count()) > 0) {
		code = `${base}${++sequence}`;
	}

	return code;
}

/**
 * 按 SKU 分配出库库位：依次消耗该 SKU 的可用库位（skuId 匹配且数量大于 0），
 * 同 SKU 跨多个库位时拆成多行；可用总量不足时返回空数组，由调用方拦截并提示库存不足。
 *
 * 种子初始化与运行时「生成出库单」共用本函数，保证库位分配口径一致。
 *
 * @param skuId 平台商品 SKU 主键
 * @param need 需要出库的数量
 *
 * @returns 分配后的库位行列表，不足时返回空数组
 */
async function allocateOutboundSlots(skuId: number, need: number): Promise<AllocatedSlot[]> {
	if (!Number.isInteger(need) || need <= 0) return [];

	const slots = (await db.shelfSlots.where("skuId").equals(skuId).toArray()).filter((slot) => slot.quantity > 0);
	const rows: AllocatedSlot[] = [];
	let rest = need;

	for (const slot of slots) {
		if (rest <= 0) break;

		const take = Math.min(rest, slot.quantity);
		rows.push({ slotId: slot.id, slotCode: slot.code, quantity: take });
		rest -= take;
	}

	// 可用总量不足，返回空数组交由调用方拦截，避免生成无法确认的废单
	return rest > 0 ? [] : rows;
}

/**
 * 初始化销售订单种子数据：覆盖已确认、已取消、已生成出库、已完成四种业务状态，
 * 已确认与已生成出库订单会写入库存预占台账（合计 4 台），
 * 其中已完成订单关联 initOutbound 生成的已出库销售单（回写来源关联），
 * 保证订单→出库→应收链路与「下单预占 → 取消/出库释放」均可演示。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initSalesOrder(createdAt: Date, status: boolean): Promise<void> {
	const now = currentDate();
	const operatorId = 1;
	const operatorName = "超管";
	const salePrice = 5999;

	const customers = await db.customers.orderBy("id").toArray();

	if (customers.length < 2) {
		return;
	}

	const [jdCustomer, tmCustomer] = customers as [Customer, Customer];
	const inventory = await db.inventories.filter((item) => item.quantity > 0).first();

	if (inventory === undefined) {
		return;
	}

	// 明细行构造器：统一快照口径
	const buildItem = (orderId: number, quantity: number) => ({
		orderId,
		goodsId: inventory.goodsId,
		skuId: inventory.skuId,
		name: inventory.name,
		spec: inventory.spec,
		unit: inventory.unit,
		quantity,
		price: salePrice,
		amount: roundAmount(quantity * salePrice),
		status,
		createdAt,
	});

	// 预占库存并写占用台账：订单「已确认」即承诺出货，需同步减少可用库存
	const reserveSeed = async (orderId: number, orderCode: string, quantity: number, at: Date): Promise<void> => {
		await db.salesOrderReservations.add({
			orderId,
			orderCode,
			goodsId: inventory.goodsId,
			skuId: inventory.skuId,
			name: inventory.name,
			spec: inventory.spec,
			unit: inventory.unit,
			quantity,
			state: RESERVATION_STATE.ACTIVE,
			status,
			createdAt: at,
		});

		// 同一 SKU 可能被多张订单预占，必须基于最新台账累加，避免互相覆盖
		const fresh = await db.inventories.get(inventory.id);

		await db.inventories.update(inventory.id, {
			reservedQuantity: (fresh?.reservedQuantity ?? 0) + quantity,
			updatedAt: at,
		});
	};

	// 订单 C：已确认（客户下单即确认并预占库存），可直接演示生成出库单
	const pendingCode = await buildSalesOrderCode();
	const pendingId = await db.salesOrders.add({
		code: pendingCode,
		customerId: tmCustomer.id,
		customerName: tmCustomer.name,
		state: SALES_ORDER_INFO.STATE[2],
		totalAmount: roundAmount(salePrice),
		orderAt: dayjs(now).subtract(1, "day").toDate(),
		expectDate: dayjs(now).add(2, "day").toDate(),
		rejectReason: "",
		remark: "双十二活动补单，已确认并预占库存",
		operatorId,
		operatorName,
		status,
		createdAt,
	});

	await db.salesOrderItems.add(buildItem(pendingId, 1));
	await reserveSeed(pendingId, pendingCode, 1, now);

	// 订单 D：已取消（客户撤单，预占已释放，用于演示取消不再占用可用库存）
	const cancelCode = await buildSalesOrderCode();
	const cancelId = await db.salesOrders.add({
		code: cancelCode,
		customerId: tmCustomer.id,
		customerName: tmCustomer.name,
		state: SALES_ORDER_INFO.STATE[5],
		totalAmount: roundAmount(salePrice * 2),
		orderAt: dayjs(now).subtract(3, "day").toDate(),
		expectDate: dayjs(now).subtract(1, "day").toDate(),
		rejectReason: "",
		remark: "客户调整采购计划，下单后取消，库存已释放",
		operatorId,
		operatorName,
		status,
		createdAt: dayjs(now).subtract(3, "day").toDate(),
	});

	await db.salesOrderItems.add(buildItem(cancelId, 2));

	// 订单 E：已确认（下单即预占），可直接演示「生成出库单」
	const approvedCustomer = customers[2];

	if (approvedCustomer !== undefined) {
		const approvedCode = await buildSalesOrderCode();
		const approvedId = await db.salesOrders.add({
			code: approvedCode,
			customerId: approvedCustomer.id,
			customerName: approvedCustomer.name,
			state: SALES_ORDER_INFO.STATE[2],
			totalAmount: roundAmount(salePrice * 2),
			orderAt: dayjs(now).subtract(1, "day").toDate(),
			expectDate: dayjs(now).add(3, "day").toDate(),
			auditorId: operatorId,
			auditorName: operatorName,
			auditAt: now,
			rejectReason: "",
			remark: "渠道补货订单，已确认待生成出库单",
			operatorId,
			operatorName,
			status,
			createdAt: dayjs(now).subtract(1, "day").toDate(),
		});

		await db.salesOrderItems.add(buildItem(approvedId, 2));
		await reserveSeed(approvedId, approvedCode, 2, now);
	}

	// 订单 A：已完成，关联 initOutbound 生成的已出库销售单并回写来源关联
	const finishedOutbound = await db.outbounds
		.filter((item) => item.type === OUTBOUND_INFO.TYPE[0] && item.state === OUTBOUND_INFO.STATE[1])
		.first();

	if (finishedOutbound !== undefined) {
		const finishedItems = await db.outboundItems.where("outboundId").equals(finishedOutbound.id).toArray();
		const finishedCode = await buildSalesOrderCode();
		const finishedId = await db.salesOrders.add({
			code: finishedCode,
			customerId: jdCustomer.id,
			customerName: jdCustomer.name,
			state: SALES_ORDER_INFO.STATE[4],
			totalAmount: roundAmount(finishedOutbound.totalAmount ?? 0),
			orderAt: dayjs(finishedOutbound.outboundAt ?? now).subtract(2, "day").toDate(),
			expectDate: finishedOutbound.outboundAt ?? now,
			auditorId: operatorId,
			auditorName: operatorName,
			auditAt: dayjs(finishedOutbound.outboundAt ?? now).subtract(1, "day").toDate(),
			outboundId: finishedOutbound.id,
			outboundCode: finishedOutbound.code,
			rejectReason: "",
			remark: "双十二预售订单，已出库完成",
			operatorId,
			operatorName,
			status,
			createdAt: dayjs(finishedOutbound.outboundAt ?? now).subtract(2, "day").toDate(),
		});

		await db.salesOrderItems.bulkAdd(
			finishedItems.map((item) => ({
				orderId: finishedId,
				goodsId: item.goodsId,
				skuId: item.skuId,
				name: item.name,
				spec: item.spec,
				unit: item.unit,
				quantity: item.quantity,
				price: item.price,
				amount: item.amount,
				status,
				createdAt: finishedOutbound.outboundAt ?? now,
			})),
		);

		// 回写出库单的来源销售订单关联，保证出库列表可追溯到订单；
		// 同时补客户主键，让种子出库单也能直接关联客户主档（而非只靠 target 文本）
		await db.outbounds.update(finishedOutbound.id, {
			salesOrderId: finishedId,
			salesOrderCode: finishedCode,
			customerId: jdCustomer.id,
		});
	}

	// 订单 B：已生成出库，新生成一张待出库销售出库单（自动分配库位，确认出库后回写完成并生成应收）
	const allocated = await allocateOutboundSlots(inventory.skuId, 1);

	if (allocated.length > 0) {
		const shippedCode = await buildSalesOrderCode();
		const outboundCode = await buildOutboundCode();
		const shippedAmount = roundAmount(salePrice);

		const shippedId = await db.salesOrders.add({
			code: shippedCode,
			customerId: jdCustomer.id,
			customerName: jdCustomer.name,
			state: SALES_ORDER_INFO.STATE[6],
			totalAmount: shippedAmount,
			orderAt: dayjs(now).subtract(1, "day").toDate(),
			expectDate: dayjs(now).add(1, "day").toDate(),
			auditorId: operatorId,
			auditorName: operatorName,
			auditAt: now,
			rejectReason: "",
			remark: "常规补货订单，待出库确认",
			operatorId,
			operatorName,
			status,
			createdAt: dayjs(now).subtract(1, "day").toDate(),
		});

		await db.salesOrderItems.add(buildItem(shippedId, 1));
		// 已生成出库但未确认的订单仍占用库存，确认出库时释放并转为实际扣减
		await reserveSeed(shippedId, shippedCode, 1, now);

		const outboundId = await db.outbounds.add({
			code: outboundCode,
			type: OUTBOUND_INFO.TYPE[0],
			state: OUTBOUND_INFO.STATE[0],
			target: jdCustomer.name,
			// 种子出库单同样携带客户主键，保证「出库 → 应收」全程可按主档关联
			customerId: jdCustomer.id,
			totalAmount: shippedAmount,
			salesOrderId: shippedId,
			salesOrderCode: shippedCode,
			operatorId,
			operatorName,
			remark: `销售订单 ${shippedCode} 自动生成`,
			status,
			createdAt: now,
		});

		await db.outboundItems.bulkAdd(
			allocated.map((slot) => ({
				outboundId,
				goodsId: inventory.goodsId,
				skuId: inventory.skuId,
				name: inventory.name,
				spec: inventory.spec,
				unit: inventory.unit,
				quantity: slot.quantity,
				price: salePrice,
				amount: roundAmount(slot.quantity * salePrice),
				slotId: slot.slotId,
				slotCode: slot.slotCode,
				status,
				createdAt: now,
			})),
		);

		await db.salesOrders.update(shippedId, {
			outboundId,
			outboundCode: outboundCode,
		});
	}
}

export type { AllocatedSlot, ReservationState, SalesOrder, SalesOrderItem, SalesOrderReservation, SalesOrderState };
export {
	RESERVATION_STATE,
	SALES_ORDER_BIZ_TYPE,
	SALES_ORDER_OPERATE_TYPE,
	allocateOutboundSlots,
	buildSalesOrderCode,
	initSalesOrder,
};
