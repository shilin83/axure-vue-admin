<script setup lang="ts">
import List from "./List.vue";

/** 全部出库单 */
const data = useObservable<Outbound[], []>(from(liveQuery(async () => await db.outbounds.toArray())), {
	initialValue: [],
});

/** 全部出库明细 */
const items = useObservable<OutboundItem[], []>(from(liveQuery(async () => await db.outboundItems.toArray())), {
	initialValue: [],
});

/** 货架库位：提供可出库数量与商品快照 */
const slots = useObservable<ShelfSlot[], []>(from(liveQuery(async () => await db.shelfSlots.toArray())), {
	initialValue: [],
});

/** 客户主档：销售出库选择出库客户 */
const customers = useObservable<Customer[], []>(from(liveQuery(async () => await db.customers.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.OUTBOUND">
		<List :data="data" :items="items" :slots="slots" :customers="customers" />
	</Layout>
</template>
