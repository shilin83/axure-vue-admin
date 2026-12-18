interface SupplierGoods extends BaseModel {
	/** 所属供应商主键 */
	supplierId: number;
	/** 供应商货号 */
	code: string;
	/** 关联的平台商品（SPU）主键：货源与商品主档建立主键关联，避免仅靠名称文本匹配 */
	goodsId?: number;
	/** 关联的平台 SKU 主键：收货扣减、退货回补按主键定位货源 */
	skuId?: number;
	/** 商品名称 */
	name: string;
	/** 商品类目 */
	category: CategoryName;
	/** 规格 */
	spec: string;
	/** 计量单位 */
	unit: UnitName;
	/** 供货价（元） */
	supplyPrice: number;
	/** 税率（%） */
	taxRate: number;
	/** 起订量 */
	minOrder: number;
	/** 供货周期（天） */
	leadTime: number;
	/** 可供库存 */
	stock: number;
}

/**
 * 初始化供应商供货商品种子数据
 *
 * 货源直接绑定平台 SKU（`goodsId` + `skuId`）：早期版本依赖「名称 + 规格」文本匹配，
 * 商品改名或规格调整后收货扣减、退货回补会全部失配，因此改为按主键建立外键。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param supplierId 所属供应商主键
 *
 * @returns 无内容
 */
async function initSupplierGoods(createdAt: Date, status: boolean, supplierId: number): Promise<void> {
	const [goodsList, skuList, supplier] = await Promise.all([
		db.goods.toArray(),
		db.skus.toArray(),
		db.suppliers.get(supplierId),
	]);
	const categories = supplier?.categories ?? [];

	// 优先取供应商主营类目下的 SKU：货源与采购订单商品同类目，收货扣减才能真正命中对应货源；
	// 类目无匹配时回退前 6 个 SKU，避免货源为空导致供应商门户无数据
	const inCategory = skuList.filter((sku) => {
		const goods = goodsList.find((row) => row.id === sku.goodsId);

		return goods !== undefined && categories.includes(goods.category);
	});
	const picked = (inCategory.length > 0 ? inCategory : skuList).slice(0, 6);

	const seeds = picked.flatMap((sku, index) => {
		const goods = goodsList.find((row) => row.id === sku.goodsId);

		if (goods === undefined) return [];

		return [
			{
				supplierId,
				code: `SUP-${String(index + 1).padStart(3, "0")}`,
				goodsId: goods.id,
				skuId: sku.id,
				name: goods.name,
				category: goods.category,
				spec: sku.spec,
				unit: sku.unit,
				// 供货价按平台售价 85% 估算，保留两位小数
				supplyPrice: Math.round(sku.salePrice * 85) / 100,
				taxRate: 13,
				minOrder: 10,
				leadTime: 7,
				// 可供库存按序号递增，兼顾「货源充足」与「货源紧张」两种演示场景
				stock: 320 + index * 40,
				status,
				createdAt,
			},
		];
	});

	await db.supplierGoods.bulkAdd(seeds);
}

export type { SupplierGoods };
export { initSupplierGoods };
