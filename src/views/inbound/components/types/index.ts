/** 入库管理页面数据 */
interface InboundProps {
	/** 全部入库单 */
	data: Inbound[];
	/** 全部入库明细 */
	items: StockIn[];
	/** 全部采购退货单 */
	returnOrders: ReturnOrder[];
	/** 全部货架 */
	shelves: Shelf[];
	/** 全部库位 */
	slots: ShelfSlot[];
	/** 平台商品 */
	goods: Goods[];
	/** 商品 SKU */
	skus: Sku[];
}

/** 入库单新增/编辑弹窗数据 */
interface InboundWriteProps {
	/** 全部货架，仅启用货架的库位可入库 */
	shelves: Shelf[];
	/** 全部库位 */
	slots: ShelfSlot[];
	/** 平台商品，用于按货架绑定品类筛选 SKU */
	goods: Goods[];
	/** 商品 SKU */
	skus: Sku[];
}

/** 入库单详情弹窗数据 */
interface InboundDetailProps {
	/** 全部入库明细 */
	items: StockIn[];
}

/** 入库管理页签标识 */
type InboundTab = "inbound" | "returnOrder";

export type { InboundDetailProps, InboundProps, InboundTab, InboundWriteProps };
