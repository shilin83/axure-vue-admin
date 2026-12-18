<script setup lang="ts">
import List from "./List.vue";

/** 全部退货单：由收货短收差异自动生成，或由采购人员登记到货退回 */
const data = useObservable<ReturnOrder[], []>(from(liveQuery(async () => await db.returnOrders.toArray())), {
	initialValue: [],
});

/** 全部采购订单：登记到货退回时选择来源订单（仅已收货/已完成可选）。
 *  注意：purchaseOrders 无 createdAt 索引，不可用 orderBy("createdAt")，否则查询会静默失败；
 *  与 order 模块保持一致用 toArray()，再在写入端按创建时间倒序排列。 */
const orders = useObservable<PurchaseOrder[], []>(from(liveQuery(async () => await db.purchaseOrders.toArray())), {
	initialValue: [],
});

/** 全部入库明细：用于计算各 SKU 可退数量 = 已入库 - 已退 */
const stockIns = useObservable<StockIn[], []>(
	from(liveQuery(async () => await db.stockIns.toArray())),
	{ initialValue: [] },
);
</script>

<template>
	<Layout :active="MENU_KEY.RETURN">
		<List :data="data" :orders="orders" :stockIns="stockIns" />
	</Layout>
</template>
