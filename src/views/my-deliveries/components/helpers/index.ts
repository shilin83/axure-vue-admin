import type { DeliveryStatistic, MovementRow, OrderQuantity } from "../types";

/** 履约台账字段与标签 */
const COLUMN_DELIVERY = {
	KEY: {
		CODE: "code",
		EXPECT_DATE: "expectDate",
		SHIPPED_AT: "shippedAt",
		RECEIVED_AT: "receivedAt",
		ORDERED: "ordered",
		RECEIVED: "received",
		DIFF: "diff",
		STATE: "state",
		ON_TIME: "onTime",
		CARRIER: "carrier",
		TRACKING_NO: "trackingNo",
		ESTIMATED_ARRIVAL: "estimatedArrival",
	},
	LABEL: {
		CODE: "订单编码",
		EXPECT_DATE: "期望到货日",
		SHIPPED_AT: "发货时间",
		RECEIVED_AT: "收货时间",
		ORDERED: "应收件数",
		RECEIVED: "实收件数",
		DIFF: "差异件数",
		STATE: "履约状态",
		ON_TIME: "按时收货",
		CARRIER: "物流公司",
		TRACKING_NO: "运单号",
		ESTIMATED_ARRIVAL: "预计到货日",
	},
} as const;

/** 差异退货单字段与标签 */
const COLUMN_RETURN = {
	KEY: {
		CODE: "code",
		ORDER: "orderCode",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		REASON: "reason",
		STATE: "state",
		CREATED_AT: "createdAt",
	},
	LABEL: {
		CODE: "退货单号",
		ORDER: "来源订单",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "退货数量",
		REASON: "差异原因",
		STATE: "处理状态",
		CREATED_AT: "生成时间",
	},
} as const;

/** 可供库存变动字段与标签 */
const COLUMN_MOVEMENT = {
	KEY: {
		TIME: "time",
		SOURCE: "source",
		CODE: "code",
		NAME: "name",
		SPEC: "spec",
		QUANTITY: "quantity",
	},
	LABEL: {
		TIME: "变动时间",
		SOURCE: "变动来源",
		CODE: "关联单号",
		NAME: "商品名称",
		SPEC: "规格",
		QUANTITY: "数量变动",
	},
} as const;

/** 履约状态标签配色：统一取自全局常量，避免各端重复维护导致新增状态漏补 */
const DELIVERY_TAG = ORDER_STATE_TAG;

/** 可供库存变动来源标签配色 */
const MOVE_TAG = {
	收货入库: "success",
	差异退货: "danger",
} as const;

/** 变动来源文案 */
const MOVE_SOURCE = {
	INBOUND: "收货入库",
	RETURN: "差异退货",
} as const;

/**
 * 汇总单张订单的应收、实收与差异数量
 *
 * 应收取订单明细数量合计，实收取平台收货回写的实收数量合计，差异为两者之差。
 *
 * @param items 全部采购订单明细
 * @param orderId 采购订单主键
 *
 * @returns 订单数量口径
 */
function summarizeOrder(items: PurchaseOrderItem[], orderId: number): OrderQuantity {
	return items
		.filter((item) => item.orderId === orderId)
		.reduce<OrderQuantity>(
			(prev, item) => ({
				ordered: prev.ordered + item.quantity,
				received: prev.received + item.receivedQuantity,
				diff: prev.diff + (item.quantity - item.receivedQuantity),
			}),
			{ ordered: 0, received: 0, diff: 0 },
		);
}

/**
 * 判断订单是否按时收货：收货时间不晚于期望到货日（按天比较）
 *
 * @param order 采购订单
 *
 * @returns 已收货且未超期为 true
 */
function isOnTimeReceived(order: PurchaseOrder): boolean {
	if (order.receivedAt === undefined) return false;

	return !dayjs(order.receivedAt).isAfter(dayjs(order.expectDate), "day");
}

/**
 * 统计履约汇总指标
 *
 * 按时率与准确率仅统计已收货订单，避免在途订单拉低指标。
 *
 * @param orders 当前供应商的采购订单
 * @param items 全部采购订单明细
 *
 * @returns 履约汇总指标
 */
function buildStatistic(orders: PurchaseOrder[], items: PurchaseOrderItem[]): DeliveryStatistic {
	const receivedOrders = orders.filter((order) => order.receivedAt !== undefined);
	const onTimeCount = receivedOrders.filter(isOnTimeReceived).length;
	const quantity = receivedOrders.reduce<OrderQuantity>(
		(prev, order) => {
			const current = summarizeOrder(items, order.id);

			return {
				ordered: prev.ordered + current.ordered,
				received: prev.received + current.received,
				diff: prev.diff + current.diff,
			};
		},
		{ ordered: 0, received: 0, diff: 0 },
	);

	return {
		// 进行中 = 待确认/待发货/已发货/部分发货/部分收货（已完成与已取消不参与在途统计）
		inProgress: orders.filter(
			(order) =>
				order.state === ORDER_INFO.STATE[0] ||
				order.state === ORDER_INFO.STATE[1] ||
				order.state === ORDER_INFO.STATE[2] ||
				order.state === ORDER_INFO.STATE[8] ||
				order.state === ORDER_INFO.STATE[6],
		).length,
		receivedOrders: receivedOrders.length,
		onTimeRate: receivedOrders.length === 0 ? 0 : (onTimeCount / receivedOrders.length) * 100,
		accuracy: quantity.ordered === 0 ? 0 : Math.min(100, (quantity.received / quantity.ordered) * 100),
		diffQuantity: quantity.diff,
	};
}

/**
 * 合并收货入库与差异退货，生成可供库存变动流水
 *
 * 系统未单独维护可供库存流水表，按「订单收货入库（+）」与「差异退货（-）」两类事件合并后按时间倒序展示。
 *
 * @param stockIns 当前供应商的入库明细
 * @param returns 当前供应商的退货单
 *
 * @returns 按时间倒序排列的变动流水
 */
function buildMovements(stockIns: StockIn[], returns: ReturnOrder[]): MovementRow[] {
	const inboundRows: MovementRow[] = stockIns.map((row) => ({
		id: `${MOVE_SOURCE.INBOUND}-${row.id}`,
		time: row.receivedAt,
		source: MOVE_SOURCE.INBOUND,
		code: row.orderCode ?? row.code,
		name: row.name,
		spec: row.spec,
		quantity: row.quantity,
	}));
	const returnRows: MovementRow[] = returns.map((row) => ({
		id: `${MOVE_SOURCE.RETURN}-${row.id}`,
		time: row.createdAt,
		source: MOVE_SOURCE.RETURN,
		code: row.orderCode,
		name: row.name,
		spec: row.spec,
		quantity: -row.quantity,
	}));

	return [...inboundRows, ...returnRows].sort((a, b) => (b.time?.getTime() ?? 0) - (a.time?.getTime() ?? 0));
}

/**
 * 格式化百分比展示文本
 *
 * @param value 百分比数值（0-100）
 *
 * @returns 百分比文本
 */
function formatRate(value: number): string {
	return `${Math.round(value)}%`;
}

export {
	COLUMN_DELIVERY,
	COLUMN_MOVEMENT,
	COLUMN_RETURN,
	DELIVERY_TAG,
	MOVE_SOURCE,
	MOVE_TAG,
	buildMovements,
	buildStatistic,
	formatRate,
	isOnTimeReceived,
	summarizeOrder,
};
