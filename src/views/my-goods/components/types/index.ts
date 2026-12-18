interface MyGoodsProps<T = SupplierGoods> {
	data: T[];
	/** 当前登录供应商主键 */
	supplierId: number;
}

interface WriteProps {
	/** 当前登录供应商主键 */
	supplierId: number;
}

export type { MyGoodsProps, WriteProps };
