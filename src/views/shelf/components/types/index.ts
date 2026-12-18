/** 货架管理页面数据 */
interface ShelfProps {
	/** 全部货架 */
	shelves: Shelf[];
	/** 全部库位 */
	slots: ShelfSlot[];
	/** 平台库存，用于筛选可上架的 SKU 与校验摆放总量 */
	inventories: Inventory[];
	/** 平台商品，用于校验货架绑定分类 */
	goods: Goods[];
	/** 商品 SKU，用于带出规格与单位 */
	skus: Sku[];
}

/** 库位网格组件数据 */
interface ShelfGridProps {
	/** 当前货架 */
	shelf: Shelf;
	/** 全部货架，用于筛选可调拨的目标库位 */
	shelves: Shelf[];
	/** 全部库位，用于统计同一 SKU 的摆放总量 */
	slots: ShelfSlot[];
	/** 平台库存 */
	inventories: Inventory[];
	/** 平台商品 */
	goods: Goods[];
	/** 商品 SKU */
	skus: Sku[];
}

/** 库位弹窗的表单数据 */
interface ShelfSlotModel {
	/** 摆放的 SKU 主键，0 表示未选择 */
	skuId: number;
	/** 摆放数量 */
	quantity: number;
}

export type { ShelfGridProps, ShelfProps, ShelfSlotModel };
