<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Requisition[], []>(from(liveQuery(async () => await db.requisitions.toArray())), {
	initialValue: [],
});

const items = useObservable<RequisitionItem[], []>(
	from(liveQuery(async () => await db.requisitionItems.toArray())),
	{
		initialValue: [],
	},
);

const suppliers = useObservable<Supplier[], []>(from(liveQuery(async () => await db.suppliers.toArray())), {
	initialValue: [],
});

const goods = useObservable<Goods[], []>(from(liveQuery(async () => await db.goods.toArray())), {
	initialValue: [],
});

const skus = useObservable<Sku[], []>(from(liveQuery(async () => await db.skus.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.REQUISITION">
		<List :data="data" :items="items" :suppliers="suppliers" :goods="goods" :skus="skus" />
	</Layout>
</template>
