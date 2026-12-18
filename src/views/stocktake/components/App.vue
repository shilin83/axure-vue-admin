<script setup lang="ts">
import List from "./List.vue";

/** 全部盘点单 */
const data = useObservable<Stocktake[], []>(from(liveQuery(async () => await db.stocktakes.toArray())), {
	initialValue: [],
});

/** 全部盘点明细 */
const items = useObservable<StocktakeItem[], []>(from(liveQuery(async () => await db.stocktakeItems.toArray())), {
	initialValue: [],
});

/** 全部货架 */
const shelves = useObservable<Shelf[], []>(from(liveQuery(async () => await db.shelves.toArray())), {
	initialValue: [],
});

/** 全部库位 */
const slots = useObservable<ShelfSlot[], []>(from(liveQuery(async () => await db.shelfSlots.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.STOCKTAKE">
		<List :data="data" :items="items" :shelves="shelves" :slots="slots" />
	</Layout>
</template>
