interface ListProps {
	/** 绩效考核单列表 */
	data: SupplierPerformance[];
	/** 全部供应商，用于新增考核时选择合作供应商 */
	suppliers: Supplier[];
}

interface WriteProps {
	/** 全部供应商 */
	suppliers: Supplier[];
}

interface DetailProps {
	/** 当前考核单 */
	data?: SupplierPerformance;
}

export type { DetailProps, ListProps, WriteProps };
