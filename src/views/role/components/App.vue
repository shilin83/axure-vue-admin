<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Role[], []>(from(liveQuery(async () => await db.roles.toArray())), {
	initialValue: [],
});

const menus = useObservable<Menu[], []>(from(liveQuery(async () => buildTree(await db.menus.toArray()))), {
	initialValue: [],
});

const permissions = useObservable<Permission[], []>(
	from(liveQuery(async () => buildTree(await db.permissions.toArray()))),
	{
		initialValue: [],
	},
);
</script>

<template>
	<Layout :active="MENU_KEY.ROLE">
		<List :data="data" :menus="menus" :permissions="permissions" />
	</Layout>
</template>
