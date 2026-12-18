/** 销售订单选品选项：由 SKU 关联商品 SPU 聚合得到，选中后带出商品快照与销售价 */
interface SkuOption {
	/** SKU 主键 */
	skuId: number;
	/** 商品 SPU 主键 */
	goodsId: number;
	/** 商品名称 */
	name: string;
	/** 规格 */
	spec: string;
	/** 单位 */
	unit: UnitName;
	/** 销售单价（元） */
	salePrice: number;
}

/** 销售订单列表页面数据 */
interface SalesOrderProps {
	/** 全部销售订单 */
	data: SalesOrder[];
	/** 全部订单明细 */
	items: SalesOrderItem[];
	/** 全部客户，用于筛选与名称展示 */
	customers: Customer[];
	/** 选品选项，传递给新增/编辑弹窗 */
	skuOptions: SkuOption[];
}

/** 销售订单新增/编辑弹窗数据 */
interface SalesOrderWriteProps {
	/** 客户列表（仅启用的可选） */
	customers: Customer[];
	/** 可选 SKU 列表 */
	skuOptions: SkuOption[];
}

export type { SkuOption, SalesOrderProps, SalesOrderWriteProps };
