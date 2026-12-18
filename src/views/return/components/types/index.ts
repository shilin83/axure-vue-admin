/** 退货管理页面入参 */
interface ReturnProps {
	/** 全部退货单 */
	data: ReturnOrder[];
	/** 全部采购订单，用于登记到货退回时选择来源订单 */
	orders: PurchaseOrder[];
	/** 全部入库明细，用于计算各 SKU 可退数量 */
	stockIns: StockIn[];
}

export type { ReturnProps };
