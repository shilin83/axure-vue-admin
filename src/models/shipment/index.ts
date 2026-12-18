/** 发货批次：供应商一次发货的物流凭证，一笔订单可拆分为多个批次 */
interface Shipment extends BaseModel {
	/** 发货批次号，格式 FH{unix}{序号} */
	code: string;
	/** 来源采购订单主键 */
	orderId: number;
	/** 来源采购订单编码快照 */
	orderCode: string;
	/** 供应商主键 */
	supplierId: number;
	/** 供应商名称快照 */
	supplierName: string;
	/** 物流公司 */
	carrier: string;
	/** 运单号 */
	trackingNo: string;
	/** 预计到货日 */
	estimatedArrival: Date | null;
	/** 发货时间 */
	shippedAt: Date;
	/** 备注 */
	remark?: string;
}

/** 发货批次明细：记录本批各 SKU 的发货数量，一个 SKU 一行 */
interface ShipmentItem extends BaseModel {
	/** 所属发货批次主键 */
	shipmentId: number;
	/** 关联订单明细主键 */
	orderItemId: number;
	/** 平台商品 SPU 主键 */
	goodsId: number;
	/** 平台商品 SKU 主键 */
	skuId: number;
	/** 商品名称快照 */
	name: string;
	/** 规格快照 */
	spec: string;
	/** 单位快照 */
	unit: UnitName;
	/** 本批发货数量 */
	quantity: number;
}

/**
 * 初始化发货批次种子：为已发货与已完成订单各生成一张整单发货批次及明细
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initShipment(createdAt: Date, status: boolean): Promise<void> {
	// 已发货与已完成订单均已整单发出，各补一张发货批次用于演示批次追溯
	const orders = await db.purchaseOrders
		.filter((order) => order.state === ORDER_INFO.STATE[2] || order.state === ORDER_INFO.STATE[4])
		.toArray();

	const now = currentDate();
	const unix = dayjs(now).unix();
	let seq = 0;

	for (const order of orders) {
		const items = await db.purchaseOrderItems.where("orderId").equals(order.id).toArray();

		if (items.length === 0) continue;

		seq += 1;
		const code = `FH${unix}${seq}`;

		const shipmentId = await db.shipments.add({
			code,
			orderId: order.id,
			orderCode: order.code,
			supplierId: order.supplierId,
			supplierName: order.supplierName,
			carrier: order.carrier,
			trackingNo: order.trackingNo,
			estimatedArrival: order.estimatedArrival,
			shippedAt: order.shippedAt ?? now,
			remark: "种子整单发货批次",
			status,
			createdAt: order.shippedAt ?? createdAt,
		});

		await db.shipmentItems.bulkAdd(
			items.map((item) => ({
				shipmentId,
				orderItemId: item.id,
				goodsId: item.goodsId,
				skuId: item.skuId,
				name: item.name,
				spec: item.spec,
				unit: item.unit,
				quantity: item.quantity,
				status,
				createdAt: order.shippedAt ?? createdAt,
			})),
		);
	}
}

export type { Shipment, ShipmentItem };
export { initShipment };
