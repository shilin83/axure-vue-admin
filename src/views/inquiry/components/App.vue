<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Inquiry[], []>(from(liveQuery(async () => await db.inquiries.toArray())), {
	initialValue: [],
});

const items = useObservable<InquiryItem[], []>(from(liveQuery(async () => await db.inquiryItems.toArray())), {
	initialValue: [],
});

const quotes = useObservable<Quote[], []>(from(liveQuery(async () => await db.quotes.toArray())), {
	initialValue: [],
});

const quoteItems = useObservable<QuoteItem[], []>(from(liveQuery(async () => await db.quoteItems.toArray())), {
	initialValue: [],
});

const suppliers = useObservable<Supplier[], []>(from(liveQuery(async () => await db.suppliers.toArray())), {
	initialValue: [],
});

const goods = useObservable<Goods[], []>(from(liveQuery(async () => await db.goods.toArray())), {
	initialValue: [],
});

const skus = useObservable<Sku[], []>(from(liveQuery(async () => await db.skus.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.INQUIRY">
		<List
			:data="data"
			:items="items"
			:quotes="quotes"
			:quoteItems="quoteItems"
			:suppliers="suppliers"
			:goods="goods"
			:skus="skus"
		/>
	</Layout>
</template>
