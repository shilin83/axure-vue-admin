<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Menu[], []>(from(liveQuery(async () => buildTree(await db.menus.toArray()))), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.MENU">
		<List :data="data" />
	</Layout>
</template>
