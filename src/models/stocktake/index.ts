type StocktakeState = "待盘点" | "待审核" | "已审核";

/** 盘点单：按货架生成库位级快照，审核通过后回写库位与库存 */
interface Stocktake extends BaseModel {
	/** 盘点单号，格式 PD{unix}{序号} */
	code: string;
	/** 盘点货架主键 */
	shelfId: number;
	/** 货架编码快照 */
	shelfCode: string;
	/** 货架名称快照 */
	shelfName: string;
	/** 盘点状态 */
	state: StocktakeState;
	/** 盘点库位数 */
	lineCount: number;
	/** 差异库位数 */
	diffCount: number;
	/** 差异数量合计（实盘 - 账面，可为负） */
	diffQuantity: number;
	/** 制单人主键 */
	operatorId: number;
	/** 制单人姓名快照 */
	operatorName: string;
	/** 审核时间 */
	auditedAt?: Date;
	/** 审核人主键 */
	auditorId?: number;
	/** 审核人姓名快照 */
	auditorName?: string;
	/** 备注 */
	remark: string;
}

/** 盘点明细：一个库位一行，记录账面与实盘差异 */
interface StocktakeItem extends BaseModel {
	/** 所属盘点单主键 */
	stocktakeId: number;
	/** 所属货架主键 */
	shelfId: number;
	/** 货架编码快照 */
	shelfCode: string;
	/** 库位主键 */
	slotId: number;
	/** 库位编码快照 */
	slotCode: string;
	/** 库位层号 */
	slotLayer: number;
	/** 库位列号 */
	slotColumn: number;
	/** 平台商品 SPU 主键，空闲库位为空 */
	goodsId?: number;
	/** 平台商品 SKU 主键，空闲库位为空 */
	skuId?: number;
	/** 商品名称快照 */
	name?: string;
	/** 规格快照 */
	spec?: string;
	/** 单位快照 */
	unit?: UnitName;
	/** 账面数量 */
	bookQuantity: number;
	/** 实盘数量 */
	actualQuantity: number;
	/** 差异数量（实盘 - 账面） */
	diff: number;
	/** 差异原因，存在差异时必填 */
	reason: string;
}

/** 盘点单操作日志业务类型 */
const STOCKTAKE_BIZ_TYPE = "盘点管理";

/** 盘点单操作日志类型 */
const STOCKTAKE_OPERATE_TYPE = {
	CREATE: "新增盘点单",
	SAVE: "录入盘点",
	SUBMIT: "提交审核",
	AUDIT: "审核通过",
	REJECT: "退回重盘",
} as const;

/**
 * 初始化盘点种子数据：货架 A 生成一张待审核盘点单，A-1-2 盘亏 2 台用于演示审核调整
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initStocktake(createdAt: Date, status: boolean): Promise<void> {
	const shelf = await db.shelves.where("code").equals("A").first();

	if (shelf === undefined) return;

	const slots = await db.shelfSlots.where("shelfId").equals(shelf.id).toArray();
	const occupied = slots.filter((slot) => slot.skuId !== undefined && slot.quantity > 0);

	if (occupied.length === 0) return;

	const now = currentDate();
	const unix = dayjs(now).unix();
	// A-1-2 盘亏 2 台，其余库位账实一致，便于演示差异原因与库存调整
	const shortageSlotCode = "A-1-2";
	const items = occupied.map((slot) => ({
		slot,
		actualQuantity: slot.code === shortageSlotCode ? Math.max(0, slot.quantity - 2) : slot.quantity,
		reason: slot.code === shortageSlotCode ? "搬运破损" : "",
	}));

	const diffItems = items.filter((item) => item.actualQuantity !== item.slot.quantity);

	const stocktakeId = await db.stocktakes.add({
		code: `PD${unix}1`,
		shelfId: shelf.id,
		shelfCode: shelf.code,
		shelfName: shelf.name,
		state: STOCKTAKE_INFO.STATE[1],
		lineCount: items.length,
		diffCount: diffItems.length,
		diffQuantity: diffItems.reduce((sum, item) => sum + (item.actualQuantity - item.slot.quantity), 0),
		operatorId: 1,
		operatorName: "超管",
		remark: "季度库存盘点",
		status,
		createdAt,
	});

	await db.stocktakeItems.bulkAdd(
		items.map(({ slot, actualQuantity, reason }) => ({
			stocktakeId,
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
			actualQuantity,
			diff: actualQuantity - slot.quantity,
			reason,
			status,
			createdAt,
		})),
	);
}

export type { Stocktake, StocktakeItem, StocktakeState };
export { STOCKTAKE_BIZ_TYPE, STOCKTAKE_OPERATE_TYPE, initStocktake };
