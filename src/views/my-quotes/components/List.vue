<script setup lang="tsx" generic="T extends Inquiry">
import type { MyQuotesProps, QuoteWriteExpose } from "./types";

import Write from "./Write.vue";
import {
	COLUMN_MY_QUOTES,
	QUOTE_TAG,
	deriveQuoteState,
	fetchQuoteItems,
	isExpired,
} from "./helpers";

const { data, items, quotes, supplierId } = defineProps<MyQuotesProps>();
const writeRef = ref<QuoteWriteExpose>();

/** 询价单主键 → 本供应商报价单 */
const quoteMap = computed(() => new Map(quotes.map((quote) => [quote.inquiryId, quote])));

const schema = computed<TableSchema[]>(() => [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_MY_QUOTES.KEY.CODE,
		label: COLUMN_MY_QUOTES.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_MY_QUOTES.KEY.TITLE,
		label: COLUMN_MY_QUOTES.LABEL.TITLE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_MY_QUOTES.KEY.DEADLINE,
		label: COLUMN_MY_QUOTES.LABEL.DEADLINE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		sortable: true,
		formatter: (row: T) => formatDate(row.deadline),
	},
	{
		field: COLUMN_MY_QUOTES.KEY.TOTAL,
		label: COLUMN_MY_QUOTES.LABEL.TOTAL,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => {
			const quote = quoteMap.value.get(row.id);

			return quote === undefined ? "-" : `¥${quote.totalAmount.toFixed(2)}`;
		},
	},
	{
		field: COLUMN_MY_QUOTES.KEY.STATE,
		label: COLUMN_MY_QUOTES.LABEL.STATE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => <Tag type={QUOTE_TAG[quoteState(row)]} content={quoteState(row)} />,
		filterMethod: (value: QuoteState, row: T) => quoteState(row) === value,
		filters: Object.values(QUOTE_STATE).map((value) => ({
			value,
			text: value,
		})),
	},
]);

/**
 * 获取某询价单在本供应商下的报价状态
 *
 * @param row 询价单
 *
 * @returns 报价状态
 */
function quoteState(row: T): QuoteState {
	return deriveQuoteState(row, quoteMap.value.get(row.id), supplierId);
}

/**
 * 打开报价弹窗（报价 / 修改报价 / 查看）
 *
 * @param row 询价单
 *
 * @returns 无内容
 */
async function handleWrite(row: T): Promise<void> {
	const quote = quoteMap.value.get(row.id);

	writeRef.value?.open({
		inquiry: row,
		items: items.filter((item) => item.inquiryId === row.id),
		quote,
		quoteItems: quote === undefined ? [] : await fetchQuoteItems(quote.id),
		supplierId,
	});
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="mb-5 flex-center-x gap-2">
			<Icon icon="mdi:file-document-edit-outline" />
			<span class="font-semibold">我的报价</span>
			<span class="text-(sm gray-400)">（仅展示被邀约的询价单）</span>
		</div>

		<Table :schema="schema" :data="data" :operation-width="180">
			<template #operation="{ row }">
				<ElTooltip
					v-if="quoteState(row as T) === QUOTE_STATE[0] && isExpired(row as T)"
					content="已超过报价截止时间，无法报价"
				>
					<span>
						<Button type="primary" label="报价" disabled />
					</span>
				</ElTooltip>
				<Button
					v-else-if="quoteState(row as T) === QUOTE_STATE[0]"
					type="primary"
					icon="mdi:file-document-edit-outline"
					label="报价"
					@click="handleWrite(row as T)"
				/>
				<Button
					v-else-if="quoteState(row as T) === QUOTE_STATE[1] && !isExpired(row as T)"
					type="success"
					icon="mdi:square-edit-outline"
					label="修改报价"
					@click="handleWrite(row as T)"
				/>
				<Button
					v-else
					type="info"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="handleWrite(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Write ref="writeRef" />
</template>
