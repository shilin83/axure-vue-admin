<script setup lang="ts">
import List from "./List.vue";

/** 全部货架 */
const shelves = useObservable<Shelf[], []>(from(liveQuery(async () => await db.shelves.toArray())), {
	initialValue: [],
});

/** 全部库位 */
const slots = useObservable<ShelfSlot[], []>(from(liveQuery(async () => await db.shelfSlots.toArray())), {
	initialValue: [],
});

/** 平台库存：决定哪些 SKU 可上架 */
const inventories = useObservable<Inventory[], []>(from(liveQuery(async () => await db.inventories.toArray())), {
	initialValue: [],
});

/** 平台商品：提供 SPU 分类口径 */
const goods = useObservable<Goods[], []>(from(liveQuery(async () => await db.goods.toArray())), {
	initialValue: [],
});

/** 商品 SKU：提供规格与单位快照 */
const skus = useObservable<Sku[], []>(from(liveQuery(async () => await db.skus.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.SHELF">
		<List :shelves="shelves" :slots="slots" :inventories="inventories" :goods="goods" :skus="skus" />
	</Layout>
</template>
