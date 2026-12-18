<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Goods[], []>(from(liveQuery(async () => await db.goods.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.GOODS">
		<List :data="data" />
	</Layout>
</template>
