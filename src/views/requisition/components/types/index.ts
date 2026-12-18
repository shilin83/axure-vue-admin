interface RequisitionProps<T = Requisition> {
	/** 采购申请列表 */
	data: T[];
	/** 全部申请明细 */
	items: RequisitionItem[];
	/** 全部供应商 */
	suppliers: Supplier[];
	/** 平台商品列表 */
	goods: Goods[];
	/** 平台商品 SKU 列表 */
	skus: Sku[];
}

interface RequisitionWriteProps {
	/** 全部供应商，仅「合作」状态可被选择 */
	suppliers: Supplier[];
	/** 平台商品列表 */
	goods: Goods[];
	/** 平台商品 SKU 列表 */
	skus: Sku[];
}

interface RequisitionDetailProps {
	/** 全部申请明细 */
	items: RequisitionItem[];
}

export type { RequisitionDetailProps, RequisitionProps, RequisitionWriteProps };
