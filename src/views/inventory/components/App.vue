<script setup lang="ts">
import List from "./List.vue";

/** 平台库存台账 */
const inventories = useObservable<Inventory[], []>(from(liveQuery(async () => await db.inventories.toArray())), {
	initialValue: [],
});

/** 货架库位：用于在库存列表展示每个 SKU 的所在库位 */
const slots = useObservable<ShelfSlot[], []>(from(liveQuery(async () => await db.shelfSlots.toArray())), {
	initialValue: [],
});

/** 入库明细：用于计算每个 SKU 的最近到期日 */
const stockIns = useObservable<StockIn[], []>(from(liveQuery(async () => await db.stockIns.toArray())), {
	initialValue: [],
});

/** 入库单：用于过滤尚未入库的批次明细 */
const inbounds = useObservable<Inbound[], []>(from(liveQuery(async () => await db.inbounds.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.INVENTORY">
		<List :inventories="inventories" :slots="slots" :stock-ins="stockIns" :inbounds="inbounds" />
	</Layout>
</template>
