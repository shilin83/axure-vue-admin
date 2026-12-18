import { omit } from "es-toolkit/object";

/** 货架字段与标签 */
const COLUMN_SHELF = {
	KEY: {
		CODE: "code",
		NAME: "name",
		CATEGORY: "category",
		LAYERS: "layers",
		COLUMNS: "columns",
		OCCUPIED: "occupied",
		TOTAL: "total",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "货架编码",
		NAME: "货架名称",
		CATEGORY: "绑定分类",
		LAYERS: "层数",
		COLUMNS: "列数",
		OCCUPIED: "已占用库位",
		TOTAL: "库位总数",
		REMARK: "备注",
	},
} as const;

/** 货架操作日志业务类型 */
const BIZ_TYPE = "货架管理";

/** 货架操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增货架",
	UPDATE: "编辑货架",
	PUT_ON: "库位上架",
	ADJUST: "调整数量",
	UNSHELVE: "库位下架",
	TRANSFER: "库位调拨",
	CLEAR: "库位报损移出",
} as const;

/** 货架编码规则：1~2 位大写字母 */
const SHELF_CODE_PATTERN = /^[A-Z]{1,2}$/;

/** 层数与列数的取值范围 */
const SHELF_SIZE = {
	MIN: 1,
	MAX: 10,
} as const;

/** 库位摆放数据（上架 / 调整数量） */
interface ShelfSlotPayload {
	/** SKU 主键 */
	skuId: number;
	/** 平台商品主键 */
	goodsId: number;
	/** 商品名称快照 */
	name: string;
	/** 规格快照 */
	spec: string;
	/** 单位快照 */
	unit: UnitName;
	/** 摆放数量 */
	quantity: number;
}

/** 新增货架的初始值 */
const INITIAL_SHELF: Shelf = {
	id: 0,
	code: "",
	name: "",
	category: "",
	layers: SHELF_LAYERS,
	columns: SHELF_COLUMNS,
	remark: "",
	status: true,
};

/**
 * 生成库位种子数据
 *
 * @param shelfId 货架主键
 * @param code 货架编码
 * @param layer 层号
 * @param column 列号
 * @param createdAt 创建时间
 *
 * @returns 库位数据（不含主键）
 */
function buildSlot(
	shelfId: number,
	code: string,
	layer: number,
	column: number,
	createdAt: Date,
): Omit<ShelfSlot, "id"> {
	return {
		shelfId,
		shelfCode: code,
		code: `${code}-${layer}-${column}`,
		layer,
		column,
		quantity: 0,
		status: true,
		createdAt,
	};
}

/**
 * 按层 × 列生成货架的全部库位
 *
 * @param shelfId 货架主键
 * @param code 货架编码
 * @param layers 层数
 * @param columns 列数
 * @param createdAt 创建时间
 *
 * @returns 库位列表（不含主键）
 */
function buildSlots(
	shelfId: number,
	code: string,
	layers: number,
	columns: number,
	createdAt: Date,
): Omit<ShelfSlot, "id">[] {
	return Array.from({ length: layers * columns }, (_, position) => {
		const layer = Math.floor(position / columns) + 1;
		const column = (position % columns) + 1;

		return buildSlot(shelfId, code, layer, column, createdAt);
	});
}

/**
 * 统计某个 SKU 已在全部库位摆放的数量
 *
 * @param skuId SKU 主键
 * @param excludeSlotId 需要排除的库位主键（调整当前库位时排除自身）
 *
 * @returns 已上架数量
 */
async function placedQuantity(skuId: number, excludeSlotId: number = 0): Promise<number> {
	const slots = await db.shelfSlots.where("skuId").equals(skuId).toArray();

	return slots.filter((item) => item.id !== excludeSlotId).reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * 新增货架：校验编码唯一后在同一事务内写入货架与库位
 *
 * @param data 货架数据（主键为 0）
 *
 * @returns 新增结果响应
 */
async function createShelf(data: Shelf): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const code = data.code.trim().toUpperCase();
	const layers = Math.trunc(data.layers);
	const columns = Math.trunc(data.columns);

	try {
		if (!SHELF_CODE_PATTERN.test(code)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "货架编码必须为 1~2 位大写字母！";

			return result;
		}

		if ((await db.shelves.where("code").equals(code).count()) > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `货架编码 ${code} 已存在！`;

			return result;
		}

		if (
			!Number.isInteger(layers) ||
			!Number.isInteger(columns) ||
			layers < SHELF_SIZE.MIN ||
			layers > SHELF_SIZE.MAX ||
			columns < SHELF_SIZE.MIN ||
			columns > SHELF_SIZE.MAX
		) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `层数与列数必须在 ${SHELF_SIZE.MIN}~${SHELF_SIZE.MAX} 之间！`;

			return result;
		}

		let id = 0;

		await db.transaction("rw", db.shelves, db.shelfSlots, async () => {
			id = await db.shelves.add({
				...omit(data, [TABLE_COLUMN.KEY.ID]),
				code,
				name: data.name.trim(),
				layers,
				columns,
				createdAt: now,
			});

			await db.shelfSlots.bulkAdd(buildSlots(id, code, layers, columns, now));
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
 * 编辑货架：编码不可修改，层数与列数不得小于已生成库位的最大层号/列号，扩容时补充新库位
 *
 * @param data 货架数据
 *
 * @returns 更新结果响应
 */
async function updateShelf(data: Shelf): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const layers = Math.trunc(data.layers);
	const columns = Math.trunc(data.columns);

	try {
		const existing = await db.shelves.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (
			!Number.isInteger(layers) ||
			!Number.isInteger(columns) ||
			layers < SHELF_SIZE.MIN ||
			layers > SHELF_SIZE.MAX ||
			columns < SHELF_SIZE.MIN ||
			columns > SHELF_SIZE.MAX
		) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `层数与列数必须在 ${SHELF_SIZE.MIN}~${SHELF_SIZE.MAX} 之间！`;

			return result;
		}

		const slots = await db.shelfSlots.where("shelfId").equals(data.id).toArray();
		const maxLayer = Math.max(0, ...slots.map((item) => item.layer));
		const maxColumn = Math.max(0, ...slots.map((item) => item.column));

		// 库位只增不减，缩到已有库位范围内会丢失摆放数据，因此直接拦截
		if (layers < maxLayer || columns < maxColumn) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `层数不得小于 ${maxLayer}，列数不得小于 ${maxColumn}！`;

			return result;
		}

		const occupied = slots.filter((item) => item.skuId !== undefined);

		if (occupied.length > 0 && data.category !== existing.category) {
			const goods = await db.goods.bulkGet([...new Set(occupied.map((item) => item.goodsId!))]);
			const mismatch = goods.some((item) => item !== undefined && item.category !== data.category);

			if (mismatch) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "该货架存在原绑定分类的商品，请先移出后再修改绑定分类！";

				return result;
			}
		}

		const payload = {
			name: data.name.trim(),
			category: data.category,
			layers,
			columns,
			remark: data.remark,
		};

		await db.transaction("rw", db.shelves, db.shelfSlots, async () => {
			await db.shelves.update(data.id, {
				...payload,
				updatedAt: now,
			});

			// 仅补充扩容后新增的库位，已有库位保持不变
			const exists = new Set(slots.map((item) => `${item.layer}-${item.column}`));
			const added: Omit<ShelfSlot, "id">[] = [];

			for (let layer = 1; layer <= layers; layer++) {
				for (let column = 1; column <= columns; column++) {
					if (exists.has(`${layer}-${column}`)) continue;

					added.push(buildSlot(data.id, existing.code, layer, column, now));
				}
			}

			if (added.length > 0) await db.shelfSlots.bulkAdd(added);
		});

		await writeLog(
			data.id,
			BIZ_TYPE,
			OPERATE_TYPE.UPDATE,
			diffRecord(existing, { ...existing, ...payload }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 库位上架 / 调整数量：校验品类匹配、数量为正整数且不超过该 SKU 的库存总量
 *
 * @param shelf 所属货架
 * @param slot 待写入的库位
 * @param payload 摆放数据
 *
 * @returns 保存结果响应
 */
async function saveSlot(shelf: Shelf, slot: ShelfSlot, payload: ShelfSlotPayload): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	// 事务内重读后的库位快照与占用状态，供日志与提示使用
	let before: Optional<ShelfSlot>;
	let occupied = false;

	try {
		// 参数级校验无需进事务：摆放数量必须是正整数
		if (!Number.isInteger(payload.quantity) || payload.quantity <= 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "摆放数量必须为正整数！";

			return result;
		}

		await db.transaction("rw", [db.shelfSlots, db.inventories, db.goods, db.shelves], async () => {
			// 事务内重读库位、货架与库存：上架与出库/移出并发时，事务外的占用与数量快照会过期，
			// 按旧快照校验会把库位数量写到超过台账的范围，账实从此不一致
			const fresh = await db.shelfSlots.get(slot.id);
			const freshShelf = await db.shelves.get(shelf.id);

			before = fresh;

			if (fresh === undefined || freshShelf === undefined) {
				conflict = "库位或货架已被删除，请刷新后重试！";

				throw new Error(conflict);
			}

			if (fresh.status === false) {
				conflict = `库位 ${fresh.code} 已停用，请刷新后重试！`;

				throw new Error(conflict);
			}

			occupied = fresh.skuId !== undefined;

			// 已占用库位不允许改放其他规格：库位数量是库存台账的实物载体，
			// 直接换料会让原规格的库位记录凭空消失、与台账脱节
			if (occupied && fresh.skuId !== payload.skuId) {
				conflict = "该库位已存放其他规格的商品，请先移出后再上架！";

				throw new Error(conflict);
			}

			// 已占用库位只允许上调数量：直接下调会让台账数量大于库位实物总量，形成无法出库的"影子库存"；
			// 需要减少库存请走「移出」或出库单，由台账与库位同事务扣减
			if (occupied && payload.quantity < fresh.quantity) {
				conflict = "库位数量只能上调，如需减少请先移出该库位后重新上架！";

				throw new Error(conflict);
			}

			const goods = await db.goods.get(payload.goodsId);

			if (goods === undefined) {
				conflict = "平台商品不存在！";

				throw new Error(conflict);
			}

			if (goods.category !== freshShelf.category) {
				conflict = `该货架仅可摆放「${freshShelf.category}」品类的商品！`;

				throw new Error(conflict);
			}

			const inventory = await db.inventories.where("skuId").equals(payload.skuId).first();

			if (inventory === undefined || inventory.quantity <= 0) {
				conflict = "该规格暂无库存，无法上架！";

				throw new Error(conflict);
			}

			const placed = await placedQuantity(payload.skuId, fresh.id);

			if (placed + payload.quantity > inventory.quantity) {
				conflict = `该规格库存 ${inventory.quantity}${inventory.unit}，其他库位已摆放 ${placed}${inventory.unit}，最多还可上架 ${inventory.quantity - placed}${inventory.unit}！`;

				throw new Error(conflict);
			}

			await db.shelfSlots.update(fresh.id, {
				...payload,
				updatedAt: now,
			});
		});

		await writeLog(
			shelf.id,
			BIZ_TYPE,
			occupied ? OPERATE_TYPE.ADJUST : OPERATE_TYPE.PUT_ON,
			before === undefined ? undefined : diffRecord(before, { ...before, ...payload }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = occupied ? "库位数量已更新！" : "商品已上架！";
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 库位报损移出：清空库位上的 SKU 与数量，并同步扣减平台库存台账、生成报损出库单
 *
 * 库位数量是平台库存的实物载体，只清库位会留下无库位的"影子库存"，
 * 该部分库存既无法出库也无法被盘点覆盖，因此报损移出必须与台账同事务扣减。
 *
 * @param shelf 所属货架
 * @param slot 待清空的库位
 *
 * @returns 移出结果响应
 */
async function clearSlot(shelf: Shelf, slot: ShelfSlot): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	const unix = dayjs(now).unix();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	// 事务内重读后的库位快照与移出数量，供日志与提示使用
	let before: Optional<ShelfSlot>;
	let removedQuantity = 0;
	let removedUnit = "";

	try {
		await db.transaction("rw", [db.shelfSlots, db.inventories, db.outbounds, db.outboundItems], async () => {
			// 事务内重读库位与台账：移出与出库/上架并发时事务外的数量快照会过期，
			// 按旧快照做绝对写会把并发出库已扣减的数量覆盖回去（丢更新）
			const fresh = await db.shelfSlots.get(slot.id);

			before = fresh;

			if (fresh === undefined || fresh.skuId === undefined) {
				conflict = "该库位当前为空，请刷新后重试！";

				throw new Error(conflict);
			}

			const inventory = await db.inventories.where("skuId").equals(fresh.skuId).first();

			// 台账数量小于库位数量说明两者已不一致，直接扣减会把负库存扩散到台账
			if (inventory === undefined || inventory.quantity < fresh.quantity) {
				conflict = "该商品库存台账少于库位数量，请先盘点核对后再移出！";

				throw new Error(conflict);
			}

			// 冻结库存已被占用，报损移出只能消耗可用部分，否则冻结数量会超过实际库存
			if (availableQuantity(inventory) < fresh.quantity) {
				conflict = `该商品可用库存仅 ${availableQuantity(inventory)}${inventory.unit}（冻结 ${inventory.frozenQuantity ?? 0}${inventory.unit}），请先解冻后再报损移出！`;

				throw new Error(conflict);
			}

			// 单位是库位商品快照的必填信息，缺失说明库位与台账已不一致，先拦截避免生成残缺出库明细
			if (fresh.unit === undefined) {
				conflict = "该库位商品信息不完整（缺少单位），请先盘点核对后再移出！";

				throw new Error(conflict);
			}

			const quantity = fresh.quantity;
			// 提前固化库位商品快照，供出库明细使用，避免闭包内丢失类型收窄
			const lineItem = {
				goodsId: fresh.goodsId ?? 0,
				skuId: fresh.skuId,
				name: fresh.name ?? "",
				spec: fresh.spec ?? "",
				unit: fresh.unit,
				quantity,
				// 库位移出属于报损出库，不形成销售应收
				price: 0,
				amount: 0,
			};

			await db.shelfSlots.update(fresh.id, {
				skuId: undefined,
				goodsId: undefined,
				name: undefined,
				spec: undefined,
				unit: undefined,
				quantity: 0,
				updatedAt: now,
			});

			// 移出按「出库」口径累加，保证「累计入库 - 累计出库 = 当前库存」恒成立
			await db.inventories.update(inventory.id, {
				quantity: inventory.quantity - quantity,
				totalOutbound: inventory.totalOutbound + quantity,
				updatedAt: now,
			});

			// 移出同时生成已出库的报损出库单，使库位清空有可追溯凭证，台账累计出库与出库单合计一致
			let seq = (await db.outbounds.count()) + 1;
			let code = `CK${unix}${seq}`;

			while ((await db.outbounds.where("code").equals(code).count()) > 0) {
				code = `CK${unix}${++seq}`;
			}

			const outboundId = await db.outbounds.add({
				code,
				type: OUTBOUND_INFO.TYPE[2],
				state: OUTBOUND_INFO.STATE[1],
				target: `库位移出 · ${shelf.name}`,
				totalAmount: 0,
				outboundAt: now,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: `库位 ${fresh.code} 移出自动生成`,
				status: true,
				createdAt: now,
			});

			await db.outboundItems.add({
				...lineItem,
				outboundId,
				slotId: fresh.id,
				slotCode: fresh.code,
				status: true,
				createdAt: now,
			});

			removedQuantity = quantity;
			removedUnit = fresh.unit;
		});

		await writeLog(
			shelf.id,
			BIZ_TYPE,
			OPERATE_TYPE.CLEAR,
			before === undefined
				? undefined
				: diffRecord(before, {
						...before,
						skuId: undefined,
						goodsId: undefined,
						name: undefined,
						spec: undefined,
						unit: undefined,
						quantity: 0,
					}),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `商品已报损移出库位，平台库存已同步扣减 ${removedQuantity}${removedUnit}！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 库位下架：清空库位上的商品与数量，但不扣减库存台账
 *
 * 下架后的货物进入「未上架」口径，库存恒等式
 * 「当前库存 = Σ 库位数量 + 未上架数量」仍然成立；
 * 需要减少库存请走「报损移出」或出库单，下架只改变实物存放位置。
 *
 * @param shelf 所属货架
 * @param slot 待下架的库位
 *
 * @returns 下架结果响应
 */
async function unshelveSlot(shelf: Shelf, slot: ShelfSlot): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	let before: Optional<ShelfSlot>;
	let movedQuantity = 0;
	let movedUnit = "";

	try {
		await db.transaction("rw", db.shelfSlots, async () => {
			// 事务内重读库位：并发出库/移出可能已清空该库位，按旧快照下架会重复处理
			const fresh = await db.shelfSlots.get(slot.id);

			before = fresh;

			if (fresh === undefined || fresh.skuId === undefined) {
				conflict = "该库位当前为空，请刷新后重试！";

				throw new Error(conflict);
			}

			movedQuantity = fresh.quantity;
			movedUnit = fresh.unit ?? "";

			await db.shelfSlots.update(fresh.id, {
				skuId: undefined,
				goodsId: undefined,
				name: undefined,
				spec: undefined,
				unit: undefined,
				quantity: 0,
				updatedAt: now,
			});
		});

		await writeLog(
			shelf.id,
			BIZ_TYPE,
			OPERATE_TYPE.UNSHELVE,
			before === undefined
				? undefined
				: diffRecord(before, {
						...before,
						skuId: undefined,
						goodsId: undefined,
						name: undefined,
						spec: undefined,
						unit: undefined,
						quantity: 0,
					}),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `商品已下架 ${movedQuantity}${movedUnit}，进入未上架库存，库存台账不变！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 库位调拨：把源库位的商品整批移动到目标库位，库存台账不变
 *
 * 目标库位必须空闲或已存放同一 SKU，且所属货架的绑定品类与商品一致；
 * 调拨只改变实物存放位置，若同步改台账会把「仓库内移动」误记成出入库。
 *
 * @param shelf 源库位所属货架
 * @param slot 源库位
 * @param targetSlotId 目标库位主键
 *
 * @returns 调拨结果响应
 */
async function transferSlot(shelf: Shelf, slot: ShelfSlot, targetSlotId: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";
	let before: Optional<ShelfSlot>;
	let targetBefore: Optional<ShelfSlot>;
	let targetCode = "";
	let movedQuantity = 0;
	let movedUnit = "";

	try {
		await db.transaction("rw", [db.shelfSlots, db.shelves, db.goods], async () => {
			// 事务内重读源库位与目标库位：库位是并发争抢的共享资源，
			// 事务外快照可能已被上架、出库或另一次调拨改变
			const fresh = await db.shelfSlots.get(slot.id);

			before = fresh;

			if (fresh === undefined || fresh.skuId === undefined) {
				conflict = "该库位当前为空，请刷新后重试！";

				throw new Error(conflict);
			}

			const target = await db.shelfSlots.get(targetSlotId);

			targetBefore = target;

			if (target === undefined) {
				conflict = "目标库位不存在，请刷新后重试！";

				throw new Error(conflict);
			}

			if (target.id === fresh.id) {
				conflict = "目标库位不能与源库位相同！";

				throw new Error(conflict);
			}

			if (target.status === false) {
				conflict = `目标库位 ${target.code} 已停用，请更换库位！`;

				throw new Error(conflict);
			}

			// 一址一货：目标库位已占用时只允许同 SKU 合并，换 SKU 必须先移出
			if (target.skuId !== undefined && target.skuId !== fresh.skuId) {
				conflict = `目标库位 ${target.code} 已存放其他商品，请更换库位！`;

				throw new Error(conflict);
			}

			const targetShelf = await db.shelves.get(target.shelfId);
			const goods = fresh.goodsId === undefined ? undefined : await db.goods.get(fresh.goodsId);

			if (targetShelf === undefined || targetShelf.status === false) {
				conflict = "目标货架不存在或已停用，请刷新后重试！";

				throw new Error(conflict);
			}

			// 货架绑定品类是仓库的硬约束，跨货架调拨不得绕过
			if (goods !== undefined && goods.category !== targetShelf.category) {
				conflict = `目标货架仅可摆放「${targetShelf.category}」品类的商品！`;

				throw new Error(conflict);
			}

			movedQuantity = fresh.quantity;
			movedUnit = fresh.unit ?? "";
			targetCode = target.code;

			await db.shelfSlots.update(target.id, {
				skuId: fresh.skuId,
				goodsId: fresh.goodsId,
				name: fresh.name,
				spec: fresh.spec,
				unit: fresh.unit,
				quantity: target.quantity + fresh.quantity,
				updatedAt: now,
			});

			await db.shelfSlots.update(fresh.id, {
				skuId: undefined,
				goodsId: undefined,
				name: undefined,
				spec: undefined,
				unit: undefined,
				quantity: 0,
				updatedAt: now,
			});
		});

		await writeLog(shelf.id, BIZ_TYPE, OPERATE_TYPE.TRANSFER, {
			before: {
				from: before?.code ?? "",
				fromQuantity: before?.quantity ?? 0,
				to: targetBefore?.code ?? "",
				toQuantity: targetBefore?.quantity ?? 0,
			},
			after: {
				from: before?.code ?? "",
				fromQuantity: 0,
				to: targetCode,
				toQuantity: (targetBefore?.quantity ?? 0) + movedQuantity,
			},
		});

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `已将 ${movedQuantity}${movedUnit} 从 ${before?.code ?? ""} 调拨至 ${targetCode}，库存台账不变！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

export type { ShelfSlotPayload };
export {
	BIZ_TYPE,
	COLUMN_SHELF,
	INITIAL_SHELF,
	OPERATE_TYPE,
	SHELF_CODE_PATTERN,
	SHELF_SIZE,
	buildSlot,
	buildSlots,
	clearSlot,
	createShelf,
	placedQuantity,
	saveSlot,
	transferSlot,
	unshelveSlot,
	updateShelf,
};
