import type { ShelfSlotLine, StockBatchLine, StockFlowLine } from "../types";

import { orderBy, uniq } from "es-toolkit/array";

/** 平台库存字段与标签 */
const COLUMN_INVENTORY = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		AVAILABLE: "available",
		FROZEN: "frozenQuantity",
		RESERVED: "reservedQuantity",
		UNPLACED: "unplaced",
		EXPIRY: "expiryDate",
		SAFETY_STOCK: "safetyStock",
		STATE: "state",
		TOTAL_INBOUND: "totalInbound",
		TOTAL_OUTBOUND: "totalOutbound",
		SLOTS: "slots",
		UPDATED_AT: "updatedAt",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "当前库存",
		AVAILABLE: "可用库存",
		FROZEN: "冻结数量",
		RESERVED: "预占数量",
		UNPLACED: "未上架",
		EXPIRY: "最近到期",
		SAFETY_STOCK: "安全库存",
		STATE: "库存状态",
		TOTAL_INBOUND: "累计入库",
		TOTAL_OUTBOUND: "累计出库",
		SLOTS: "所在库位",
		UPDATED_AT: "更新时间",
	},
} as const;

/** 库存管理操作日志业务类型 */
const BIZ_TYPE = "库存管理";

/** 库存管理操作日志类型 */
const OPERATE_TYPE = {
	SAFETY_STOCK: "设置安全库存",
	FREEZE: "冻结库存",
	UNFREEZE: "解冻库存",
} as const;

/**
 * 冻结库存：把可用库存划入冻结数量，出库与报损不再消耗该部分
 *
 * @param id 库存台账主键
 * @param quantity 冻结数量（正整数）
 * @param reason 冻结原因
 *
 * @returns 冻结结果响应
 */
async function freezeInventory(id: number, quantity: number, reason: string): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const text = reason.trim();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	let frozenAfter = 0;

	try {
		if (!Number.isInteger(quantity) || quantity <= 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "冻结数量必须为正整数！";

			return result;
		}

		if (text === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写冻结原因！";

			return result;
		}

		if (text.length > 100) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "冻结原因不能超过 100 字！";

			return result;
		}

		let before = 0;

		await db.transaction("rw", db.inventories, async () => {
			// 事务内重读台账：冻结与出库并发时，事务外的可用量快照可能已过期，
			// 按旧快照冻结会把可用量冻成负数
			const fresh = await db.inventories.get(id);

			if (fresh === undefined) {
				conflict = "库存台账不存在，请刷新后重试！";

				throw new Error(conflict);
			}

			const available = availableQuantity(fresh);

			if (quantity > available) {
				conflict = `当前可用库存仅 ${available}${fresh.unit}，无法冻结 ${quantity}${fresh.unit}！`;

				throw new Error(conflict);
			}

			before = fresh.frozenQuantity ?? 0;
			frozenAfter = before + quantity;

			await db.inventories.update(id, {
				frozenQuantity: frozenAfter,
				updatedAt: now,
			});
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.FREEZE, {
			before: { frozenQuantity: before },
			after: { frozenQuantity: frozenAfter, reason: text },
		});

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `已冻结 ${quantity}，可用库存同步减少！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 解冻库存：把冻结数量释放回可用库存
 *
 * @param id 库存台账主键
 * @param quantity 解冻数量（正整数）
 * @param reason 解冻原因
 *
 * @returns 解冻结果响应
 */
async function unfreezeInventory(id: number, quantity: number, reason: string): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const text = reason.trim();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	let frozenAfter = 0;

	try {
		if (!Number.isInteger(quantity) || quantity <= 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "解冻数量必须为正整数！";

			return result;
		}

		if (text === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写解冻原因！";

			return result;
		}

		let before = 0;

		await db.transaction("rw", db.inventories, async () => {
			const fresh = await db.inventories.get(id);

			if (fresh === undefined) {
				conflict = "库存台账不存在，请刷新后重试！";

				throw new Error(conflict);
			}

			before = fresh.frozenQuantity ?? 0;

			if (quantity > before) {
				conflict = `当前冻结数量仅 ${before}${fresh.unit}，无法解冻 ${quantity}${fresh.unit}！`;

				throw new Error(conflict);
			}

			frozenAfter = before - quantity;

			await db.inventories.update(id, {
				frozenQuantity: frozenAfter,
				updatedAt: now,
			});
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.UNFREEZE, {
			before: { frozenQuantity: before },
			after: { frozenQuantity: frozenAfter, reason: text },
		});

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `已解冻 ${quantity}，可用库存同步恢复！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 查询某个 SKU 的批次明细（仅「已入库」批次，按到期日升序）
 *
 * 批次只用于入库记录展示与效期管理，出库仍按库位扣减，不做 FEFO 指定批次。
 *
 * @param skuId SKU 主键
 *
 * @returns 批次明细行
 */
async function fetchSkuBatches(skuId: number): Promise<StockBatchLine[]> {
	const stockIns = await db.stockIns.where("skuId").equals(skuId).toArray();
	const inbounds = await db.inbounds.bulkGet(uniq(stockIns.map((item) => item.inboundId)));

	const inboundMap = new Map(inbounds.filter((item) => item !== undefined).map((item) => [item.id, item]));

	const lines = stockIns.flatMap((item): StockBatchLine[] => {
		const inbound = inboundMap.get(item.inboundId);

		// 待入库批次尚未计入库存，不参与效期统计
		if (inbound === undefined || inbound.state !== INBOUND_INFO.STATE[1]) return [];

		return [
			{
				batchNo: item.batchNo ?? "-",
				inboundCode: inbound.code,
				quantity: item.quantity,
				productionDate: item.productionDate,
				expiryDate: item.expiryDate,
				receivedAt: item.receivedAt,
			},
		];
	});

	return orderBy(lines, ["expiryDate"], ["asc"]);
}

/**
 * 判断库存是否低于安全库存（等于阈值时同样预警）
 *
 * @param row 库存台账行
 *
 * @returns 需要预警返回 true
 */
function isStockWarning(row: Inventory): boolean {
	return row.quantity <= row.safetyStock;
}

/**
 * 查询某个 SKU 的在架库位分布
 *
 * 仅统计 quantity > 0 的库位：出库扣减为 0 的库位仍保留 SKU 快照，
 * 但已不再实际存放商品，计入分布会与库存台账数量不一致。
 *
 * @param skuId SKU 主键
 *
 * @returns 按库位编码升序排列的库位分布行
 */
async function fetchShelfSlots(skuId: number): Promise<ShelfSlotLine[]> {
	const slots = await db.shelfSlots.where("skuId").equals(skuId).toArray();

	return orderBy(
		slots.filter((slot) => slot.quantity > 0).map((slot) => ({ slotCode: slot.code, quantity: slot.quantity })),
		["slotCode"],
		["asc"],
	);
}

/**
 * 查询某个 SKU 的出入库流水（入库明细 + 已出库的出库明细，按时间倒序）
 *
 * 单据号与业务类型都落在单头上，先按主键批量取单头再回填，避免逐行查询；
 * 入库仅保留「已入库」单据（`stockIns` 同时承载待入库明细，确认前未增加库存），
 * 出库仅保留「已出库」单据，待出库单尚未扣减库存，均不产生真实流水。
 *
 * @param skuId SKU 主键
 *
 * @returns 按发生时间倒序排列的流水行
 */
async function fetchStockFlow(skuId: number): Promise<StockFlowLine[]> {
	const [stockIns, outboundItems] = await Promise.all([
		db.stockIns.where("skuId").equals(skuId).toArray(),
		db.outboundItems.where("skuId").equals(skuId).toArray(),
	]);

	const inbounds = await db.inbounds.bulkGet(uniq(stockIns.map((item) => item.inboundId)));
	const outbounds = await db.outbounds.bulkGet(uniq(outboundItems.map((item) => item.outboundId)));

	const inboundMap = new Map(inbounds.filter((item) => item !== undefined).map((item) => [item.id, item]));
	const outboundMap = new Map(outbounds.filter((item) => item !== undefined).map((item) => [item.id, item]));

	const inboundLines = stockIns.flatMap((item): StockFlowLine[] => {
		const inbound = inboundMap.get(item.inboundId);

		// 单头缺失属数据异常，跳过该行，避免流水出现空单据号
		if (inbound === undefined) return [];
		// 待入库单的明细只是计划量，尚未计入库存台账，不能出现在流水里
		if (inbound.state !== INBOUND_INFO.STATE[1]) return [];

		return [{ time: item.receivedAt, direction: "入库", code: inbound.code, type: inbound.type, quantity: item.quantity }];
	});

	const outboundLines = outboundItems.flatMap((item): StockFlowLine[] => {
		const outbound = outboundMap.get(item.outboundId);

		// 仅「已出库」单据真实扣减过库存，待出库单只占位不产生流水
		if (outbound === undefined || outbound.state !== OUTBOUND_INFO.STATE[1]) return [];

		const time = outbound.outboundAt ?? outbound.createdAt;

		// 缺少时间的单据无法定位流水时点，同样跳过
		if (time === undefined) return [];

		return [{ time, direction: "出库", code: outbound.code, type: outbound.type, quantity: item.quantity }];
	});

	return orderBy([...inboundLines, ...outboundLines], ["time"], ["desc"]);
}

/**
 * 更新库存安全库存阈值
 *
 * @param id 库存台账主键
 * @param safetyStock 安全库存阈值（非负整数）
 *
 * @returns 更新结果响应
 */
async function updateSafetyStock(id: number, safetyStock: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.inventories.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (!Number.isInteger(safetyStock) || safetyStock < 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "安全库存必须为非负整数！";

			return result;
		}

		await db.inventories.update(id, {
			safetyStock,
			updatedAt: currentDate(),
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.SAFETY_STOCK, diffRecord(existing, { ...existing, safetyStock }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "安全库存已更新！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_INVENTORY,
	OPERATE_TYPE,
	fetchShelfSlots,
	fetchSkuBatches,
	fetchStockFlow,
	freezeInventory,
	isStockWarning,
	unfreezeInventory,
	updateSafetyStock,
};
