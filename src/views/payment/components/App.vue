<script setup lang="ts">
import List from "./List.vue";

/** 全部付款单 */
const data = useObservable<Payment[], []>(from(liveQuery(async () => await db.payments.toArray())), {
	initialValue: [],
});

/** 全部付款核销明细 */
const paymentItems = useObservable<PaymentLine[], []>(from(liveQuery(async () => await db.paymentItems.toArray())), {
	initialValue: [],
});

/** 全部应付账款：登记付款时按供应商筛选未付余额大于 0 的单据 */
const payables = useObservable<Payable[], []>(from(liveQuery(async () => await db.payables.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.PAYMENT">
		<List :data="data" :payment-items="paymentItems" :payables="payables" />
	</Layout>
</template>
