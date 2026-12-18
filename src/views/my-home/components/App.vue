<script setup lang="ts">
import Dashboard from "./Dashboard.vue";

/** 登录态可能已失效：可空读取并兜底，未登录时由 Layout 统一跳转登录页 */
const auth = getAuthNullable();
const supplierId = auth?.supplierId ?? 0;
const name = auth?.name ?? "";

/** 仅订阅当前供应商的采购订单，保证数据隔离 */
const orders = useObservable<PurchaseOrder[], []>(
	from(liveQuery(async () => await db.purchaseOrders.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅当前供应商订单的明细：先取本供应商订单主键，再按 orderId 精确查询，避免跨供应商数据进入页面 */
const items = useObservable<PurchaseOrderItem[], []>(
	from(
		liveQuery(async () => {
			const orderIds = await db.purchaseOrders.where("supplierId").equals(supplierId).primaryKeys();

			if (orderIds.length === 0) return [];

			return await db.purchaseOrderItems.where("orderId").anyOf(orderIds).toArray();
		}),
	),
	{
		initialValue: [],
	},
);

/** 仅订阅邀约了当前供应商的询价单（supplierIds 为多值索引） */
const inquiries = useObservable<Inquiry[], []>(
	from(liveQuery(async () => await db.inquiries.where("supplierIds").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅当前供应商的报价单 */
const quotes = useObservable<Quote[], []>(
	from(liveQuery(async () => await db.quotes.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅当前供应商的退货单 */
const returns = useObservable<ReturnOrder[], []>(
	from(liveQuery(async () => await db.returnOrders.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅当前供应商的供货商品 */
const goods = useObservable<SupplierGoods[], []>(
	from(liveQuery(async () => await db.supplierGoods.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);
</script>

<template>
	<Layout :active="MENU_KEY.MY_HOME">
		<Dashboard
			:supplierName="name"
			:supplierId="supplierId"
			:orders="orders"
			:items="items"
			:inquiries="inquiries"
			:quotes="quotes"
			:returns="returns"
			:goods="goods"
		/>
	</Layout>
</template>
