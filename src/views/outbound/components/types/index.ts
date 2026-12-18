/** 出库管理页面数据 */
interface OutboundProps {
	/** 全部出库单 */
	data: Outbound[];
	/** 全部出库明细 */
	items: OutboundItem[];
	/** 全部库位，用于统计可出库的库位与商品快照 */
	slots: ShelfSlot[];
	/** 客户主档：销售出库的出库对象需从客户档案选择 */
	customers: Customer[];
}

/** 出库单新增/编辑弹窗数据 */
interface OutboundWriteProps {
	/** 全部库位，仅已占用且数量大于 0 的库位可出库 */
	slots: ShelfSlot[];
	/** 客户主档：销售出库的出库对象需从客户档案选择 */
	customers: Customer[];
}

/** 出库单详情弹窗数据 */
interface OutboundDetailProps {
	/** 全部出库明细 */
	items: OutboundItem[];
}

export type { OutboundDetailProps, OutboundProps, OutboundWriteProps };
