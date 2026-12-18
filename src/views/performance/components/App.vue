<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<SupplierPerformance[], []>(from(liveQuery(async () => await db.performances.toArray())), {
	initialValue: [],
});

const suppliers = useObservable<Supplier[], []>(from(liveQuery(async () => await db.suppliers.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.PERFORMANCE">
		<List :data="data" :suppliers="suppliers" />
	</Layout>
</template>
