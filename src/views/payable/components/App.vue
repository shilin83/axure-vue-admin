<script setup lang="ts">
import List from "./List.vue";

/** 全部应付账款 */
const data = useObservable<Payable[], []>(from(liveQuery(async () => await db.payables.toArray())), {
	initialValue: [],
});

/** 全部付款核销明细：供详情追溯核销记录 */
const paymentItems = useObservable<PaymentLine[], []>(from(liveQuery(async () => await db.paymentItems.toArray())), {
	initialValue: [],
});

/** 全部付款单：提供核销记录对应的单据号与付款时间 */
const payments = useObservable<Payment[], []>(from(liveQuery(async () => await db.payments.toArray())), {
	initialValue: [],
});

/** 供应商档案：手工补录应付时选择供应商并带出账期 */
const suppliers = useObservable<Supplier[], []>(from(liveQuery(async () => await db.suppliers.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.PAYABLE">
		<List :data="data" :payment-items="paymentItems" :payments="payments" :suppliers="suppliers" />
	</Layout>
</template>
