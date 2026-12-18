interface Goods extends BaseModel {
	category: CategoryName;
	name: string;
	image: string;
	brand: string;
	desc: string;
}

const image = "https://shilin83.oss-cn-beijing.aliyuncs.com/axure/goods.jpeg";

const GOODS_SEED = [
	{
		image,
		category: "手机数码",
		name: "Apple iPhone 16 (A3288) 128GB",
		brand: "苹果",
		desc: "支持移动联通电信5G 双卡双待，A18芯片，全新相机控制键",
	},
	{
		image,
		category: "家用电器",
		name: "海尔 1.5匹 变频空调挂机",
		brand: "海尔",
		desc: "新一级能效 高配纯铜管 30秒速冷热 AI智慧节能",
	},
	{
		image,
		category: "电脑办公",
		name: "联想 ThinkPad 酷睿Ultra 商务本",
		brand: "联想",
		desc: "高端碳纤维轻薄本 2.8K 120Hz 广色域 人脸识别",
	},
	{
		image,
		category: "服饰鞋帽",
		name: "耐克 Air Force 1 空军一号",
		brand: "耐克",
		desc: "男子空军一号AF1 低帮休闲板鞋 缓震运动鞋",
	},
	{
		image,
		category: "食品饮料",
		name: "农夫山泉 饮用天然水 550ml×24瓶",
		brand: "农夫山泉",
		desc: "会议商务整箱装 弱碱性天然饮用水",
	},
] as const;

/**
 * 初始化商品（SPU）种子数据
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 新增商品的主键列表
 */
async function initGoods(createdAt: Date, status: boolean): Promise<number[]> {
	return await db.goods.bulkAdd(
		GOODS_SEED.map(({ category, name, image, brand, desc }) => ({
			category,
			name,
			image,
			brand,
			desc,
			status,
			createdAt,
		})),
		{
			allKeys: true,
		},
	);
}

export type { Goods };
export { initGoods };
