/** 盘点管理页面数据 */
interface StocktakeProps {
	/** 全部盘点单 */
	data: Stocktake[];
	/** 全部盘点明细 */
	items: StocktakeItem[];
	/** 全部货架 */
	shelves: Shelf[];
	/** 全部库位，用于新建盘点时统计已占用库位 */
	slots: ShelfSlot[];
}

/** 新建盘点弹窗数据 */
interface StocktakeWriteProps {
	/** 全部货架，仅启用货架可盘点 */
	shelves: Shelf[];
	/** 全部库位 */
	slots: ShelfSlot[];
}

/** 盘点详情弹窗数据 */
interface StocktakeDetailProps {
	/** 全部盘点明细 */
	items: StocktakeItem[];
}

export type { StocktakeDetailProps, StocktakeProps, StocktakeWriteProps };
