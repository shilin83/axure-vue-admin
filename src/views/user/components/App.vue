<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<User[], []>(from(liveQuery(async () => await db.users.toArray())), {
	initialValue: [],
});

const roles = useObservable<Role[], []>(from(liveQuery(async () => await db.roles.toArray())), {
	initialValue: [],
});

const departments = useObservable<Department[], []>(from(liveQuery(async () => await db.departments.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.USER">
		<List :data="data" :roles="roles" :departments="departments" />
	</Layout>
</template>
