<script setup lang="ts">
import List from "./List.vue";

/** 全部应收账款 */
const data = useObservable<Receivable[], []>(from(liveQuery(async () => await db.receivables.toArray())), {
	initialValue: [],
});

/** 全部收款核销明细：供详情追溯核销记录 */
const receiptItems = useObservable<ReceiptItem[], []>(from(liveQuery(async () => await db.receiptItems.toArray())), {
	initialValue: [],
});

/** 全部收款单：提供核销记录对应的单据号与时间 */
const receipts = useObservable<Receipt[], []>(from(liveQuery(async () => await db.receipts.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.RECEIVABLE">
		<List :data="data" :receipt-items="receiptItems" :receipts="receipts" />
	</Layout>
</template>
