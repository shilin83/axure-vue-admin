/** 报价截止提醒阈值（小时）：截止时间在该范围内视为「即将截止」 */
const URGENT_DEADLINE_HOURS = 48;

/** 待办卡片配色 */
const TODO_TAG = {
	PENDING_QUOTE: "warning",
	PENDING_CONFIRM: "primary",
	PENDING_SHIP: "success",
} as const;

/** 订单状态标签配色：统一取自全局常量，避免各端重复维护导致新增状态漏补 */
const ORDER_TAG = ORDER_STATE_TAG;

/**
 * 计算待报价询价单：邀约含本供应商、状态为待报价、尚未提交报价且未过截止时间
 *
 * @param inquiries 全部询价单
 * @param quotes 当前供应商的报价单
 * @param supplierId 当前登录供应商主键
 *
 * @returns 按截止时间升序排列的待报价询价单
 */
function getPendingInquiries(inquiries: Inquiry[], quotes: Quote[], supplierId: number): Inquiry[] {
	const quotedIds = new Set(quotes.map((quote) => quote.inquiryId));

	return inquiries
		.filter(
			(inquiry) =>
				inquiry.state === INQUIRY_INFO.STATE[0] &&
				inquiry.supplierIds.includes(supplierId) &&
				!quotedIds.has(inquiry.id) &&
				dayjs(inquiry.deadline).isAfter(dayjs()),
		)
		.sort((a, b) => a.deadline.getTime() - b.deadline.getTime());
}

/**
 * 判断报价是否即将截止
 *
 * @param inquiry 询价单
 *
 * @returns 截止时间在阈值内返回 true
 */
function isUrgentDeadline(inquiry: Inquiry): boolean {
	return dayjs(inquiry.deadline).diff(dayjs(), "hour") <= URGENT_DEADLINE_HOURS;
}

/**
 * 按状态拆分订单待办
 *
 * @param orders 当前供应商的采购订单
 *
 * @returns 待确认、待发货、已发货在途三组订单
 */
function groupOrders(orders: PurchaseOrder[]): {
	pendingConfirm: PurchaseOrder[];
	pendingShip: PurchaseOrder[];
	inTransit: PurchaseOrder[];
} {
	return {
		pendingConfirm: orders.filter((order) => order.state === ORDER_INFO.STATE[0]),
		pendingShip: orders.filter((order) => order.state === ORDER_INFO.STATE[1]),
		// 在途 = 已发货 / 部分发货 / 部分收货：供应商已发货（含分批）但平台尚未全部收货
		inTransit: orders.filter(
			(order) =>
				order.state === ORDER_INFO.STATE[2] || order.state === ORDER_INFO.STATE[8] || order.state === ORDER_INFO.STATE[6],
		),
	};
}

/**
 * 筛选本月退货单（收货差异产生）
 *
 * @param returns 当前供应商的退货单
 *
 * @returns 本月退货单列表
 */
function getMonthlyReturns(returns: ReturnOrder[]): ReturnOrder[] {
	return returns.filter((row) => row.createdAt !== undefined && dayjs(row.createdAt).isSame(dayjs(), "month"));
}

/**
 * 筛选库存预警商品：可供库存不大于起订量（含零库存）
 *
 * @param goods 当前供应商的供货商品
 *
 * @returns 预警商品列表，按可供库存升序
 */
function getStockWarnings(goods: SupplierGoods[]): SupplierGoods[] {
	return goods
		.filter((row) => row.stock <= row.minOrder)
		.sort((a, b) => a.stock - b.stock);
}

/**
 * 统计本月中标金额：以中标询价单的中标总额为准，按报价时间归属月份
 *
 * @param inquiries 全部询价单
 * @param quotes 当前供应商的报价单
 * @param supplierId 当前登录供应商主键
 *
 * @returns 本月中标金额合计（元）
 */
function getMonthlyAwardAmount(
	inquiries: Inquiry[],
	quotes: Quote[],
	supplierId: number,
): number {
	const awardMap = new Map(
		inquiries
			.filter((inquiry) => inquiry.awardSupplierId === supplierId)
			.map((inquiry) => [inquiry.id, inquiry.awardAmount ?? 0]),
	);

	return quotes.reduce((sum, quote) => {
		if (!dayjs(quote.quotedAt).isSame(dayjs(), "month")) return sum;

		return sum + (awardMap.get(quote.inquiryId) ?? 0);
	}, 0);
}

/**
 * 判断在途订单是否超过预计到货日
 *
 * @param order 采购订单
 *
 * @returns 已超期返回 true
 */
function isOverdueArrival(order: PurchaseOrder): boolean {
	return order.estimatedArrival !== null && dayjs(order.estimatedArrival).isBefore(dayjs(), "day");
}

/**
 * 统计订单商品行数
 *
 * @param items 全部采购订单明细
 * @param orderId 采购订单主键
 *
 * @returns 该订单的商品行数
 */
function countOrderItems(items: PurchaseOrderItem[], orderId: number): number {
	return items.filter((item) => item.orderId === orderId).length;
}

export {
	ORDER_TAG,
	TODO_TAG,
	countOrderItems,
	getMonthlyAwardAmount,
	getMonthlyReturns,
	getPendingInquiries,
	getStockWarnings,
	groupOrders,
	isOverdueArrival,
	isUrgentDeadline,
};
