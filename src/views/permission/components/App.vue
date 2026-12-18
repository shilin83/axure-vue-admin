<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Permission[], []>(from(liveQuery(async () => buildTree(await db.permissions.toArray()))), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.PERMISSION">
		<List :data="data" />
	</Layout>
</template>
