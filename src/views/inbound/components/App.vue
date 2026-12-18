<script setup lang="ts">
import List from "./List.vue";

/** 全部入库单 */
const data = useObservable<Inbound[], []>(from(liveQuery(async () => await db.inbounds.toArray())), {
	initialValue: [],
});

/** 全部入库明细 */
const items = useObservable<StockIn[], []>(from(liveQuery(async () => await db.stockIns.toArray())), {
	initialValue: [],
});

/** 采购退货单：收货差异产生，只读展示 */
const returnOrders = useObservable<ReturnOrder[], []>(
	from(liveQuery(async () => await db.returnOrders.toArray())),
	{
		initialValue: [],
	},
);

/** 全部货架：决定哪些库位可用于入库 */
const shelves = useObservable<Shelf[], []>(from(liveQuery(async () => await db.shelves.toArray())), {
	initialValue: [],
});

/** 全部库位 */
const slots = useObservable<ShelfSlot[], []>(from(liveQuery(async () => await db.shelfSlots.toArray())), {
	initialValue: [],
});

/** 平台商品：提供 SPU 分类口径 */
const goods = useObservable<Goods[], []>(from(liveQuery(async () => await db.goods.toArray())), {
	initialValue: [],
});

/** 商品 SKU */
const skus = useObservable<Sku[], []>(from(liveQuery(async () => await db.skus.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.INBOUND">
		<List
			:data="data"
			:items="items"
			:returnOrders="returnOrders"
			:shelves="shelves"
			:slots="slots"
			:goods="goods"
			:skus="skus"
		/>
	</Layout>
</template>
