<script setup lang="ts">
import List from "./List.vue";

/** 客户列表：底层 customers 表增删改时自动同步 */
const data = useObservable<Customer[], []>(from(liveQuery(() => db.customers.orderBy("id").toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.CUSTOMER">
		<List :data="data" />
	</Layout>
</template>
