<script setup lang="ts">
import type { SkuOption } from "./types";

import List from "./List.vue";

/** 销售订单列表：底层表增删改时自动同步 */
const data = useObservable<SalesOrder[], []>(from(liveQuery(() => db.salesOrders.orderBy("id").toArray())), {
	initialValue: [],
});
/** 全部订单明细：列表行内统计与详情展示共用 */
const items = useObservable<SalesOrderItem[], []>(from(liveQuery(() => db.salesOrderItems.toArray())), {
	initialValue: [],
});
/** 客户列表：筛选与下单选择共用 */
const customers = useObservable<Customer[], []>(from(liveQuery(() => db.customers.orderBy("id").toArray())), {
	initialValue: [],
});
/** SKU 与商品：聚合为选品选项，选中后带出商品快照与销售价 */
const skus = useObservable<Sku[], []>(from(liveQuery(() => db.skus.toArray())), {
	initialValue: [],
});
const goodsList = useObservable<Goods[], []>(from(liveQuery(() => db.goods.toArray())), {
	initialValue: [],
});

/** 选品选项：SKU 关联商品名称，按商品名排序便于查找 */
const skuOptions = computed<SkuOption[]>(() => {
	const goodsMap = new Map(goodsList.value.map((goods) => [goods.id, goods]));

	return skus.value
		.map((sku) => ({
			skuId: sku.id,
			goodsId: sku.goodsId,
			name: goodsMap.get(sku.goodsId)?.name ?? "",
			spec: sku.spec,
			unit: sku.unit,
			salePrice: sku.salePrice,
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
});
</script>

<template>
	<Layout :active="MENU_KEY.SALES_ORDER">
		<List :data="data" :items="items" :customers="customers" :sku-options="skuOptions" />
	</Layout>
</template>
