<script setup lang="ts">
import List from "./List.vue";

/** 登录态可能已失效：可空读取并兜底，未登录时由 Layout 统一跳转登录页 */
const supplierId = getAuthNullable()?.supplierId ?? 0;

/** 仅订阅被当前供应商邀约的询价单 */
const data = useObservable(
	from(liveQuery(async () => await db.inquiries.where("supplierIds").equals(supplierId).toArray())),
	{
		initialValue: [] as Inquiry[],
	},
);

/** 仅订阅被邀约询价单的商品行，避免跨供应商询价明细进入页面 */
const items = useObservable<InquiryItem[], []>(
	from(
		liveQuery(async () => {
			const inquiryIds = await db.inquiries.where("supplierIds").equals(supplierId).primaryKeys();

			if (inquiryIds.length === 0) return [];

			return await db.inquiryItems.where("inquiryId").anyOf(inquiryIds).toArray();
		}),
	),
	{
		initialValue: [],
	},
);

const quotes = useObservable<Quote[], []>(
	from(liveQuery(async () => await db.quotes.where("supplierId").equals(supplierId).toArray())),
	{
		initialValue: [],
	},
);
</script>

<template>
	<Layout :active="MENU_KEY.MY_QUOTES">
		<List :data="data" :items="items" :quotes="quotes" :supplierId="supplierId" />
	</Layout>
</template>
