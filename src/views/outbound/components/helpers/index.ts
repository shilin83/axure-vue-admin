import { omit } from "es-toolkit/object";

/** 出库单字段与标签 */
const COLUMN_OUTBOUND = {
	KEY: {
		CODE: "code",
		TYPE: "type",
		STATE: "state",
		TARGET: "target",
		CUSTOMER: "customerId",
		SALES_ORDER: "salesOrderCode",
		STOCKTAKE: "stocktakeCode",
		LINES: "lineCount",
		QUANTITY: "quantity",
		AMOUNT: "totalAmount",
		OPERATOR: "operatorName",
		OUTBOUND_AT: "outboundAt",
		CREATED_AT: "createdAt",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "出库单号",
		TYPE: "业务类型",
		STATE: "状态",
		TARGET: "出库对象",
		CUSTOMER: "客户",
		SALES_ORDER: "来源订单",
		STOCKTAKE: "来源盘点单",
		LINES: "商品行数",
		QUANTITY: "出库数量",
		AMOUNT: "出库金额",
		OPERATOR: "经办人",
		OUTBOUND_AT: "出库时间",
		CREATED_AT: "创建时间",
		REMARK: "备注",
	},
} as const;

/** 出库明细字段与标签 */
const COLUMN_OUTBOUND_ITEM = {
	KEY: {
		SLOT: "slotCode",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		AVAILABLE: "available",
		QUANTITY: "quantity",
		PRICE: "price",
		AMOUNT: "amount",
	},
	LABEL: {
		SLOT: "出库库位",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		AVAILABLE: "可出库数量",
		QUANTITY: "出库数量",
		PRICE: "销售单价",
		AMOUNT: "金额",
	},
} as const;

/** 出库单状态标签配色 */
const OUTBOUND_TAG = {
	待出库: "warning",
	已出库: "success",
} as const;

/** 出库对象输入提示：按业务类型切换 */
const TARGET_PLACEHOLDER: Recordable<string> = {
	销售出库: "请输入客户名称",
	领用出库: "请输入领用部门",
	报损出库: "请输入报损说明",
};

/** 操作日志业务类型 */
const BIZ_TYPE = "出库管理";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增出库单",
	UPDATE: "编辑出库单",
	DELETE: "删除出库单",
	CONFIRM: "确认出库",
} as const;

/** 新增出库单的初始值 */
const INITIAL_OUTBOUND: Outbound = {
	id: 0,
	code: "",
	type: OUTBOUND_INFO.TYPE[0],
	state: OUTBOUND_INFO.STATE[0],
	target: "",
	totalAmount: 0,
	operatorId: 0,
	operatorName: "",
	remark: "",
	status: true,
};

/** 新增出库明细的初始值 */
const INITIAL_OUTBOUND_ITEM: OutboundItem = {
	id: 0,
	outboundId: 0,
	goodsId: 0,
	skuId: 0,
	name: "",
	spec: "",
	unit: "",
	quantity: 1,
	price: 0,
	amount: 0,
	slotId: 0,
	slotCode: "",
	status: true,
};

/**
 * 生成未占用的出库单号
 *
 * @returns 出库单号，格式 CK{unix}{序号}
 */
async function buildOutboundCode(): Promise<string> {
	const base = `CK${dayjs().unix()}`;
	let sequence = 1;
	let code = `${base}${sequence}`;

	while ((await db.outbounds.where("code").equals(code).count()) > 0) {
		code = `${base}${++sequence}`;
	}

	return code;
}

/**
 * 查询出库单明细
 *
 * @param outboundId 出库单主键
 *
 * @returns 出库明细列表
 */
async function fetchOutboundItems(outboundId: number): Promise<OutboundItem[]> {
	return db.outboundItems.where("outboundId").equals(outboundId).toArray();
}

/**
 * 按业务类型归一化出库明细金额
 *
 * 销售出库按「数量 × 销售单价」计算金额并汇总作为应收来源；
 * 领用/报损属于内部消耗，单价与金额强制归零，避免误生成应收账款。
 *
 * @param type 出库业务类型
 * @param items 出库明细列表
 *
 * @returns 归一化后的明细与出库总额
 */
function normalizeOutboundItems(
	type: OutboundType,
	items: OutboundItem[],
): { items: OutboundItem[]; totalAmount: number } {
	const rows = items.map((item) => {
		const price = type === OUTBOUND_INFO.TYPE[0] ? roundAmount(item.price) : 0;

		return { ...item, price, amount: roundAmount(item.quantity * price) };
	});

	return {
		items: rows,
		totalAmount: roundAmount(rows.reduce((sum, item) => sum + item.amount, 0)),
	};
}

/**
 * 校验出库明细：数量为正整数、同一库位不重复、且不超过该库位当前数量；
 * 销售出库必须填写大于 0 的销售单价，否则无法生成应收账款
 *
 * @param items 出库明细列表
 * @param type 出库业务类型
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
async function validateOutboundItems(items: OutboundItem[], type: OutboundType): Promise<string> {
	if (items.length === 0) return "请至少添加一行出库明细！";

	const seen = new Set<number>();

	for (const [index, item] of items.entries()) {
		if (item.slotId === 0) return `第 ${index + 1} 行：请选择出库库位！`;
		if (!Number.isInteger(item.quantity) || item.quantity <= 0) return `第 ${index + 1} 行：出库数量必须为正整数！`;
		if (type === OUTBOUND_INFO.TYPE[0] && !(item.price > 0)) return `第 ${index + 1} 行：销售出库必须填写大于 0 的销售单价！`;
		if (seen.has(item.slotId)) return `第 ${index + 1} 行：同一库位不能重复出库！`;

		seen.add(item.slotId);

		const slot = await db.shelfSlots.get(item.slotId);

		if (slot === undefined || slot.skuId === undefined) return `第 ${index + 1} 行：库位不存在或已空置！`;
		// 库位实际存放的 SKU 必须与明细一致，否则会扣错库位数量与库存台账
		if (slot.skuId !== item.skuId) return `第 ${index + 1} 行：库位 ${slot.code} 存放的不是所选商品，请重新选择库位！`;
		if (slot.quantity < item.quantity) {
			return `第 ${index + 1} 行：库位 ${slot.code} 仅有 ${slot.quantity}${slot.unit ?? ""}，库存不足！`;
		}
	}

	return "";
}

/**
 * 新增出库单（含明细）
 *
 * @param data 出库单数据（主键为 0）
 * @param items 出库明细列表
 *
 * @returns 新增结果响应
 */
async function createOutbound(data: Outbound, items: OutboundItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();

	try {
		// 销售出库必须选客户主档：只有 free text 会让出库单与应收单无法按主键追溯到客户
		if (data.type === OUTBOUND_INFO.TYPE[0] && data.customerId === undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "销售出库请选择客户！";

			return result;
		}

		if (data.target.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写出库对象！";

			return result;
		}

		const invalid = await validateOutboundItems(items, data.type);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const { items: rows, totalAmount } = normalizeOutboundItems(data.type, items);
		const code = await buildOutboundCode();

		let id = 0;

		await db.transaction("rw", db.outbounds, db.outboundItems, async () => {
			id = await db.outbounds.add({
				...omit(data, [TABLE_COLUMN.KEY.ID]),
				code,
				target: data.target.trim(),
				state: OUTBOUND_INFO.STATE[0],
				outboundAt: undefined,
				totalAmount,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				createdAt: now,
			});

			await db.outboundItems.bulkAdd(
				rows.map((item) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					outboundId: id,
					createdAt: now,
				})),
			);
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CREATE);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 编辑出库单：仅「待出库」可编辑，覆盖式重建明细
 *
 * @param data 出库单数据
 * @param items 出库明细列表
 *
 * @returns 更新结果响应
 */
async function updateOutbound(data: Outbound, items: OutboundItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.outbounds.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== OUTBOUND_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待出库」的出库单可编辑！";

			return result;
		}

		// 订单驱动的出库单禁止人工改单：改业务类型会让订单完成却不挂应收，
		// 改出库对象会让应收客户与订单客户不一致，改明细会让出库数量与订单数量脱节
		if (existing.salesOrderId !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该出库单由销售订单生成，不可编辑；如需调整请删除后重新生成！";

			return result;
		}

		if (data.target.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写出库对象！";

			return result;
		}

		const invalid = await validateOutboundItems(items, data.type);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const { items: rows, totalAmount } = normalizeOutboundItems(data.type, items);
		const payload = {
			type: data.type,
			target: data.target.trim(),
			totalAmount,
			remark: data.remark,
		};

		await db.transaction("rw", db.outbounds, db.outboundItems, async () => {
			// 事务内重读：多标签页同时编辑时事务外的校验会同时通过，
			// 后提交者会覆盖先提交者的明细，也可能改到已确认出库的单据
			const fresh = await db.outbounds.get(data.id);

			if (fresh === undefined || fresh.state !== OUTBOUND_INFO.STATE[0] || fresh.salesOrderId !== undefined) {
				conflict = "出库单已被其他操作更新或已确认出库，请刷新后重试！";

				throw new Error(conflict);
			}

			await db.outbounds.update(data.id, {
				...payload,
				updatedAt: now,
			});

			await db.outboundItems.where("outboundId").equals(data.id).delete();
			await db.outboundItems.bulkAdd(
				rows.map((item) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					outboundId: data.id,
					createdAt: now,
				})),
			);
		});

		await writeLog(data.id, BIZ_TYPE, OPERATE_TYPE.UPDATE, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 删除出库单：仅「待出库」可删除，同时删除明细；
 * 若出库单由销售订单生成，同事务把订单回滚为「已确认」并清空出库单关联，避免订单卡死
 *
 * @param id 出库单主键
 *
 * @returns 删除结果响应
 */
async function deleteOutbound(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.outbounds.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== OUTBOUND_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待出库」的出库单可删除！";

			return result;
		}

		await db.transaction("rw", [db.outbounds, db.outboundItems, db.salesOrders], async () => {
			await db.outboundItems.where("outboundId").equals(id).delete();
			await db.outbounds.delete(id);

			// 来源销售订单同步回滚为「已确认」并解除出库单关联：
			// 否则订单会因 outboundId 残留同时被「重复生成」和「取消/删除」双重拦截，永久卡死无法推进
			// 此时出库尚未确认，库位与库存均未扣减，预占仍为「预占中」，因此无需回滚库存与预占
			if (existing.salesOrderId !== undefined) {
				await db.salesOrders.update(existing.salesOrderId, {
					state: SALES_ORDER_INFO.STATE[2],
					outboundId: undefined,
					outboundCode: undefined,
					updatedAt: now,
				});
			}
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.DELETE);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "出库单已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 查询来源销售订单「预占中」的数量（按 SKU 汇总）
 *
 * 销售订单在下单即确认并预占库存，出库确认前这批货已从可用量中扣除；
 * 出库校验与扣减都必须按本单预占量做补偿，否则订单会被自己的预占挡住。
 *
 * @param orderId 来源销售订单主键，非销售出库时为 undefined
 *
 * @returns SKU 主键 → 预占数量
 */
async function fetchOrderReserved(orderId: number | undefined): Promise<Map<number, number>> {
	const reserved = new Map<number, number>();

	if (orderId === undefined) return reserved;

	const rows = await db.salesOrderReservations.where("orderId").equals(orderId).toArray();

	for (const row of rows) {
		if (row.state !== RESERVATION_STATE.ACTIVE) continue;

		reserved.set(row.skuId, (reserved.get(row.skuId) ?? 0) + row.quantity);
	}

	return reserved;
}

/**
 * 确认出库：在同一事务内扣减库位数量与平台库存，并置为已出库
 *
 * @param id 出库单主键
 *
 * @returns 确认结果响应
 */
async function confirmOutbound(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.outbounds.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== OUTBOUND_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待出库」的出库单可确认出库！";

			return result;
		}

		const items = await fetchOutboundItems(id);
		const invalid = await validateOutboundItems(items, existing.type);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		// 同一 SKU 可能分布在多个库位，需按 SKU 汇总后再校验平台库存
		const quantityBySku = new Map<number, number>();

		for (const item of items) {
			quantityBySku.set(item.skuId, (quantityBySku.get(item.skuId) ?? 0) + item.quantity);
		}

		// 来源销售订单「已确认」时已预占库存，确认出库时才释放；
		// 先取本单预占量，校验与事务内扣减都要把它加回/扣回，否则会重复计算
		const ownReserved = await fetchOrderReserved(existing.salesOrderId);

		for (const [skuId, quantity] of quantityBySku) {
			const inventory = await db.inventories.where("skuId").equals(skuId).first();

			// 可用量已扣除冻结与本单预占，校验时必须把本单预占加回来，
			// 否则订单会被自己的预占挡住，永远无法确认出库
			const usable = inventory === undefined ? 0 : availableQuantity(inventory) + (ownReserved.get(skuId) ?? 0);

			if (inventory === undefined || usable < quantity) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "平台可用库存不足（冻结库存不可出库），无法确认出库！";

				return result;
			}
		}

		let receivable: Receivable | undefined;

		await db.transaction(
			"rw",
			[
				db.outbounds,
				db.outboundItems,
				db.shelfSlots,
				db.inventories,
				db.receivables,
				db.salesOrders,
				db.customers,
				db.salesOrderReservations,
			],
			async () => {
				// 事务内重读单据与明细：确认按钮可能被重复点击或多标签页同时触发，
				// 事务外读到的「待出库」快照已过期时按旧快照扣减，会二次扣减库位与库存台账
				const fresh = await db.outbounds.get(id);

				if (fresh === undefined || fresh.state !== OUTBOUND_INFO.STATE[0]) {
					conflict = "出库单已确认出库或已被删除，请刷新后重试！";

					throw new Error(conflict);
				}

				const freshItems = await fetchOutboundItems(id);

				// 明细在「待出库」阶段可被其他标签页改写，空明细确认会生成无扣减的空出库单
				if (freshItems.length === 0) {
					conflict = "出库明细已变化，请刷新后重试！";

					throw new Error(conflict);
				}

				// 冻结库存不可出库：同一 SKU 可能跨多个库位，需先汇总再与可用量比对；
				// 事务外快照可能已被其他出库或冻结操作改变，必须按事务内台账重新校验
				const freshQuantityBySku = new Map<number, number>();

				freshItems.forEach((item) =>
					freshQuantityBySku.set(item.skuId, (freshQuantityBySku.get(item.skuId) ?? 0) + item.quantity),
				);

				// 预占记录可能已被其他标签页释放或消耗，事务内必须按最新记录重新取
				const reservedInTx = await fetchOrderReserved(fresh.salesOrderId);

				for (const [skuId, quantity] of freshQuantityBySku) {
					const inventory = await db.inventories.where("skuId").equals(skuId).first();

					if (inventory === undefined) {
						conflict = "库存台账不存在，请刷新后重试！";

						throw new Error(conflict);
					}

					if (availableQuantity(inventory) + (reservedInTx.get(skuId) ?? 0) < quantity) {
						conflict = `商品「${inventory.name}」可用库存仅 ${availableQuantity(inventory)}${inventory.unit}（含冻结 ${inventory.frozenQuantity ?? 0}${inventory.unit}），无法确认出库！`;

						throw new Error(conflict);
					}
				}

				for (const item of freshItems) {
					// 事务内库位可能已被删除或被其他出库占用：静默跳过会造成库存扣减但库位未扣，
					// 因此缺失或数量不足时直接回滚整单，保证账实同源
					const slot = await db.shelfSlots.get(item.slotId);

					if (slot === undefined) {
						conflict = `库位 ${item.slotCode} 已被删除，请刷新后重试！`;

						throw new Error(conflict);
					}

					if (slot.quantity < item.quantity) {
						conflict = `库位 ${slot.code} 当前仅有 ${slot.quantity}${slot.unit ?? ""}，请刷新后重试！`;

						throw new Error(conflict);
					}

					const rest = slot.quantity - item.quantity;

					await db.shelfSlots.update(slot.id, {
						quantity: Math.max(0, rest),
						// 扣减到 0 时清空库位 SKU 快照，货架网格与库存「所在库位」同步显示空闲
						skuId: rest > 0 ? slot.skuId : undefined,
						goodsId: rest > 0 ? slot.goodsId : undefined,
						name: rest > 0 ? slot.name : undefined,
						spec: rest > 0 ? slot.spec : undefined,
						unit: rest > 0 ? slot.unit : undefined,
						updatedAt: now,
					});

					const inventory = await db.inventories.where("skuId").equals(item.skuId).first();

					if (inventory === undefined) {
						conflict = `商品「${item.name}」库存台账不存在，请刷新后重试！`;

						throw new Error(conflict);
					}

					await db.inventories.update(inventory.id, {
						quantity: inventory.quantity - item.quantity,
						totalOutbound: inventory.totalOutbound + item.quantity,
						updatedAt: now,
					});
				}

				// 出库即完成承诺：预占转为已消耗并回滚 reservedQuantity，
				// 否则库存已扣减、预占仍挂着，可用量会被同一批货重复扣两次
				if (fresh.salesOrderId !== undefined) {
					const rows = await db.salesOrderReservations.where("orderId").equals(fresh.salesOrderId).toArray();

					for (const row of rows) {
						if (row.state !== RESERVATION_STATE.ACTIVE) continue;

						// 实际出库量可能小于预占量（改单或部分出库），剩余部分按已释放处理
						const consumed = Math.min(row.quantity, freshQuantityBySku.get(row.skuId) ?? 0);

						if (consumed > 0) {
							const inventory = await db.inventories.where("skuId").equals(row.skuId).first();

							if (inventory !== undefined) {
								await db.inventories.update(inventory.id, {
									reservedQuantity: Math.max(0, (inventory.reservedQuantity ?? 0) - consumed),
									updatedAt: now,
								});
							}
						}

						await db.salesOrderReservations.update(row.id, {
							state: consumed >= row.quantity ? RESERVATION_STATE.CONSUMED : RESERVATION_STATE.RELEASED,
							closedAt: now,
							updatedAt: now,
						});
					}
				}

				// 出库单状态每单只回写一次，避免放进明细循环重复更新
				await db.outbounds.update(id, {
					state: OUTBOUND_INFO.STATE[1],
					outboundAt: now,
					updatedAt: now,
				});

				// 来源销售订单同事务回写为「已完成」，保证出库确认成功即订单闭环，异常一并回滚
				if (fresh.salesOrderId !== undefined) {
					await db.salesOrders.update(fresh.salesOrderId, {
						state: SALES_ORDER_INFO.STATE[4],
						updatedAt: now,
					});
				}

				// 销售出库与应收账款同事务生成，保证「出库成功即挂账」，异常时一并回滚
				// 必须在明细循环外调用：循环内重复调用会被幂等校验拦截成 undefined，把已生成的应收覆盖掉
				receivable = await buildReceivableByOutbound(
					{ ...fresh, state: OUTBOUND_INFO.STATE[1], outboundAt: now },
					now,
				);
			},
		);

		await writeLog(
			id,
			BIZ_TYPE,
			OPERATE_TYPE.CONFIRM,
			diffRecord(existing, { ...existing, state: OUTBOUND_INFO.STATE[1], outboundAt: now }),
		);

		if (receivable !== undefined) {
			await writeLog(receivable.id, FINANCE_BIZ_TYPE, FINANCE_OPERATE_TYPE.RECEIVABLE_GENERATE, {
				before: {},
				after: { code: receivable.code, amount: receivable.amount, customerName: receivable.customerName },
			});
		}

		result.code = HTTP_CODE.NO_CONTENT;
		result.message =
			receivable === undefined
				? "出库已确认，库存与库位已扣减！"
				: `出库已确认，库存与库位已扣减，已生成应收单 ${receivable.code}！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_OUTBOUND,
	COLUMN_OUTBOUND_ITEM,
	INITIAL_OUTBOUND,
	INITIAL_OUTBOUND_ITEM,
	OPERATE_TYPE,
	OUTBOUND_TAG,
	TARGET_PLACEHOLDER,
	buildOutboundCode,
	confirmOutbound,
	createOutbound,
	deleteOutbound,
	fetchOutboundItems,
	normalizeOutboundItems,
	updateOutbound,
	validateOutboundItems,
};
