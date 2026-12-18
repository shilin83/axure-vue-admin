<script setup lang="ts">
import List from "./List.vue";

/** 登录态可能已失效：可空读取并兜底，未登录时由 Layout 统一跳转登录页 */
const auth = getAuthNullable();
const supplierId = auth?.supplierId ?? 0;
const name = auth?.name ?? "";

/** 仅订阅当前供应商的绩效考核记录，保证数据隔离 */
const data = useObservable<SupplierPerformance[], []>(
	from(liveQuery(async () => await db.performances.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);
</script>

<template>
	<Layout :active="MENU_KEY.MY_PERFORMANCE">
		<List :supplierName="name" :data="data" />
	</Layout>
</template>
