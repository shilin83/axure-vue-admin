import { omit } from "es-toolkit/object";

/** 入库单字段与标签 */
const COLUMN_INBOUND = {
	KEY: {
		CODE: "code",
		TYPE: "type",
		STATE: "state",
		SUPPLIER: "supplierName",
		ORDER_CODE: "orderCode",
		STOCKTAKE: "stocktakeCode",
		SOURCE: "source",
		LINES: "lineCount",
		QUANTITY: "quantity",
		OPERATOR: "operatorName",
		INBOUND_AT: "inboundAt",
		CREATED_AT: "createdAt",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "入库单号",
		TYPE: "入库类型",
		STATE: "状态",
		SUPPLIER: "供应商",
		ORDER_CODE: "来源单号",
		STOCKTAKE: "来源盘点单",
		SOURCE: "供应商 / 来源单号",
		LINES: "商品行数",
		QUANTITY: "入库数量",
		OPERATOR: "操作人",
		INBOUND_AT: "入库时间",
		CREATED_AT: "创建时间",
		REMARK: "备注",
	},
} as const;

/** 入库明细字段与标签 */
const COLUMN_INBOUND_ITEM = {
	KEY: {
		SLOT: "slotCode",
		BATCH: "batchNo",
		EXPIRY: "expiryDate",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
	},
	LABEL: {
		SLOT: "入库库位",
		BATCH: "批次号",
		EXPIRY: "到期日",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "入库数量",
	},
} as const;

/** 采购退货单字段与标签 */
const COLUMN_RETURN_ORDER = {
	KEY: {
		CODE: "code",
		ORDER_CODE: "orderCode",
		SUPPLIER: "supplierName",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		REASON: "reason",
		CREATED_AT: "createdAt",
	},
	LABEL: {
		CODE: "退货单号",
		ORDER_CODE: "订单编码",
		SUPPLIER: "供应商",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "退货数量",
		REASON: "差异原因",
		CREATED_AT: "生成时间",
	},
} as const;

/** 入库单状态标签配色 */
const INBOUND_TAG = {
	待入库: "warning",
	已入库: "success",
} as const;

/** 操作日志业务类型 */
const BIZ_TYPE = "入库管理";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增入库单",
	UPDATE: "编辑入库单",
	DELETE: "删除入库单",
	CONFIRM: "确认入库",
} as const;

/** 新增入库单的初始值：类型固定为其他入库，采购入库由收货自动生成 */
const INITIAL_INBOUND: Inbound = {
	id: 0,
	code: "",
	type: INBOUND_INFO.TYPE[1],
	state: INBOUND_INFO.STATE[0],
	operatorId: 0,
	operatorName: "",
	remark: "",
	status: true,
};

/** 新增入库明细的初始值 */
const INITIAL_INBOUND_ITEM: StockIn = {
	id: 0,
	code: "",
	inboundId: 0,
	goodsId: 0,
	skuId: 0,
	name: "",
	spec: "",
	unit: "",
	quantity: 1,
	receivedAt: currentDate(),
	// 批次与效期在保存时按当日序号与商品品类保质期生成，此处仅占位
	batchNo: "",
	productionDate: currentDate(),
	expiryDate: currentDate(),
	operatorId: 0,
	operatorName: "",
	status: true,
};

/**
 * 为入库明细补齐批次与效期
 *
 * 手工新增的明细没有批次号，需按当日序号生成；编辑时已有批次的明细保持不变，
 * 避免重新保存把历史批次号覆盖成新批次，导致批次追溯断链。
 *
 * @param items 入库明细列表
 * @param now 业务发生时间
 *
 * @returns 补齐批次与效期后的明细列表
 */
async function assignBatch(items: StockIn[], now: Date): Promise<StockIn[]> {
	let sequence = await currentBatchSeq(now);
	const goodsList = await db.goods.bulkGet([...new Set(items.map((item) => item.goodsId))]);
	const goodsMap = new Map(goodsList.filter((item) => item !== undefined).map((item) => [item.id, item]));

	return items.map((item) => {
		if (item.batchNo !== undefined && item.batchNo !== "") return item;

		sequence += 1;

		const { productionDate, expiryDate } = buildBatchDates(now, goodsMap.get(item.goodsId)?.category);

		return {
			...item,
			batchNo: formatBatchNo(now, sequence),
			productionDate,
			expiryDate,
		};
	});
}

/**
 * 生成未占用的入库单号
 *
 * @returns 入库单号，格式 RK{unix}{序号}
 */
async function buildInboundCode(): Promise<string> {
	const base = `RK${dayjs().unix()}`;
	let sequence = 1;
	let code = `${base}${sequence}`;

	while ((await db.inbounds.where("code").equals(code).count()) > 0) {
		code = `${base}${++sequence}`;
	}

	return code;
}

/**
 * 查询入库单明细
 *
 * @param inboundId 入库单主键
 *
 * @returns 入库明细列表
 */
async function fetchInboundItems(inboundId: number): Promise<StockIn[]> {
	return db.stockIns.where("inboundId").equals(inboundId).toArray();
}

/**
 * 校验入库明细：库位与 SKU 必选、数量为正整数、同一库位不重复，且库位可存放该商品
 *
 * 库位占用与停用状态在保存阶段即校验，避免待入库单存成确认时必然失败的数据。
 *
 * @param items 入库明细列表
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
async function validateInboundItems(items: StockIn[]): Promise<string> {
	if (items.length === 0) return "请至少添加一行入库明细！";

	const seen = new Set<number>();

	for (const [index, item] of items.entries()) {
		if (item.slotId === undefined || item.slotId === 0) return `第 ${index + 1} 行：请选择入库库位！`;
		if (item.skuId === 0) return `第 ${index + 1} 行：请选择入库商品规格！`;
		if (!Number.isInteger(item.quantity) || item.quantity <= 0) return `第 ${index + 1} 行：入库数量必须为正整数！`;
		if (seen.has(item.slotId)) return `第 ${index + 1} 行：同一库位不能重复入库！`;

		seen.add(item.slotId);

		const slot = await db.shelfSlots.get(item.slotId);

		if (slot === undefined || slot.status === false) return `第 ${index + 1} 行：库位不存在或已停用！`;
		if (slot.skuId !== undefined && slot.skuId !== item.skuId) {
			return `第 ${index + 1} 行：库位 ${slot.code} 已存放其他商品，请更换库位！`;
		}
	}

	return "";
}

/**
 * 新增其他入库单（含明细）
 *
 * @param data 入库单数据（主键为 0）
 * @param items 入库明细列表
 *
 * @returns 新增结果响应
 */
async function createInbound(data: Inbound, items: StockIn[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();

	try {
		const invalid = await validateInboundItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const code = await buildInboundCode();
		// 批次与效期在写入前统一补齐，保证每条明细都有可追溯的批次号
		const batchItems = await assignBatch(items, now);

		let id = 0;

		await db.transaction("rw", db.inbounds, db.stockIns, async () => {
			id = await db.inbounds.add({
				...omit(data, [TABLE_COLUMN.KEY.ID]),
				code,
				type: INBOUND_INFO.TYPE[1],
				state: INBOUND_INFO.STATE[0],
				supplierId: undefined,
				supplierName: undefined,
				orderId: undefined,
				orderCode: undefined,
				inboundAt: undefined,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				createdAt: now,
			});

			await db.stockIns.bulkAdd(
				batchItems.map((item, index) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					code: `${code}-${index + 1}`,
					inboundId: id,
					orderId: undefined,
					orderCode: undefined,
					supplierId: undefined,
					supplierName: undefined,
					receivedAt: now,
					operatorId: auth.employeeId,
					operatorName: auth.name,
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
 * 编辑其他入库单：仅「待入库」可编辑，覆盖式重建明细
 *
 * @param data 入库单数据
 * @param items 入库明细列表
 *
 * @returns 更新结果响应
 */
async function updateInbound(data: Inbound, items: StockIn[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.inbounds.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INBOUND_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待入库」的入库单可编辑！";

			return result;
		}

		const invalid = await validateInboundItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const payload = {
			remark: data.remark,
		};
		// 编辑覆盖式重建明细：已有批次的明细保持原批次，仅新增行生成新批次
		const batchItems = await assignBatch(items, now);

		await db.transaction("rw", db.inbounds, db.stockIns, async () => {
			// 事务内重读：多标签页同时编辑时，事务外的状态校验会同时通过，
			// 后提交者会覆盖先提交者的明细，并可能把已入库单据改回待入库
			const fresh = await db.inbounds.get(data.id);

			if (fresh === undefined || fresh.state !== INBOUND_INFO.STATE[0]) {
				conflict = "入库单已被其他操作更新，请刷新后重试！";

				throw new Error(conflict);
			}

			await db.inbounds.update(data.id, {
				...payload,
				updatedAt: now,
			});

			await db.stockIns.where("inboundId").equals(data.id).delete();
			await db.stockIns.bulkAdd(
				batchItems.map((item, index) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					code: `${fresh.code}-${index + 1}`,
					inboundId: data.id,
					receivedAt: now,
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
 * 删除入库单：仅「待入库」可删除，同时删除明细
 *
 * @param id 入库单主键
 *
 * @returns 删除结果响应
 */
async function deleteInbound(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.inbounds.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INBOUND_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待入库」的入库单可删除！";

			return result;
		}

		await db.transaction("rw", db.inbounds, db.stockIns, async () => {
			await db.stockIns.where("inboundId").equals(id).delete();
			await db.inbounds.delete(id);
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.DELETE);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "入库单已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 确认入库：在同一事务内写入库位数量、累加库存台账并置为已入库
 *
 * @param id 入库单主键
 *
 * @returns 确认结果响应
 */
async function confirmInbound(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.inbounds.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INBOUND_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待入库」的入库单可确认入库！";

			return result;
		}

		const items = await fetchInboundItems(id);
		const invalid = await validateInboundItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		// 先校验全部库位，避免事务中途失败造成部分入库
		for (const [index, item] of items.entries()) {
			const slot = await db.shelfSlots.get(item.slotId!);

			if (slot === undefined || slot.status === false) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `第 ${index + 1} 行：库位 ${item.slotCode ?? ""} 不存在或已停用！`;

				return result;
			}

			if (slot.skuId !== undefined && slot.skuId !== item.skuId) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `第 ${index + 1} 行：库位 ${slot.code} 已存放其他商品！`;

				return result;
			}
		}

		await db.transaction("rw", db.inbounds, db.stockIns, db.shelfSlots, db.inventories, async () => {
			// 事务内重读单据与明细：确认按钮可能被重复点击或多标签页同时触发，
			// 事务外读到的「待入库」快照已过期时按旧快照累加，会二次增加库位与库存台账
			const fresh = await db.inbounds.get(id);

			if (fresh === undefined || fresh.state !== INBOUND_INFO.STATE[0]) {
				conflict = "入库单已确认入库或已被删除，请刷新后重试！";

				throw new Error(conflict);
			}

			const freshItems = await fetchInboundItems(id);

			// 明细在「待入库」阶段可被其他标签页改写，空明细确认会生成无入库的空单据
			if (freshItems.length === 0) {
				conflict = "入库明细已变化，请刷新后重试！";

				throw new Error(conflict);
			}

			for (const item of freshItems) {
				const slot = await db.shelfSlots.get(item.slotId!);

				// 事务内库位可能已被停用或删除：跳过会让库存台账增加而库位未加，
				// 形成无法出库的"影子库存"，因此直接回滚整单
				if (slot === undefined) {
					conflict = `库位 ${item.slotCode ?? ""} 已被删除，请刷新后重试！`;

					throw new Error(conflict);
				}

				if (slot.status === false) {
					conflict = `库位 ${slot.code} 已停用，请刷新后重试！`;

					throw new Error(conflict);
				}

				// 一址一货：事务内发现库位已被其他规格占用必须回滚，
				// 否则下面按 0 覆盖会给对方清空库位数量，台账与实物的差额无法再被盘点覆盖
				if (slot.skuId !== undefined && slot.skuId !== item.skuId) {
					conflict = `库位 ${slot.code} 已被其他商品占用，请刷新后重试！`;

					throw new Error(conflict);
				}

				await db.shelfSlots.update(slot.id, {
					skuId: item.skuId,
					goodsId: item.goodsId,
					name: item.name,
					spec: item.spec,
					unit: item.unit,
					quantity: slot.quantity + item.quantity,
					updatedAt: now,
				});

				const inventory = await db.inventories.where("skuId").equals(item.skuId).first();

				if (inventory === undefined) {
					await db.inventories.add({
						goodsId: item.goodsId,
						skuId: item.skuId,
						name: item.name,
						spec: item.spec,
						unit: item.unit,
						quantity: item.quantity,
						frozenQuantity: 0,
						reservedQuantity: 0,
						safetyStock: 0,
						totalInbound: item.quantity,
						totalOutbound: 0,
						totalReturned: 0,
						status: true,
						createdAt: now,
						updatedAt: now,
					});
				} else {
					await db.inventories.update(inventory.id, {
						quantity: inventory.quantity + item.quantity,
						totalInbound: inventory.totalInbound + item.quantity,
						updatedAt: now,
					});
				}
			}

			await db.inbounds.update(id, {
				state: INBOUND_INFO.STATE[1],
				inboundAt: now,
				updatedAt: now,
			});
		});

		await writeLog(
			id,
			BIZ_TYPE,
			OPERATE_TYPE.CONFIRM,
			diffRecord(existing, { ...existing, state: INBOUND_INFO.STATE[1], inboundAt: now }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "入库已确认，库存与库位已更新！";
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_INBOUND,
	COLUMN_INBOUND_ITEM,
	COLUMN_RETURN_ORDER,
	INBOUND_TAG,
	INITIAL_INBOUND,
	INITIAL_INBOUND_ITEM,
	OPERATE_TYPE,
	assignBatch,
	buildInboundCode,
	confirmInbound,
	createInbound,
	deleteInbound,
	fetchInboundItems,
	updateInbound,
	validateInboundItems,
};
