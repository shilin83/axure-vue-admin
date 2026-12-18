interface OrderProps<T = PurchaseOrder> {
	/** 采购订单列表 */
	data: T[];
	/** 全部订单明细 */
	items: PurchaseOrderItem[];
	/** 全部供应商 */
	suppliers: Supplier[];
	/** 全部入库单 */
	stockIns: StockIn[];
	/** 全部退货单 */
	returnOrders: ReturnOrder[];
}

interface OrderReceiveProps {
	/** 全部订单明细 */
	items: PurchaseOrderItem[];
}

interface OrderEditProps {
	/** 全部订单明细 */
	items: PurchaseOrderItem[];
}

interface OrderReorderProps {
	/** 全部供应商，仅「合作」状态可选 */
	suppliers: Supplier[];
}

interface OrderDetailProps {
	/** 全部订单明细 */
	items: PurchaseOrderItem[];
	/** 全部入库单 */
	stockIns: StockIn[];
	/** 全部退货单 */
	returnOrders: ReturnOrder[];
}

export type { OrderDetailProps, OrderEditProps, OrderProps, OrderReceiveProps, OrderReorderProps };
