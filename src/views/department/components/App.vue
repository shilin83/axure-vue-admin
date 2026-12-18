<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Department[], []>(from(liveQuery(async () => await db.departments.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.DEPARTMENT">
		<List :data="data" />
	</Layout>
</template>
