<script setup lang="ts">
import List from "./List.vue";

/** 登录态可能已失效：可空读取并兜底，未登录时由 Layout 统一跳转登录页 */
const supplierId = getAuthNullable()?.supplierId ?? 0;

/** 仅订阅当前供应商的应付账款：平台应付给本供应商的货款 */
const payables = useObservable<Payable[], []>(
	from(liveQuery(async () => await db.payables.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅当前供应商的付款单：平台登记的回款记录 */
const payments = useObservable<Payment[], []>(
	from(liveQuery(async () => await db.payments.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);

/** 仅订阅本供应商付款单的核销明细：先取付款单主键，再按 paymentId 精确查询 */
const paymentItems = useObservable<PaymentLine[], []>(
	from(
		liveQuery(async () => {
			const paymentIds = await db.payments.where("supplierId").equals(supplierId).primaryKeys();

			if (paymentIds.length === 0) return [];

			return await db.paymentItems.where("paymentId").anyOf(paymentIds).toArray();
		}),
	),
	{
		initialValue: [],
	},
);
</script>

<template>
	<Layout :active="MENU_KEY.MY_FINANCE">
		<List :payables="payables" :payments="payments" :payment-items="paymentItems" />
	</Layout>
</template>
