interface DashboardProps {
	/** 当前登录供应商名称 */
	supplierName: string;
	/** 当前登录供应商主键 */
	supplierId: number;
	/** 当前供应商的采购订单 */
	orders: PurchaseOrder[];
	/** 全部采购订单明细（用于统计订单商品行数） */
	items: PurchaseOrderItem[];
	/** 全部询价单（按邀约供应商过滤） */
	inquiries: Inquiry[];
	/** 当前供应商的报价单 */
	quotes: Quote[];
	/** 当前供应商的退货单 */
	returns: ReturnOrder[];
	/** 当前供应商的供货商品 */
	goods: SupplierGoods[];
}

export type { DashboardProps };
