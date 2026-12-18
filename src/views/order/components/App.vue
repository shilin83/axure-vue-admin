<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<PurchaseOrder[], []>(from(liveQuery(async () => await db.purchaseOrders.toArray())), {
	initialValue: [],
});

const items = useObservable<PurchaseOrderItem[], []>(
	from(liveQuery(async () => await db.purchaseOrderItems.toArray())),
	{
		initialValue: [],
	},
);

const suppliers = useObservable<Supplier[], []>(from(liveQuery(async () => await db.suppliers.toArray())), {
	initialValue: [],
});

const stockIns = useObservable<StockIn[], []>(from(liveQuery(async () => await db.stockIns.toArray())), {
	initialValue: [],
});

const returnOrders = useObservable<ReturnOrder[], []>(from(liveQuery(async () => await db.returnOrders.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.ORDER">
		<List :data="data" :items="items" :suppliers="suppliers" :stockIns="stockIns" :returnOrders="returnOrders" />
	</Layout>
</template>
