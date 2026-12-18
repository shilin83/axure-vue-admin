/** 平台货架：一个货架绑定一个商品分类，并按层 × 列生成库位 */
interface Shelf extends BaseModel {
	/** 货架编码，1~2 位大写字母，全局唯一 */
	code: string;
	/** 货架名称 */
	name: string;
	/** 绑定商品分类，只有该品类的 SKU 可上架 */
	category: CategoryName;
	/** 层数，第 1 层为最底层 */
	layers: number;
	/** 列数，第 1 列在最左侧 */
	columns: number;
	/** 备注 */
	remark: string;
}

/** 货架库位：一个库位最多摆放一个 SKU */
interface ShelfSlot extends BaseModel {
	/** 所属货架主键 */
	shelfId: number;
	/** 货架编码快照 */
	shelfCode: string;
	/** 库位编码，格式 {货架编码}-{层号}-{列号} */
	code: string;
	/** 层号，1 为最底层，向上递增 */
	layer: number;
	/** 列号，从 1 开始，从左到右 */
	column: number;
	/** 摆放的 SKU 主键，空表示空闲 */
	skuId?: number;
	/** 平台商品 SPU 主键 */
	goodsId?: number;
	/** 商品名称快照 */
	name?: string;
	/** 规格快照 */
	spec?: string;
	/** 单位快照 */
	unit?: UnitName;
	/** 该库位摆放数量，0 表示空闲 */
	quantity: number;
}

/** 货架默认层数 */
const SHELF_LAYERS = 3;

/** 货架默认列数 */
const SHELF_COLUMNS = 3;

/** 货架种子：编码、名称与绑定分类（A~E 对应五个商品分类） */
const SHELF_SEED = [
	{
		code: "A",
		name: "手机数码货架",
		category: DICT_DATA.CATEGORY[0],
	},
	{
		code: "B",
		name: "家用电器货架",
		category: DICT_DATA.CATEGORY[1],
	},
	{
		code: "C",
		name: "电脑办公货架",
		category: DICT_DATA.CATEGORY[2],
	},
	{
		code: "D",
		name: "服饰鞋帽货架",
		category: DICT_DATA.CATEGORY[3],
	},
	{
		code: "E",
		name: "食品饮料货架",
		category: DICT_DATA.CATEGORY[4],
	},
] as const;

/**
 * 初始化货架与库位种子数据：生成 A~E 五个 3×3 货架，并按库存 SKU 品类预置摆放
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initShelf(createdAt: Date, status: boolean): Promise<void> {
	const shelfIds = (await db.shelves.bulkAdd(
		SHELF_SEED.map((seed) => ({
			code: seed.code,
			name: seed.name,
			category: seed.category,
			layers: SHELF_LAYERS,
			columns: SHELF_COLUMNS,
			remark: "",
			status,
			createdAt,
		})),
		{
			allKeys: true,
		},
	)) as number[];

	// 库位按「层优先」顺序生成：层号从下往上，列号从左到右
	const slots = SHELF_SEED.flatMap((seed, index) => {
		const shelfId = shelfIds[index]!;

		return Array.from({ length: SHELF_LAYERS * SHELF_COLUMNS }, (_, position) => {
			const layer = Math.floor(position / SHELF_COLUMNS) + 1;
			const column = (position % SHELF_COLUMNS) + 1;

			return {
				shelfId,
				shelfCode: seed.code,
				code: `${seed.code}-${layer}-${column}`,
				layer,
				column,
				quantity: 0,
				status,
				createdAt,
			};
		});
	});

	const slotIds = (await db.shelfSlots.bulkAdd(slots, {
		allKeys: true,
	})) as number[];

	const inventories = await db.inventories.toArray();

	if (inventories.length === 0) return;

	const goods = await db.goods.bulkGet([...new Set(inventories.map((item) => item.goodsId))]);
	/** 每个货架已预置的库位数量，用于按顺序向后占用，避免同一库位被覆盖 */
	const occupied = new Map<number, number>();

	for (const inventory of inventories) {
		const category = goods.find((item) => item?.id === inventory.goodsId)?.category;
		const shelfIndex = SHELF_SEED.findIndex((seed) => seed.category === category);

		if (shelfIndex === -1) continue;

		const shelfId = shelfIds[shelfIndex]!;
		const start = occupied.get(shelfId) ?? 0;
		// 库存充足时拆成两个库位摆放，便于演示「一个 SKU 占多个库位」
		const count = inventory.quantity >= 2 ? 2 : 1;
		const quantity = Math.ceil(inventory.quantity / 2);

		for (let offset = 0; offset < count; offset++) {
			const position = start + offset;

			if (position >= SHELF_LAYERS * SHELF_COLUMNS) break;

			const index = shelfIndex * SHELF_LAYERS * SHELF_COLUMNS + position;
			const slotId = slotIds[index];
			// 余数补到第一个库位，保证各库位数量之和等于库存
			const rest = offset === 0 ? quantity : inventory.quantity - quantity;

			if (slotId === undefined || rest <= 0) break;

			await db.shelfSlots.update(slotId, {
				skuId: inventory.skuId,
				goodsId: inventory.goodsId,
				name: inventory.name,
				spec: inventory.spec,
				unit: inventory.unit,
				quantity: rest,
			});
		}

		occupied.set(shelfId, start + count);
	}
}

export type { Shelf, ShelfSlot };
export { SHELF_COLUMNS, SHELF_LAYERS, SHELF_SEED, initShelf };
