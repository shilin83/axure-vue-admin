/** 可退明细行：由来源出库明细按 SKU 聚合，扣减已退数量后得到可退数量 */
interface ReturnableLine {
	/** 平台商品 SPU 主键 */
	goodsId: number;
	/** 平台商品 SKU 主键 */
	skuId: number;
	/** 商品名称快照 */
	name: string;
	/** 规格快照 */
	spec: string;
	/** 单位快照 */
	unit: UnitName;
	/** 销售单价快照 */
	price: number;
	/** 已出库数量 */
	shipped: number;
	/** 已退数量（含待确认） */
	returned: number;
	/** 可退数量 = 已出库 − 已退 */
	available: number;
}

/** 退货登记行：可退明细 + 本次退货数量与回库库位 */
interface ReturnLine extends ReturnableLine {
	/** 本次退货数量 */
	quantity: number;
	/** 回库库位主键 */
	slotId: number;
}

/** 销售退货列表页面数据 */
interface SalesReturnProps {
	/** 全部销售退货单 */
	data: SalesReturn[];
	/** 全部退货明细 */
	items: SalesReturnItem[];
	/** 全部销售订单，用于登记退货时选择来源订单 */
	orders: SalesOrder[];
	/** 全部库位，用于选择回库库位 */
	slots: ShelfSlot[];
	/** 全部应收单，用于确认弹窗预览冲减结果 */
	receivables: Receivable[];
}

/** 销售退货登记弹窗数据 */
interface SalesReturnWriteProps {
	/** 全部销售订单 */
	orders: SalesOrder[];
	/** 全部退货单，用于计算已退数量 */
	returns: SalesReturn[];
	/** 全部退货明细 */
	items: SalesReturnItem[];
	/** 全部库位 */
	slots: ShelfSlot[];
}

export type { ReturnLine, ReturnableLine, SalesReturnProps, SalesReturnWriteProps };
