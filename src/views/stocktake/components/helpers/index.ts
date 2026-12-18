/** 盘点单字段与标签 */
const COLUMN_STOCKTAKE = {
	KEY: {
		CODE: "code",
		SHELF: "shelfCode",
		SHELF_LABEL: "shelfLabel",
		SHELF_NAME: "shelfName",
		STATE: "state",
		LINES: "lineCount",
		DIFF_COUNT: "diffCount",
		DIFF_QUANTITY: "diffQuantity",
		OPERATOR: "operatorName",
		AUDITOR: "auditorName",
		AUDITED_AT: "auditedAt",
		CREATED_AT: "createdAt",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "盘点单号",
		SHELF: "货架编码",
		SHELF_LABEL: "盘点货架",
		SHELF_NAME: "货架名称",
		STATE: "状态",
		LINES: "盘点库位数",
		DIFF_COUNT: "差异库位数",
		DIFF_QUANTITY: "差异数量",
		OPERATOR: "制单人",
		AUDITOR: "审核人",
		AUDITED_AT: "审核时间",
		CREATED_AT: "创建时间",
		REMARK: "备注",
	},
} as const;

/** 盘点明细字段与标签 */
const COLUMN_STOCKTAKE_ITEM = {
	KEY: {
		SLOT: "slotCode",
		POSITION: "position",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		BOOK: "bookQuantity",
		ACTUAL: "actualQuantity",
		DIFF: "diff",
		REASON: "reason",
	},
	LABEL: {
		SLOT: "库位",
		POSITION: "层 / 列",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		BOOK: "账面数量",
		ACTUAL: "实盘数量",
		DIFF: "差异",
		REASON: "差异原因",
	},
} as const;

/** 盘点单状态标签配色 */
const STOCKTAKE_TAG = {
	待盘点: "warning",
	待审核: "primary",
	已审核: "success",
} as const;

/** 操作日志业务类型 */
const BIZ_TYPE = "盘点管理";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增盘点单",
	SAVE: "录入盘点",
	SUBMIT: "提交审核",
	AUDIT: "审核通过",
	REJECT: "退回重盘",
} as const;

/** 新增盘点单的初始值 */
const INITIAL_STOCKTAKE: Stocktake = {
	id: 0,
	code: "",
	shelfId: 0,
	shelfCode: "",
	shelfName: "",
	state: STOCKTAKE_INFO.STATE[0],
	lineCount: 0,
	diffCount: 0,
	diffQuantity: 0,
	operatorId: 0,
	operatorName: "",
	remark: "",
	status: true,
};

/**
 * 生成未占用的盘点单号
 *
 * @returns 盘点单号，格式 PD{unix}{序号}
 */
async function buildStocktakeCode(): Promise<string> {
	const base = `PD${dayjs().unix()}`;
	let sequence = 1;
	let code = `${base}${sequence}`;

	while ((await db.stocktakes.where("code").equals(code).count()) > 0) {
		code = `${base}${++sequence}`;
	}

	return code;
}

/**
 * 查询盘点单明细
 *
 * @param stocktakeId 盘点单主键
 *
 * @returns 盘点明细列表
 */
async function fetchStocktakeItems(stocktakeId: number): Promise<StocktakeItem[]> {
	return db.stocktakeItems.where("stocktakeId").equals(stocktakeId).toArray();
}

/**
 * 重算明细差异：实盘 - 账面
 *
 * @param items 盘点明细列表
 *
 * @returns 无内容
 */
function recalcItems(items: StocktakeItem[]): void {
	items.forEach((item) => {
		item.diff = item.actualQuantity - item.bookQuantity;
	});
}

/**
 * 汇总盘点单：库位数、差异库位数、差异数量
 *
 * @param items 盘点明细列表
 *
 * @returns 盘点单汇总字段
 */
function summarize(items: StocktakeItem[]): Pick<Stocktake, "lineCount" | "diffCount" | "diffQuantity"> {
	const diffs = items.filter((item) => item.diff !== 0);

	return {
		lineCount: items.length,
		diffCount: diffs.length,
		diffQuantity: diffs.reduce((sum, item) => sum + item.diff, 0),
	};
}

/**
 * 校验盘点明细：实盘为非负整数、差异行必须填写原因
 *
 * @param items 盘点明细列表
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
function validateStocktakeItems(items: StocktakeItem[]): string {
	for (const [index, item] of items.entries()) {
		if (!Number.isInteger(item.actualQuantity) || item.actualQuantity < 0) {
			return `第 ${index + 1} 行：实盘数量必须为非负整数！`;
		}

		if (item.diff !== 0 && item.reason.trim() === "") {
			return `第 ${index + 1} 行：存在盘点差异，请填写差异原因！`;
		}
	}

	return "";
}

/**
 * 校验盘点明细归属：行主键必须与库内该盘点单的明细完全一致
 *
 * 避免页面停留期间新建了其他盘点单，导致按旧行主键写入他人明细。
 *
 * @param items 提交的盘点明细
 * @param stored 数据库中该盘点单的明细
 *
 * @returns 一致返回 true
 */
function isSameItemSet(items: StocktakeItem[], stored: StocktakeItem[]): boolean {
	if (items.length === 0 || items.length !== stored.length) return false;

	const storedIds = new Set(stored.map((item) => item.id));

	return items.every((item) => storedIds.has(item.id));
}

/**
 * 新建盘点单：按货架已占用库位生成账面快照
 *
 * @param shelfId 货架主键
 * @param remark 备注
 *
 * @returns 新建结果响应
 */
async function createStocktake(shelfId: number, remark: string): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();

	try {
		const shelf = await db.shelves.get(shelfId);

		if (shelf === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = "货架不存在！";

			return result;
		}

		if (shelf.status === false) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "停用货架不能盘点！";

			return result;
		}

		const unfinished = await db.stocktakes
			.where("shelfId")
			.equals(shelfId)
			.filter((item) => item.state !== STOCKTAKE_INFO.STATE[2])
			.first();

		if (unfinished !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `该货架存在未完成盘点单 ${unfinished.code}，请先审核完成！`;

			return result;
		}

		const slots = await db.shelfSlots.where("shelfId").equals(shelfId).toArray();
		const occupied = slots.filter((slot) => slot.skuId !== undefined && slot.quantity > 0);

		if (occupied.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该货架暂无在库商品，无需盘点！";

			return result;
		}

		const code = await buildStocktakeCode();

		let id = 0;

		await db.transaction("rw", db.stocktakes, db.stocktakeItems, async () => {
			id = await db.stocktakes.add({
				code,
				shelfId: shelf.id,
				shelfCode: shelf.code,
				shelfName: shelf.name,
				state: STOCKTAKE_INFO.STATE[0],
				lineCount: occupied.length,
				diffCount: 0,
				diffQuantity: 0,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: remark.trim(),
				status: true,
				createdAt: now,
			});

			await db.stocktakeItems.bulkAdd(
				occupied.map((slot) => ({
					stocktakeId: id,
					shelfId: shelf.id,
					shelfCode: shelf.code,
					slotId: slot.id,
					slotCode: slot.code,
					slotLayer: slot.layer,
					slotColumn: slot.column,
					goodsId: slot.goodsId,
					skuId: slot.skuId,
					name: slot.name,
					spec: slot.spec,
					unit: slot.unit,
					bookQuantity: slot.quantity,
					actualQuantity: slot.quantity,
					diff: 0,
					reason: "",
					status: true,
					createdAt: now,
				})),
			);
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CREATE);

		result.code = HTTP_CODE.CREATED;
		result.message = "盘点单已生成，请录入实盘数量！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 保存实盘录入：仅「待盘点」可保存，保存后状态保持不变
 *
 * @param id 盘点单主键
 * @param items 盘点明细列表
 *
 * @returns 保存结果响应
 */
async function saveStocktake(id: number, items: StocktakeItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.stocktakes.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== STOCKTAKE_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待盘点」的盘点单可录入！";

			return result;
		}

		recalcItems(items);

		const invalid = validateStocktakeItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const stored = await fetchStocktakeItems(id);

		if (!isSameItemSet(items, stored)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "盘点明细已变化，请刷新页面后重新录入！";

			return result;
		}

		const summary = summarize(items);

		await db.transaction("rw", db.stocktakes, db.stocktakeItems, async () => {
			for (const item of items) {
				await db.stocktakeItems.update(item.id, {
					actualQuantity: item.actualQuantity,
					diff: item.diff,
					reason: item.reason.trim(),
					updatedAt: now,
				});
			}

			await db.stocktakes.update(id, {
				...summary,
				updatedAt: now,
			});
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.SAVE, diffRecord(existing, { ...existing, ...summary }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "盘点录入已保存！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 提交审核：校验差异原因齐全后置为「待审核」
 *
 * @param id 盘点单主键
 * @param items 盘点明细列表
 *
 * @returns 提交结果响应
 */
async function submitStocktake(id: number, items: StocktakeItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.stocktakes.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== STOCKTAKE_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待盘点」的盘点单可提交审核！";

			return result;
		}

		recalcItems(items);

		const invalid = validateStocktakeItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const stored = await fetchStocktakeItems(id);

		if (!isSameItemSet(items, stored)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "盘点明细已变化，请刷新页面后重新提交！";

			return result;
		}

		const summary = summarize(items);

		await db.transaction("rw", db.stocktakes, db.stocktakeItems, async () => {
			for (const item of items) {
				await db.stocktakeItems.update(item.id, {
					actualQuantity: item.actualQuantity,
					diff: item.diff,
					reason: item.reason.trim(),
					updatedAt: now,
				});
			}

			await db.stocktakes.update(id, {
				...summary,
				state: STOCKTAKE_INFO.STATE[1],
				updatedAt: now,
			});
		});

		await writeLog(
			id,
			BIZ_TYPE,
			OPERATE_TYPE.SUBMIT,
			diffRecord(existing, { ...existing, ...summary, state: STOCKTAKE_INFO.STATE[1] }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "盘点单已提交审核！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 审核通过：按实盘数量回写库位与库存，差异必须已填写原因
 *
 * @param id 盘点单主键
 *
 * @returns 审核结果响应
 */
async function auditStocktake(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.stocktakes.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== STOCKTAKE_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待审核」的盘点单可审核！";

			return result;
		}

		const items = await fetchStocktakeItems(id);
		const invalid = validateStocktakeItems(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		// 盘点单生成后库位可能被入库、出库或上架改变，审核前必须确认账面快照仍然成立
		const slotList = await db.shelfSlots.bulkGet([...new Set(items.map((item) => item.slotId))]);
		const slotMap = new Map(slotList.filter((slot) => slot !== undefined).map((slot) => [slot.id, slot]));

		for (const [index, item] of items.entries()) {
			const slot = slotMap.get(item.slotId);

			if (slot === undefined || slot.status === false) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `第 ${index + 1} 行：库位 ${item.slotCode} 已不存在或停用，请退回重盘！`;

				return result;
			}

			if (slot.skuId !== item.skuId || slot.quantity !== item.bookQuantity) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `第 ${index + 1} 行：库位 ${slot.code} 在盘点期间库存已变动（账面 ${item.bookQuantity} → 当前 ${slot.quantity}），请退回重盘后重新录入！`;

				return result;
			}
		}

		// 按 SKU 汇总差异，校验调整后库存不为负
		const diffBySku = new Map<number, number>();

		for (const item of items) {
			if (item.skuId === undefined || item.diff === 0) continue;

			diffBySku.set(item.skuId, (diffBySku.get(item.skuId) ?? 0) + item.diff);
		}

		for (const [skuId, diff] of diffBySku) {
			const inventory = await db.inventories.where("skuId").equals(skuId).first();

			if (inventory === undefined && diff < 0) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "库存台账缺少盘点差异商品，无法调整！";

				return result;
			}

			if (inventory !== undefined && inventory.quantity + diff < 0) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `商品 ${inventory.name} ${inventory.spec} 调整后库存将为负数，请核对实盘数量！`;

				return result;
			}
		}

		await db.transaction("rw", [db.stocktakes, db.stocktakeItems, db.shelfSlots, db.inventories, db.outbounds, db.outboundItems, db.inbounds, db.stockIns, db.goods], async () => {
			// 事务内重读单据状态：审核按钮可能被重复点击，事务外读到的「待审核」快照
			// 已过期时按旧差异再调整一次库存，盘盈盘亏会被重复计入
			const fresh = await db.stocktakes.get(id);

			if (fresh === undefined || fresh.state !== STOCKTAKE_INFO.STATE[1]) {
				conflict = "盘点单已审核或已退回，请刷新后重试！";

				throw new Error(conflict);
			}

			for (const item of items) {
				if (item.actualQuantity > 0) {
					await db.shelfSlots.update(item.slotId, {
						quantity: item.actualQuantity,
						updatedAt: now,
					});
				} else {
					await db.shelfSlots.update(item.slotId, {
						quantity: 0,
						skuId: undefined,
						goodsId: undefined,
						name: undefined,
						spec: undefined,
						unit: undefined,
						updatedAt: now,
					});
				}
			}

			for (const [skuId, diff] of diffBySku) {
				if (diff === 0) continue;

				const inventory = await db.inventories.where("skuId").equals(skuId).first();
				const sample = items.find((item) => item.skuId === skuId);

				if (inventory === undefined) {
					await db.inventories.add({
						goodsId: sample?.goodsId ?? 0,
						skuId,
						name: sample?.name ?? "",
						spec: sample?.spec ?? "",
						unit: sample?.unit ?? "",
						quantity: diff,
						frozenQuantity: 0,
						reservedQuantity: 0,
						safetyStock: 0,
						// 盘盈视为入库来源，保持「累计入库 - 累计出库 = 当前库存」口径
						totalInbound: diff,
						totalOutbound: 0,
						totalReturned: 0,
						status: true,
						createdAt: now,
						updatedAt: now,
					});

					continue;
				}

				// 盘盈计入累计入库、盘亏计入累计出库，保证库存台账累计口径与当前库存自洽
				await db.inventories.update(inventory.id, {
					quantity: inventory.quantity + diff,
					totalInbound: inventory.totalInbound + Math.max(0, diff),
					totalOutbound: inventory.totalOutbound + Math.max(0, -diff),
					updatedAt: now,
				});
			}

			// 盘亏属于库存减少，必须生成报损出库单作为凭证，保证「累计出库 = 出库单合计」可对账
			const lossLines = items.filter(
				(item): item is StocktakeItem & { skuId: number; unit: UnitName } =>
					item.diff < 0 && item.skuId !== undefined && item.unit !== undefined,
			);

			if (lossLines.length > 0) {
				const unix = dayjs(now).unix();
				let seq = (await db.outbounds.count()) + 1;
				let outboundCode = `CK${unix}${seq}`;

				while ((await db.outbounds.where("code").equals(outboundCode).count()) > 0) {
					outboundCode = `CK${unix}${++seq}`;
				}

				const outboundId = await db.outbounds.add({
					code: outboundCode,
					type: OUTBOUND_INFO.TYPE[2],
					state: OUTBOUND_INFO.STATE[1],
					target: `盘点盘亏 · ${existing.code}`,
					totalAmount: 0,
					outboundAt: now,
					// 记录来源盘点单：仅有备注文本时无法按单据反查盘亏明细
					stocktakeId: existing.id,
					stocktakeCode: existing.code,
					operatorId: auth.employeeId,
					operatorName: auth.name,
					remark: `盘点单 ${existing.code} 审核自动生成`,
					status: true,
					createdAt: now,
				});

				await db.outboundItems.bulkAdd(
					lossLines.map((item) => ({
						outboundId,
						goodsId: item.goodsId ?? 0,
						skuId: item.skuId,
						name: item.name ?? "",
						spec: item.spec ?? "",
						unit: item.unit,
						quantity: Math.abs(item.diff),
						// 盘亏出库属于报损出库，不形成销售应收
						price: 0,
						amount: 0,
						slotId: item.slotId,
						slotCode: item.slotCode,
						status: true,
						createdAt: now,
					})),
				);
			}

			// 盘盈属于库存增加，同样必须生成入库单作为凭证，保证「累计入库 = 入库单合计」可对账；
			// 库位与库存已在上面按实盘回写，因此单据直接落为「已入库」，无需再走确认入库
			const gainLines = items.filter(
				(item): item is StocktakeItem & { skuId: number; unit: UnitName } =>
					item.diff > 0 && item.skuId !== undefined && item.unit !== undefined,
			);

			if (gainLines.length > 0) {
				const unix = dayjs(now).unix();
				let seq = (await db.inbounds.count()) + 1;
				let inboundCode = `RK${unix}${seq}`;

				while ((await db.inbounds.where("code").equals(inboundCode).count()) > 0) {
					inboundCode = `RK${unix}${++seq}`;
				}

				const inboundId = await db.inbounds.add({
					code: inboundCode,
					type: INBOUND_INFO.TYPE[1],
					state: INBOUND_INFO.STATE[1],
					inboundAt: now,
					// 记录来源盘点单：盘盈入库可据此反查盘点差异，不再只靠备注文本
					stocktakeId: existing.id,
					stocktakeCode: existing.code,
					operatorId: auth.employeeId,
					operatorName: auth.name,
					remark: `盘点单 ${existing.code} 审核自动生成`,
					status: true,
					createdAt: now,
				});

				// 盘盈入库同样生成批次与效期，保证入库明细可追溯
				let gainSeq = await currentBatchSeq(now);
				const gainStockIns: Omit<StockIn, "id">[] = [];

				for (const item of gainLines) {
					gainSeq += 1;

					const goods = await db.goods.get(item.goodsId ?? 0);
					const { productionDate, expiryDate } = buildBatchDates(now, goods?.category);

					gainStockIns.push({
						code: `${inboundCode}-${gainStockIns.length + 1}`,
						inboundId,
						goodsId: item.goodsId ?? 0,
						skuId: item.skuId,
						name: item.name ?? "",
						spec: item.spec ?? "",
						unit: item.unit,
						quantity: item.diff,
						slotId: item.slotId,
						slotCode: item.slotCode,
						receivedAt: now,
						batchNo: formatBatchNo(now, gainSeq),
						productionDate,
						expiryDate,
						operatorId: auth.employeeId,
						operatorName: auth.name,
						status: true,
						createdAt: now,
					});
				}

				await db.stockIns.bulkAdd(gainStockIns);
			}

			await db.stocktakes.update(id, {
				state: STOCKTAKE_INFO.STATE[2],
				auditedAt: now,
				auditorId: auth.employeeId,
				auditorName: auth.name,
				updatedAt: now,
			});
		});

		await writeLog(
			id,
			BIZ_TYPE,
			OPERATE_TYPE.AUDIT,
			diffRecord(existing, {
				...existing,
				state: STOCKTAKE_INFO.STATE[2],
				auditedAt: now,
				auditorName: auth.name,
			}),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "盘点已审核，库位与库存已按实盘调整！";
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 退回重盘：仅「待审核」可退回，状态回到「待盘点」并刷新账面快照
 *
 * 退回时必须按货架当前库位重建明细快照：审核要求「库位数量 = 账面数量」，
 * 若账面数量仍停留在旧值，重盘后无论怎么录入都过不了审核，盘点单与该货架会一起卡死。
 * 货架已无在库商品时没有可盘内容，直接结案以释放货架。
 *
 * @param id 盘点单主键
 *
 * @returns 退回结果响应
 */
async function rejectStocktake(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	// 货架已空时自动结案，供事务外提示使用
	let closed = false;

	try {
		const existing = await db.stocktakes.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== STOCKTAKE_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待审核」的盘点单可退回重盘！";

			return result;
		}

		await db.transaction("rw", [db.stocktakes, db.stocktakeItems, db.shelfSlots], async () => {
			// 事务内重读：并发重复退回会让账面快照与明细被后提交者覆盖
			const fresh = await db.stocktakes.get(id);

			if (fresh === undefined || fresh.state !== STOCKTAKE_INFO.STATE[1]) {
				conflict = "盘点单已被其他操作更新，请刷新后重试！";

				throw new Error(conflict);
			}

			const slots = await db.shelfSlots.where("shelfId").equals(fresh.shelfId).toArray();
			const occupied = slots.filter((slot) => slot.skuId !== undefined && slot.quantity > 0);

			await db.stocktakeItems.where("stocktakeId").equals(id).delete();

			if (occupied.length === 0) {
				closed = true;

				await db.stocktakes.update(id, {
					state: STOCKTAKE_INFO.STATE[2],
					lineCount: 0,
					diffCount: 0,
					diffQuantity: 0,
					auditedAt: now,
					auditorId: auth.employeeId,
					auditorName: auth.name,
					updatedAt: now,
				});

				return;
			}

			// 按当前库位重建明细：账面与实盘都重置为库位现存量，差异清零待重新录入
			await db.stocktakeItems.bulkAdd(
				occupied.map((slot) => ({
					stocktakeId: id,
					shelfId: fresh.shelfId,
					shelfCode: fresh.shelfCode,
					slotId: slot.id,
					slotCode: slot.code,
					slotLayer: slot.layer,
					slotColumn: slot.column,
					goodsId: slot.goodsId,
					skuId: slot.skuId,
					name: slot.name,
					spec: slot.spec,
					unit: slot.unit,
					bookQuantity: slot.quantity,
					actualQuantity: slot.quantity,
					diff: 0,
					reason: "",
					status: true,
					createdAt: now,
				})),
			);

			await db.stocktakes.update(id, {
				state: STOCKTAKE_INFO.STATE[0],
				lineCount: occupied.length,
				diffCount: 0,
				diffQuantity: 0,
				updatedAt: now,
			});
		});

		await writeLog(
			id,
			BIZ_TYPE,
			OPERATE_TYPE.REJECT,
			diffRecord(existing, {
				...existing,
				state: closed ? STOCKTAKE_INFO.STATE[2] : STOCKTAKE_INFO.STATE[0],
			}),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = closed ? "货架已无在库商品，盘点单已自动结案！" : "已退回重盘，账面数量已按当前库位刷新！";
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_STOCKTAKE,
	COLUMN_STOCKTAKE_ITEM,
	INITIAL_STOCKTAKE,
	OPERATE_TYPE,
	STOCKTAKE_TAG,
	auditStocktake,
	buildStocktakeCode,
	createStocktake,
	fetchStocktakeItems,
	recalcItems,
	rejectStocktake,
	saveStocktake,
	summarize,
	submitStocktake,
	validateStocktakeItems,
};
