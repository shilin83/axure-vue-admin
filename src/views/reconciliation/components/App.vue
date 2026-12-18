<script setup lang="ts">
import List from "./List.vue";

/** 收款单：提供应收核销的收款时间、方式与经办人 */
const receipts = useObservable<Receipt[], []>(from(liveQuery(async () => await db.receipts.toArray())), {
	initialValue: [],
});

/** 收款核销明细：应收核销记录来源 */
const receiptItems = useObservable<ReceiptItem[], []>(from(liveQuery(async () => await db.receiptItems.toArray())), {
	initialValue: [],
});

/** 付款单：提供应付核销的付款时间、方式与经办人 */
const payments = useObservable<Payment[], []>(from(liveQuery(async () => await db.payments.toArray())), {
	initialValue: [],
});

/** 付款核销明细：应付核销记录来源 */
const paymentItems = useObservable<PaymentLine[], []>(from(liveQuery(async () => await db.paymentItems.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.RECONCILIATION">
		<List :receipts="receipts" :receipt-items="receiptItems" :payments="payments" :payment-items="paymentItems" />
	</Layout>
</template>
