<script setup lang="ts">
import List from "./List.vue";

/** 销售退货单：底层表增删改时自动同步 */
const data = useObservable<SalesReturn[], []>(from(liveQuery(() => db.salesReturns.orderBy("id").toArray())), {
	initialValue: [],
});
/** 全部退货明细：列表行内统计与确认弹窗共用 */
const items = useObservable<SalesReturnItem[], []>(from(liveQuery(() => db.salesReturnItems.toArray())), {
	initialValue: [],
});
/** 全部销售订单：登记退货时选择已完成订单 */
const orders = useObservable<SalesOrder[], []>(from(liveQuery(() => db.salesOrders.orderBy("id").toArray())), {
	initialValue: [],
});
/** 全部库位：选择回库库位 */
const slots = useObservable<ShelfSlot[], []>(from(liveQuery(() => db.shelfSlots.toArray())), {
	initialValue: [],
});
/** 全部应收单：确认弹窗预览冲减与线下退款结果 */
const receivables = useObservable<Receivable[], []>(from(liveQuery(() => db.receivables.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.SALES_RETURN">
		<List :data="data" :items="items" :orders="orders" :slots="slots" :receivables="receivables" />
	</Layout>
</template>
