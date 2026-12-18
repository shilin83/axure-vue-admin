<script setup lang="ts">
import type { ReceivableProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_RECEIVABLE, RECEIVABLE_TAG, receivableBalance, receivableSource } from "./helpers";

const { data, receiptItems, receipts } = defineProps<ReceivableProps>();
const keyword = ref<string>("");
const overdueOnly = ref<boolean>(false);
const writeRef = ref<CommonExpose<Receivable>>();
const detailRef = ref<CommonExpose<Receivable>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 应收汇总：应收总额、已收、未收、逾期金额与笔数 */
const summary = computed(() => {
	const total = roundAmount(data.reduce((sum, row) => sum + row.amount, 0));
	const received = roundAmount(data.reduce((sum, row) => sum + row.receivedAmount, 0));
	const overdueRows = data.filter((row) => isOverdue(row.dueDate, row.state));

	return {
		total,
		received,
		remaining: roundAmount(total - received),
		overdue: roundAmount(overdueRows.reduce((sum, row) => sum + receivableBalance(row), 0)),
		overdueCount: overdueRows.length,
	};
});

/** 按单号、客户、来源单号过滤，可叠加「仅看逾期」 */
const filteredData = computed<Receivable[]>(() => {
	const rows =
		text.value === ""
			? data
			: data.filter((row) =>
					[row.code, row.customerName, receivableSource(row)].some((field) =>
						field.toLowerCase().includes(text.value),
					),
				);

	if (!overdueOnly.value) return rows;

	return rows.filter((row) => isOverdue(row.dueDate, row.state));
});

const schema: TableSchema[] = [
	{
		field: COLUMN_RECEIVABLE.KEY.CODE,
		label: COLUMN_RECEIVABLE.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.CUSTOMER,
		label: COLUMN_RECEIVABLE.LABEL.CUSTOMER,
		minWidth: 180,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.SOURCE,
		label: COLUMN_RECEIVABLE.LABEL.SOURCE,
		minWidth: 160,
		formatter: (row: Receivable) => receivableSource(row),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.AMOUNT,
		label: COLUMN_RECEIVABLE.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: Receivable) => formatMoney(row.amount),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.RECEIVED,
		label: COLUMN_RECEIVABLE.LABEL.RECEIVED,
		minWidth: 130,
		formatter: (row: Receivable) => formatMoney(row.receivedAmount),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.REMAINING,
		label: COLUMN_RECEIVABLE.LABEL.REMAINING,
		minWidth: 130,
		formatter: (row: Receivable) => formatMoney(receivableBalance(row)),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.TERM,
		label: COLUMN_RECEIVABLE.LABEL.TERM,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Receivable) => `${row.termDays} 天`,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.DUE,
		label: COLUMN_RECEIVABLE.LABEL.DUE,
		minWidth: 130,
		formatter: (row: Receivable) => formatDate(row.dueDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.STATE,
		label: COLUMN_RECEIVABLE.LABEL.STATE,
		minWidth: 160,
		formatter: (row: Receivable) =>
			h("div", { class: "flex-center-x gap-1" }, [
				h(Tag, { type: RECEIVABLE_TAG[row.state], content: row.state }),
				...(isOverdue(row.dueDate, row.state) ? [h(Tag, { type: "danger", content: "已逾期" })] : []),
			]),
		filterMethod: (value: ReceivableState, row: Receivable) => row.state === value,
		filters: FINANCE_INFO.RECEIVABLE.STATE.map((value) => ({ value, text: value })),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.BILL_DATE,
		label: COLUMN_RECEIVABLE.LABEL.BILL_DATE,
		minWidth: 130,
		formatter: (row: Receivable) => formatDate(row.billDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.OPERATOR,
		label: COLUMN_RECEIVABLE.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];
/**
 * 导出当前筛选的应收账款为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "应收账款",
			sheetName: "应收账款",
			columns: [
				{ header: "应收单号", key: "code", width: 22 },
				{ header: "客户", key: "customerName", width: 26 },
				{ header: "应收来源", key: "source", width: 16 },
				{ header: "来源出库单", key: "outboundCode", width: 22 },
				{ header: "应收金额（元）", key: "amount", width: 16 },
				{ header: "已收金额（元）", key: "receivedAmount", width: 16 },
				{ header: "未收金额（元）", key: "balance", width: 16 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "发生日", key: "billDate", width: 16 },
				{ header: "到期日", key: "dueDate", width: 16 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				customerName: row.customerName,
				source: row.source,
				outboundCode: row.outboundCode ?? "",
				amount: row.amount,
				receivedAmount: row.receivedAmount,
				balance: roundAmount(Math.max(0, row.amount - row.receivedAmount)),
				state: row.state,
				billDate: formatDate(row.billDate, "YYYY-MM-DD"),
				dueDate: formatDate(row.dueDate, "YYYY-MM-DD"),
			})),
		});
	} catch {
		useMessage().error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:cash-multiple" />
				<span>应收账款</span>
			</div>

			<div class="flex-center-x gap-4">
				<ElCheckbox v-model="overdueOnly">仅看逾期</ElCheckbox>
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="单号 / 客户 / 来源单号" class="max-w-60" />
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.RECEIVABLE_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">应收总额</span>
				<span class="text-2xl font-semibold">{{ formatMoney(summary.total) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">已收金额</span>
				<span class="text-2xl font-semibold text-success">{{ formatMoney(summary.received) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">未收金额</span>
				<span class="text-2xl font-semibold text-primary">{{ formatMoney(summary.remaining) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">逾期金额（{{ summary.overdueCount }} 笔）</span>
				<span class="text-2xl font-semibold text-danger">{{ formatMoney(summary.overdue) }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white p-5">
			<Table :schema="schema" :data="filteredData" :operation-width="140">
				<template #operation="{ row }">
					<Button
						type="success"
						:label="BUTTON_ATTR.DETAIL.TEXT"
						:icon="BUTTON_ATTR.DETAIL.ICON"
						@click="detailRef?.open(row as Receivable)"
					/>
				</template>
			</Table>
		</section>
	</div>

	<Write ref="writeRef" />
	<Detail ref="detailRef" :receipt-items="receiptItems" :receipts="receipts" />
</template>
