<script setup lang="ts">
import type { ReceiptProps } from "./types";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_RECEIPT, receiptStateTag } from "./helpers";

const { data, receiptItems, receivables } = defineProps<ReceiptProps>();
const { error, success } = useMessage();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<Receipt>>();
const detailRef = ref<CommonExpose<Receipt>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 收款汇总：金额含红冲负数按净额统计，笔数只计正常单据，已作废原单不计入 */
const summary = computed(() => {
	return {
		total: roundAmount(data.reduce((sum, row) => sum + row.amount, 0)),
		settled: roundAmount(receiptItems.reduce((sum, row) => sum + row.amount, 0)),
		count: data.filter((row) => row.state === FINANCE_INFO.DOC_STATE[0]).length,
	};
});

/** 按单号、客户过滤收款单 */
const filteredData = computed<Receipt[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) =>
		[row.code, row.customerName].some((field) => field.toLowerCase().includes(text.value)),
	);
});

/**
 * 统计收款单的核销笔数
 *
 * @param receiptId 收款单主键
 *
 * @returns 核销笔数
 */
function lineCount(receiptId: number): number {
	return receiptItems.filter((item) => item.receiptId === receiptId).length;
}

/**
 * 作废收款单：填写作废原因后标记原单并生成红冲单，同时回滚应收已收金额与状态
 *
 * @param row 收款单
 *
 * @returns 无内容
 */
async function handleVoid(row: Receipt): Promise<void> {
	let reason = "";

	try {
		const { value } = await useMessageBox().prompt(
			"作废后该收款单的核销将全部回滚，并生成负向红冲单留痕，请填写作废原因",
			"作废收款单",
			{
				inputPlaceholder: "例如：收款账户录错，需重新登记",
				inputValidator: (value: string) => {
					const text = (value ?? "").trim();

					if (text === "") return "请填写作废原因";
					if (text.length > 200) return "作废原因不能超过 200 字";

					return true;
				},
			},
		);

		reason = value ?? "";
	} catch {
		return;
	}

	const { code, message } = await voidReceipt(row.id, reason);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

const schema: TableSchema[] = [
	{
		field: COLUMN_RECEIPT.KEY.CODE,
		label: COLUMN_RECEIPT.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_RECEIPT.KEY.CUSTOMER,
		label: COLUMN_RECEIPT.LABEL.CUSTOMER,
		minWidth: 200,
	},
	{
		field: COLUMN_RECEIPT.KEY.AMOUNT,
		label: COLUMN_RECEIPT.LABEL.AMOUNT,
		minWidth: 140,
		formatter: (row: Receipt) => formatMoney(row.amount),
	},
	{
		field: COLUMN_RECEIPT.KEY.STATE,
		label: COLUMN_RECEIPT.LABEL.STATE,
		minWidth: 110,
		formatter: (row: Receipt) => receiptStateTag(row),
	},
	{
		field: COLUMN_RECEIPT.KEY.LINES,
		label: COLUMN_RECEIPT.LABEL.LINES,
		minWidth: 110,
		formatter: (row: Receipt) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_RECEIPT.KEY.METHOD,
		label: COLUMN_RECEIPT.LABEL.METHOD,
		minWidth: 120,
	},
	{
		field: COLUMN_RECEIPT.KEY.RECEIVED_AT,
		label: COLUMN_RECEIPT.LABEL.RECEIVED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Receipt) => formatDate(row.receivedAt),
	},
	{
		field: COLUMN_RECEIPT.KEY.OPERATOR,
		label: COLUMN_RECEIPT.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_RECEIPT.KEY.REMARK,
		label: COLUMN_RECEIPT.LABEL.REMARK,
		minWidth: 200,
	},
];
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:cash-plus" />
				<span>实收管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="收款单号 / 客户" class="max-w-60" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.RECEIPT_ADD"
					label="登记收款"
					icon="mdi:cash-plus"
					@click="writeRef?.open()"
				/>
			</div>
		</section>

		<section class="grid-(~ cols-3) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">收款净额（含红冲）</span>
				<span class="text-2xl font-semibold">{{ formatMoney(summary.total) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">核销净额（含红冲）</span>
				<span class="text-2xl font-semibold text-success">{{ formatMoney(summary.settled) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">收款单笔数（不含已作废）</span>
				<span class="text-2xl font-semibold text-primary">{{ summary.count }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white p-5">
			<Table :schema="schema" :data="filteredData" :operation-width="220">
				<template #operation="{ row }">
					<Button
						type="success"
						:label="BUTTON_ATTR.DETAIL.TEXT"
						:icon="BUTTON_ATTR.DETAIL.ICON"
						@click="detailRef?.open(row as Receipt)"
					/>
					<Button
						v-if="row.state === FINANCE_INFO.DOC_STATE[0] && row.reversalOfId === undefined"
						v-perm="PERMISSION_CODE.RECEIPT_VOID"
						type="danger"
						text
						:label="'作废'"
						@click="handleVoid(row as Receipt)"
					/>
				</template>
			</Table>
		</section>
	</div>

	<Write ref="writeRef" :receivables="receivables" />
	<Detail ref="detailRef" :receipt-items="receiptItems" />
</template>
