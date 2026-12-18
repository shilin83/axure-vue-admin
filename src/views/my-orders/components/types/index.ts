interface MyOrdersProps<T = PurchaseOrder> {
	/** 当前供应商的采购订单 */
	data: T[];
	/** 全部订单明细 */
	items: PurchaseOrderItem[];
	/** 当前登录供应商主键 */
	supplierId: number;
}

interface ShipProps {
	/** 当前登录供应商主键 */
	supplierId: number;
}

export type { MyOrdersProps, ShipProps };
