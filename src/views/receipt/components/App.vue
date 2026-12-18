<script setup lang="ts">
import List from "./List.vue";

/** 全部收款单 */
const data = useObservable<Receipt[], []>(from(liveQuery(async () => await db.receipts.toArray())), {
	initialValue: [],
});

/** 全部收款核销明细 */
const receiptItems = useObservable<ReceiptItem[], []>(from(liveQuery(async () => await db.receiptItems.toArray())), {
	initialValue: [],
});

/** 全部应收账款：登记收款时按客户筛选未收余额大于 0 的单据 */
const receivables = useObservable<Receivable[], []>(from(liveQuery(async () => await db.receivables.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.RECEIPT">
		<List :data="data" :receipt-items="receiptItems" :receivables="receivables" />
	</Layout>
</template>
