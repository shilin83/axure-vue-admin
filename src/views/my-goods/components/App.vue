<script setup lang="ts">
import List from "./List.vue";

/** 登录态可能已失效：可空读取并兜底，未登录时由 Layout 统一跳转登录页 */
const supplierId = getAuthNullable()?.supplierId ?? 0;

const data = useObservable(
	from(liveQuery(async () => await db.supplierGoods.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [] as SupplierGoods[],
	},
);
</script>

<template>
	<Layout :active="MENU_KEY.MY_GOODS">
		<List :data="data" :supplierId="supplierId" />
	</Layout>
</template>
