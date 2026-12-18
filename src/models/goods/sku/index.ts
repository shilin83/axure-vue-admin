interface Sku extends BaseModel {
	goodsId: number;
	unit: UnitName;
	spec: string;
	/** 销售单价（元），销售订单选品时自动带出，允许改价 */
	salePrice: number;
}

/** SKU 种子：按商品分组，specs 与 prices 按索引一一对应，价格取京东公开售价量级 */
const SKU_SEED = [
	{
		unit: DICT_DATA.UNIT[0],
		specs: ["128GB 黑色", "128GB 深青色"],
		prices: [5999, 6999],
	},
	{
		unit: DICT_DATA.UNIT[0],
		specs: ["大1.5匹 高配纯铜管", "1.5匹 超省电 京东专供"],
		prices: [2999, 3299],
	},
	{
		unit: DICT_DATA.UNIT[0],
		specs: ["Ultra5-228V 32G 1T 4G版", "Ultra9-285H 64G 2T 独显5050"],
		prices: [6999, 9999],
	},
	{
		unit: DICT_DATA.UNIT[3],
		specs: ["CW2288-111 白 42.5", "FZ0627-010 黑 44"],
		prices: [399, 459],
	},
	{
		unit: DICT_DATA.UNIT[4],
		specs: ["饮用天然水 550ml×24瓶", "饮用纯净水 550ml×24瓶"],
		prices: [39.9, 35.9],
	},
] as const;

/**
 * 初始化商品 SKU 种子数据
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param goods 与 SKU 分组按索引一一对应的商品主键列表
 *
 * @returns 无内容
 */
async function initSku(createdAt: Date, status: boolean, goods: number[]): Promise<void> {
	await db.skus.bulkAdd(
		SKU_SEED.flatMap((seed, index) => {
			return seed.specs.map((spec, specIndex) => ({
				spec,
				salePrice: seed.prices[specIndex] ?? 0,
				status,
				createdAt,
				goodsId: goods[index]!,
				unit: seed.unit,
			}));
		}),
	);
}

export type { Sku };
export { initSku };
