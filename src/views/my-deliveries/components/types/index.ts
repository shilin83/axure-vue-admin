interface MyDeliveriesProps {
	/** 当前登录供应商名称 */
	supplierName: string;
	/** 当前供应商的采购订单 */
	orders: PurchaseOrder[];
	/** 全部采购订单明细 */
	items: PurchaseOrderItem[];
	/** 当前供应商的退货单（收货差异产生） */
	returns: ReturnOrder[];
	/** 当前供应商的入库明细，作为可供库存增加记录 */
	stockIns: StockIn[];
}

interface DeliveryDetailProps {
	/** 全部采购订单明细 */
	items: PurchaseOrderItem[];
	/** 当前供应商的退货单 */
	returns: ReturnOrder[];
	/** 当前供应商的入库明细 */
	stockIns: StockIn[];
}

/** 订单数量口径：应收、实收与差异 */
interface OrderQuantity {
	/** 应收数量（订单数量合计） */
	ordered: number;
	/** 实收数量（平台收货数量合计） */
	received: number;
	/** 差异数量（应收 - 实收） */
	diff: number;
}

/** 履约汇总指标 */
interface DeliveryStatistic {
	/** 履约中订单数（待确认、待发货、已发货） */
	inProgress: number;
	/** 已收货订单数（含已完成） */
	receivedOrders: number;
	/** 按时收货率（0-100，无收货订单时为 0） */
	onTimeRate: number;
	/** 数量准确率（0-100，无订单数量时为 0） */
	accuracy: number;
	/** 差异件数合计 */
	diffQuantity: number;
}

/** 履约台账行：订单基础信息与数量口径合并 */
interface DeliveryRow extends OrderQuantity {
	/** 采购订单主键 */
	id: number;
	/** 采购订单 */
	order: PurchaseOrder;
	/** 订单状态，供表格列筛选使用 */
	state: PurchaseOrderState;
	/** 是否按时收货 */
	onTime: boolean;
	/** 创建时间戳，用于倒序排序 */
	createdTime: number;
}

/** 可供库存变动记录行 */
interface MovementRow {
	/** 唯一标识，格式 来源-主键 */
	id: string;
	/** 变动时间 */
	time: Date | undefined;
	/** 变动来源：收货入库 / 差异退货 */
	source: string;
	/** 关联单号（订单编码） */
	code: string;
	/** 商品名称 */
	name: string;
	/** 规格 */
	spec: string;
	/** 变动数量，入库为正、退货为负 */
	quantity: number;
}

export type { DeliveryDetailProps, DeliveryRow, DeliveryStatistic, MovementRow, MyDeliveriesProps, OrderQuantity };
