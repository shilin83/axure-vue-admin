import { omit } from "es-toolkit/object";

import { buildOutboundCode } from "../../../outbound/components/helpers";

/** 销售订单字段与标签 */
const COLUMN_SALES_ORDER = {
	KEY: {
		CODE: "code",
		CUSTOMER: "customerName",
		STATE: "state",
		TOTAL_AMOUNT: "totalAmount",
		ORDER_AT: "orderAt",
		EXPECT_DATE: "expectDate",
		OUTBOUND_CODE: "outboundCode",
		OPERATOR: "operatorName",
		REMARK: "remark",
		CREATED_AT: "createdAt",
	},
	LABEL: {
		CODE: "销售订单号",
		CUSTOMER: "客户",
		STATE: "状态",
		TOTAL_AMOUNT: "订单金额",
		ORDER_AT: "下单日期",
		EXPECT_DATE: "期望发货日",
		OUTBOUND_CODE: "关联出库单",
		OPERATOR: "制单人",
		REMARK: "备注",
		CREATED_AT: "创建时间",
	},
} as const;

/** 销售订单明细字段与标签 */
const COLUMN_SALES_ORDER_ITEM = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		PRICE: "price",
		AMOUNT: "amount",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "数量",
		PRICE: "销售单价",
		AMOUNT: "金额",
	},
} as const;

/** 新增销售订单的初始值 */
const INITIAL_SALES_ORDER: SalesOrder = {
	id: 0,
	code: "",
	customerId: 0,
	customerName: "",
	state: SALES_ORDER_INFO.STATE[2],
	totalAmount: 0,
	orderAt: new Date(),
	expectDate: new Date(),
	rejectReason: "",
	remark: "",
	operatorId: 0,
	operatorName: "",
};

/** 新增销售订单明细的初始值 */
const INITIAL_SALES_ORDER_ITEM: SalesOrderItem = {
	id: 0,
	orderId: 0,
	goodsId: 0,
	skuId: 0,
	name: "",
	spec: "",
	unit: "",
	quantity: 1,
	price: 0,
	amount: 0,
};

/**
 * 校验销售订单明细：至少一行、同 SKU 不重复、数量为正整数、单价大于 0
 *
 * @param items 订单明细列表
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
function validateSalesOrderItems(items: SalesOrderItem[]): string {
	if (items.length === 0) return "请至少添加一行商品明细！";

	const seen = new Set<number>();

	for (const [index, item] of items.entries()) {
		if (item.skuId === 0) return `第 ${index + 1} 行：请选择商品！`;
		if (!Number.isInteger(item.quantity) || item.quantity <= 0)
			return `第 ${index + 1} 行：销售数量必须为正整数！`;
		if (!(item.price > 0)) return `第 ${index + 1} 行：销售单价必须大于 0！`;
		if (seen.has(item.skuId)) return `第 ${index + 1} 行：同一商品不能重复添加！`;

		seen.add(item.skuId);
	}

	return "";
}

/**
 * 校验客户有效性：必须存在且处于启用状态，停用客户禁止下单（参照生成采购订单前校验供应商状态）
 *
 * @param customerId 客户主键
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
async function validateCustomer(customerId: number): Promise<string> {
	const customer = await db.customers.get(customerId);

	if (customer === undefined) return "客户不存在！";
	if (customer.status === false) return "客户已停用，无法下单！";

	return "";
}

/**
 * 计算明细金额与订单总额：明细先行取整，订单总额按明细合计再取整，保证总额与明细合计一致
 *
 * @param items 订单明细列表
 *
 * @returns 带金额的明细与订单总额
 */
function calculateAmount(items: SalesOrderItem[]): { items: SalesOrderItem[]; totalAmount: number } {
	const rows = items.map((item) => ({ ...item, amount: roundAmount(item.quantity * item.price) }));

	return {
		items: rows,
		totalAmount: roundAmount(rows.reduce((sum, item) => sum + item.amount, 0)),
	};
}

/**
 * 按明细汇总各 SKU 的数量（同一 SKU 可能拆成多行时合并）
 *
 * @param items 明细行（至少包含 SKU 与数量）
 *
 * @returns SKU 主键 → 数量
 */
function sumQuantityBySku(items: { skuId: number; quantity: number }[]): Map<number, number> {
	const quantityBySku = new Map<number, number>();

	for (const item of items) {
		quantityBySku.set(item.skuId, (quantityBySku.get(item.skuId) ?? 0) + item.quantity);
	}

	return quantityBySku;
}

/**
 * 预占订单库存（必须在事务内调用）
 *
 * 客户下单即确认，可用库存需立刻扣减为「预占」，否则多张订单会重复承诺同一批货；
 * 校验与写入都基于事务内最新台账，与出库、报损、其他订单并发时不会超卖。
 *
 * @param orderId 订单主键
 * @param orderCode 订单号快照
 * @param items 订单明细
 * @param at 发生时间
 *
 * @returns 校验通过返回空字符串，库存不足时返回提示语
 */
async function reserveOrderStock(
	orderId: number,
	orderCode: string,
	items: SalesOrderItem[],
	at: Date,
): Promise<string> {
	const quantityBySku = sumQuantityBySku(items);

	for (const [skuId, quantity] of quantityBySku) {
		const inventory = await db.inventories.where("skuId").equals(skuId).first();

		if (inventory === undefined) return "商品库存台账不存在，无法下单！";

		const available = availableQuantity(inventory);

		if (available < quantity) {
			return `商品「${inventory.name}」可用库存仅 ${available}${inventory.unit}（冻结 ${inventory.frozenQuantity ?? 0}、预占 ${inventory.reservedQuantity ?? 0}${inventory.unit}），无法承诺该订单！`;
		}

		await db.inventories.update(inventory.id, {
			reservedQuantity: (inventory.reservedQuantity ?? 0) + quantity,
			updatedAt: at,
		});

		await db.salesOrderReservations.add({
			orderId,
			orderCode,
			goodsId: inventory.goodsId,
			skuId,
			name: inventory.name,
			spec: inventory.spec,
			unit: inventory.unit,
			quantity,
			state: RESERVATION_STATE.ACTIVE,
			status: true,
			createdAt: at,
		});
	}

	return "";
}

/**
 * 释放订单未消耗的预占（必须在事务内调用）
 *
 * 取消订单、编辑明细前调用，把「预占中」的数量退回可用库存并置为「已释放」，
 * 否则被取消的订单会永久占用库存，导致后续订单误判无货。
 *
 * @param orderId 订单主键
 * @param at 发生时间
 *
 * @returns 无内容
 */
async function releaseOrderStock(orderId: number, at: Date): Promise<void> {
	const rows = await db.salesOrderReservations.where("orderId").equals(orderId).toArray();

	for (const row of rows) {
		if (row.state !== RESERVATION_STATE.ACTIVE) continue;

		const inventory = await db.inventories.where("skuId").equals(row.skuId).first();

		if (inventory !== undefined) {
			await db.inventories.update(inventory.id, {
				reservedQuantity: Math.max(0, (inventory.reservedQuantity ?? 0) - row.quantity),
				updatedAt: at,
			});
		}

		await db.salesOrderReservations.update(row.id, {
			state: RESERVATION_STATE.RELEASED,
			closedAt: at,
			updatedAt: at,
		});
	}
}

/**
 * 查询全部销售订单
 *
 * @returns 销售订单列表
 */
async function fetchSalesOrders(): Promise<SalesOrder[]> {
	return db.salesOrders.orderBy("id").toArray();
}

/**
 * 查询销售订单明细
 *
 * @param orderId 订单主键
 *
 * @returns 订单明细列表
 */
async function fetchSalesOrderItems(orderId: number): Promise<SalesOrderItem[]> {
	return db.salesOrderItems.where("orderId").equals(orderId).toArray();
}

/**
 * 新增销售订单：校验客户与明细后落库，下单即「已确认」并预占库存
 *
 * @param data 订单头数据（主键为 0）
 * @param items 订单明细列表
 *
 * @returns 新增结果响应
 */
async function createSalesOrder(data: SalesOrder, items: SalesOrderItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	// 预占冲突提示：事务内写入、catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const customerInvalid = await validateCustomer(data.customerId);

		if (customerInvalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = customerInvalid;

			return result;
		}

		const invalid = validateSalesOrderItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const { items: rows, totalAmount } = calculateAmount(items);
		const code = await buildSalesOrderCode();

		let id = 0;

		// 下单即承诺出货：订单与库存预占必须同事务，否则会出现「订单已确认但库存未占」的超卖
		await db.transaction(
			"rw",
			[db.salesOrders, db.salesOrderItems, db.inventories, db.salesOrderReservations],
			async () => {
				id = await db.salesOrders.add({
					...omit(data, [TABLE_COLUMN.KEY.ID]),
					code,
					state: SALES_ORDER_INFO.STATE[2],
					totalAmount,
					rejectReason: "",
					operatorId: auth.employeeId,
					operatorName: auth.name,
					createdAt: now,
				});

				await db.salesOrderItems.bulkAdd(
					rows.map((item) => ({ ...omit(item, [TABLE_COLUMN.KEY.ID]), orderId: id, createdAt: now })),
				);

				// 预占失败直接抛错回滚：不允许出现「订单已确认但库存未占」的超卖单
				const reserved = await reserveOrderStock(id, code, rows, now);

				if (reserved !== "") {
					conflict = reserved;

					throw new Error(conflict);
				}
			},
		);

		await writeLog(id, SALES_ORDER_BIZ_TYPE, SALES_ORDER_OPERATE_TYPE.CREATE, { before: {}, after: data });

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 编辑销售订单：仅「已确认」且未生成出库单的订单可编辑
 *
 * 明细变更会同步重算预占：先释放原预占，再按新明细重新占用，避免改单后残留占用。
 *
 * @param data 订单头数据
 * @param items 订单明细列表
 *
 * @returns 编辑结果响应
 */
async function updateSalesOrder(data: SalesOrder, items: SalesOrderItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	let conflict = "";

	try {
		const existing = await db.salesOrders.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== SALES_ORDER_INFO.STATE[2] || existing.outboundId !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已确认」且未生成出库单的订单可编辑！";

			return result;
		}

		// 客户未变更时跳过停用校验：客户停用不应阻塞存量订单的修改，
		// 只有改选客户时才校验新客户是否存在且启用
		if (data.customerId !== existing.customerId) {
			const customerInvalid = await validateCustomer(data.customerId);

			if (customerInvalid !== "") {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = customerInvalid;

				return result;
			}
		}

		const invalid = validateSalesOrderItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const { items: rows, totalAmount } = calculateAmount(items);
		const payload = omit(data, [TABLE_COLUMN.KEY.ID]);

		await db.transaction(
			"rw",
			[db.salesOrders, db.salesOrderItems, db.inventories, db.salesOrderReservations],
			async () => {
				await db.salesOrders.update(data.id, {
					...payload,
					totalAmount,
					state: SALES_ORDER_INFO.STATE[2],
					updatedAt: now,
				});

				// 覆盖式重建明细：先删旧再插新，保证行内容与表单完全一致
				await db.salesOrderItems.where("orderId").equals(data.id).delete();
				await db.salesOrderItems.bulkAdd(
					rows.map((item) => ({ ...omit(item, [TABLE_COLUMN.KEY.ID]), orderId: data.id, createdAt: now })),
				);

				// 先释放旧预占再重新占用：直接叠加会把旧明细的数量重复计入，
				// 导致改单后可用库存被无端扣减
				await releaseOrderStock(data.id, now);

				const reserved = await reserveOrderStock(data.id, existing.code, rows, now);

				if (reserved !== "") {
					conflict = reserved;

					throw new Error(conflict);
				}
			},
		);

		await writeLog(data.id, SALES_ORDER_BIZ_TYPE, SALES_ORDER_OPERATE_TYPE.UPDATE, diffRecord(existing, payload));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 生成销售出库单：已确认订单一键生成出库单，自动按 SKU 分配库位，同事务回写订单为「已生成出库」。
 * 库存校验前置于此环节：订单预占量与可用库存合计不足时整体拦截，避免生成无法确认的废单。
 *
 * @param id 订单主键
 *
 * @returns 生成结果响应
 */
async function generateOutbound(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.salesOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== SALES_ORDER_INFO.STATE[2]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已确认」的订单可生成出库单！";

			return result;
		}

		if (existing.outboundId !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该订单已生成出库单，请勿重复生成！";

			return result;
		}

		const items = await fetchSalesOrderItems(id);

		if (items.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "订单明细为空，无法生成出库单！";

			return result;
		}

		// 出库单号在事务内生成并查重，避免同秒并发被抢占后整单失败
		let outboundCode = "";

		await db.transaction(
			"rw",
			[
				db.salesOrders,
				db.salesOrderItems,
				db.salesOrderReservations,
				db.outbounds,
				db.outboundItems,
				db.shelfSlots,
				db.inventories,
			],
			async () => {
			// 事务内重读订单与明细：多标签页同时生成出库单时事务外的状态校验会同时通过，
			// 结果是一张订单挂多张出库单并重复扣减库存
			const fresh = await db.salesOrders.get(id);

			if (fresh === undefined || fresh.state !== SALES_ORDER_INFO.STATE[2] || fresh.outboundId !== undefined) {
				conflict = "订单状态已变更或已生成出库单，请刷新后重试！";

				throw new Error(conflict);
			}

			const freshItems = await db.salesOrderItems.where("orderId").equals(id).toArray();

			if (freshItems.length === 0) {
				conflict = "订单明细为空，无法生成出库单！";

				throw new Error(conflict);
			}

			// 可用库存已扣除冻结与本单预占：校验时必须把本单预占加回来，
			// 否则订单会被自己的预占挡住，永远无法生成出库单
			const reservations = await db.salesOrderReservations.where("orderId").equals(id).toArray();
			const reservedBySku = new Map<number, number>();

			for (const row of reservations) {
				if (row.state !== RESERVATION_STATE.ACTIVE) continue;

				reservedBySku.set(row.skuId, (reservedBySku.get(row.skuId) ?? 0) + row.quantity);
			}

			for (const item of freshItems) {
				const inventory = await db.inventories.where("skuId").equals(item.skuId).first();

				if (inventory === undefined) {
					conflict = `商品「${item.name}」库存台账不存在，请刷新后重试！`;

					throw new Error(conflict);
				}

				const usable = availableQuantity(inventory) + (reservedBySku.get(item.skuId) ?? 0);

				if (usable < item.quantity) {
					conflict = `商品「${item.name}」可用库存不足（冻结 ${inventory.frozenQuantity ?? 0}${item.unit}），无法生成出库单！`;

					throw new Error(conflict);
				}
			}

			// 库位分配必须在事务内完成：库位是并发争抢的共享资源，
			// 事务外只读分配会让两张订单同时占用同一库位的同一批数量，生成必然确认失败的废单
			const allocations: { item: SalesOrderItem; slots: AllocatedSlot[] }[] = [];

			for (const item of freshItems) {
				const slots = await allocateOutboundSlots(item.skuId, item.quantity);

				if (slots.length === 0) {
					conflict = `商品「${item.name}」当前库存不足，无法生成出库单！`;

					throw new Error(conflict);
				}

				allocations.push({ item, slots });
			}

			outboundCode = await buildOutboundCode();

			// 单号在同一秒内可能被其他标签页抢占，命中唯一索引前先给出可读提示
			if ((await db.outbounds.where("code").equals(outboundCode).count()) > 0) {
				conflict = "出库单号冲突，请重试！";

				throw new Error(conflict);
			}

			const outboundId = await db.outbounds.add({
				code: outboundCode,
				type: OUTBOUND_INFO.TYPE[0],
				state: OUTBOUND_INFO.STATE[0],
				target: fresh.customerName,
				// 出库单直达客户主档：应收据此关联客户，避免仅靠名称文本导致主档断链
				customerId: fresh.customerId,
				totalAmount: fresh.totalAmount,
				salesOrderId: fresh.id,
				salesOrderCode: fresh.code,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: `销售订单 ${fresh.code} 自动生成`,
				status: true,
				createdAt: now,
			});

			await db.outboundItems.bulkAdd(
				allocations.flatMap(({ item, slots }) =>
					slots.map((slot) => ({
						outboundId,
						goodsId: item.goodsId,
						skuId: item.skuId,
						name: item.name,
						spec: item.spec,
						unit: item.unit,
						quantity: slot.quantity,
						price: item.price,
						amount: roundAmount(slot.quantity * item.price),
						slotId: slot.slotId,
						slotCode: slot.slotCode,
						status: true,
						createdAt: now,
					})),
				),
			);

			// 回写订单为「已生成出库」：此时库存尚未扣减，需待出库确认后才进入「已完成」
			await db.salesOrders.update(id, {
				state: SALES_ORDER_INFO.STATE[6],
				outboundId,
				outboundCode,
				updatedAt: now,
			});
		});

		// 双向日志：订单侧记录生成动作，出库侧记录新增并标注来源订单，便于追溯
		await writeLog(id, SALES_ORDER_BIZ_TYPE, SALES_ORDER_OPERATE_TYPE.GENERATE_OUTBOUND);
		await writeLog(id, OUTBOUND_BIZ_TYPE, OUTBOUND_OPERATE_TYPE.CREATE, {
			before: {},
			after: { code: outboundCode, source: existing.code },
		});

		result.code = HTTP_CODE.CREATED;
		result.message = `已生成出库单 ${outboundCode}，请前往出库管理确认出库！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 取消销售订单：仅「已确认」且未生成出库单的订单可取消，同事务释放预占库存
 *
 * @param id 订单主键
 *
 * @returns 取消结果响应
 */
async function cancelSalesOrder(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.salesOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== SALES_ORDER_INFO.STATE[2]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已确认」的订单可取消！";

			return result;
		}

		if (existing.outboundId !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "已生成出库单的订单不可取消！";

			return result;
		}

		// 取消与释放预占同事务：只改状态不释放会让被取消的订单永久占住库存
		await db.transaction("rw", [db.salesOrders, db.inventories, db.salesOrderReservations], async () => {
			await db.salesOrders.update(id, {
				state: SALES_ORDER_INFO.STATE[5],
				updatedAt: now,
			});

			await releaseOrderStock(id, now);
		});

		await writeLog(id, SALES_ORDER_BIZ_TYPE, SALES_ORDER_OPERATE_TYPE.CANCEL);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "订单已取消，预占库存已释放！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 删除销售订单：仅「已确认」且未生成出库单的订单可删除，同事务释放预占库存
 *
 * @param id 订单主键
 *
 * @returns 删除结果响应
 */
async function deleteSalesOrder(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.salesOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== SALES_ORDER_INFO.STATE[2]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已确认」的订单可删除！";

			return result;
		}

		if (existing.outboundId !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "已生成出库单的订单不可删除！";

			return result;
		}

		await db.transaction(
			"rw",
			[db.salesOrders, db.salesOrderItems, db.inventories, db.salesOrderReservations],
			async () => {
				// 物理删除前先释放预占：否则订单行已消失，占用记录会变成无法追溯的僵尸占用
				await releaseOrderStock(id, now);

				await db.salesOrderItems.where("orderId").equals(id).delete();
				await db.salesOrderReservations.where("orderId").equals(id).delete();
				await db.salesOrders.delete(id);
			},
		);

		await writeLog(id, SALES_ORDER_BIZ_TYPE, SALES_ORDER_OPERATE_TYPE.DELETE);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.DELETED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	COLUMN_SALES_ORDER,
	COLUMN_SALES_ORDER_ITEM,
	INITIAL_SALES_ORDER,
	INITIAL_SALES_ORDER_ITEM,
	cancelSalesOrder,
	createSalesOrder,
	deleteSalesOrder,
	fetchSalesOrderItems,
	fetchSalesOrders,
	generateOutbound,
	updateSalesOrder,
};
