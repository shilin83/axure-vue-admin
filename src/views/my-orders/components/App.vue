<script setup lang="ts">
import List from "./List.vue";

/** 登录态可能已失效：可空读取并兜底，未登录时由 Layout 统一跳转登录页 */
const supplierId = getAuthNullable()?.supplierId ?? 0;

/** 仅订阅当前供应商的采购订单，保证数据隔离 */
const data = useObservable<PurchaseOrder[], []>(
	from(liveQuery(async () => await db.purchaseOrders.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅当前供应商订单的明细：先取本供应商订单主键，再按 orderId 精确查询 */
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
</script>

<template>
	<Layout :active="MENU_KEY.MY_ORDERS">
		<List :data="data" :items="items" :supplierId="supplierId" />
	</Layout>
</template>
