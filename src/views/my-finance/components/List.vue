<script setup lang="ts">
import type { MyFinanceProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import Detail from "./Detail.vue";
import { COLUMN_MY_PAYABLE, COLUMN_MY_PAYMENT, MY_PAYABLE_TAG, payableOrderCode, payableRemaining } from "./helpers";

const { payables, payments, paymentItems } = defineProps<MyFinanceProps>();
const keyword = ref<string>("");
const overdueOnly = ref<boolean>(false);
const detailRef = ref<CommonExpose<Payable>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 对账汇总：应付总额、已回款、未回款、逾期未回款 */
const summary = computed(() => {
	const total = roundAmount(payables.reduce((sum, row) => sum + row.amount, 0));
	const paid = roundAmount(payables.reduce((sum, row) => sum + row.paidAmount, 0));
	const overdueRows = payables.filter((row) => isOverdue(row.dueDate, row.state));

	return {
		total,
		paid,
		remaining: roundAmount(total - paid),
		overdue: roundAmount(overdueRows.reduce((sum, row) => sum + payableRemaining(row), 0)),
		overdueCount: overdueRows.length,
	};
});

/** 回款汇总：金额按含红冲负数的净额统计，笔数只计正常付款单（已作废原单不计入） */
const paymentSummary = computed(() => ({
	count: payments.filter((row) => row.state === FINANCE_INFO.DOC_STATE[0]).length,
	amount: roundAmount(payments.reduce((sum, row) => sum + row.amount, 0)),
}));

/** 按应付单号、来源订单号过滤，可叠加「仅看逾期」 */
const filteredData = computed<Payable[]>(() => {
	const rows =
		text.value === ""
			? payables
			: payables.filter((row) =>
					[row.code, payableOrderCode(row)].some((field) => field.toLowerCase().includes(text.value)),
				);

	if (!overdueOnly.value) return rows;

	return rows.filter((row) => isOverdue(row.dueDate, row.state));
});

/**
 * 统计付款单的核销笔数
 *
 * @param paymentId 付款单主键
 *
 * @returns 核销笔数
 */
function lineCount(paymentId: number): number {
	return paymentItems.filter((item) => item.paymentId === paymentId).length;
}

const payableSchema: TableSchema[] = [
	{
		field: COLUMN_MY_PAYABLE.KEY.CODE,
		label: COLUMN_MY_PAYABLE.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.SOURCE,
		label: COLUMN_MY_PAYABLE.LABEL.SOURCE,
		minWidth: 160,
		formatter: (row: Payable) => payableOrderCode(row),
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.AMOUNT,
		label: COLUMN_MY_PAYABLE.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: Payable) => formatMoney(row.amount),
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.PAID,
		label: COLUMN_MY_PAYABLE.LABEL.PAID,
		minWidth: 130,
		formatter: (row: Payable) => formatMoney(row.paidAmount),
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.REMAINING,
		label: COLUMN_MY_PAYABLE.LABEL.REMAINING,
		minWidth: 130,
		formatter: (row: Payable) => formatMoney(payableRemaining(row)),
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.TERM,
		label: COLUMN_MY_PAYABLE.LABEL.TERM,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Payable) => `${row.termDays} 天`,
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.DUE,
		label: COLUMN_MY_PAYABLE.LABEL.DUE,
		minWidth: 130,
		formatter: (row: Payable) => formatDate(row.dueDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.STATE,
		label: COLUMN_MY_PAYABLE.LABEL.STATE,
		minWidth: 160,
		formatter: (row: Payable) =>
			h("div", { class: "flex-center-x gap-1" }, [
				h(Tag, { type: MY_PAYABLE_TAG[row.state], content: row.state }),
				...(isOverdue(row.dueDate, row.state) ? [h(Tag, { type: "danger", content: "已逾期" })] : []),
			]),
		filterMethod: (value: PayableState, row: Payable) => row.state === value,
		filters: FINANCE_INFO.PAYABLE.STATE.map((value) => ({ value, text: value })),
	},
	{
		field: COLUMN_MY_PAYABLE.KEY.BILL_DATE,
		label: COLUMN_MY_PAYABLE.LABEL.BILL_DATE,
		minWidth: 130,
		formatter: (row: Payable) => formatDate(row.billDate, "YYYY-MM-DD"),
	},
];

const paymentSchema: TableSchema[] = [
	{
		field: COLUMN_MY_PAYMENT.KEY.CODE,
		label: COLUMN_MY_PAYMENT.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_MY_PAYMENT.KEY.AMOUNT,
		label: COLUMN_MY_PAYMENT.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: Payment) => formatMoney(row.amount),
	},
	{
		field: COLUMN_MY_PAYMENT.KEY.LINES,
		label: COLUMN_MY_PAYMENT.LABEL.LINES,
		minWidth: 110,
		formatter: (row: Payment) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_MY_PAYMENT.KEY.METHOD,
		label: COLUMN_MY_PAYMENT.LABEL.METHOD,
		minWidth: 120,
	},
	{
		field: COLUMN_MY_PAYMENT.KEY.PAID_AT,
		label: COLUMN_MY_PAYMENT.LABEL.PAID_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Payment) => formatDate(row.paidAt),
	},
	{
		field: COLUMN_MY_PAYMENT.KEY.ACCOUNT,
		label: COLUMN_MY_PAYMENT.LABEL.ACCOUNT,
		minWidth: 220,
		formatter: (row: Payment) => row.account || "-",
	},
	{
		field: COLUMN_MY_PAYMENT.KEY.REMARK,
		label: COLUMN_MY_PAYMENT.LABEL.REMARK,
		minWidth: 200,
		formatter: (row: Payment) => row.remark || "-",
	},
];
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:file-compare" />
				<span>财务对账（平台应付给本供应商的货款与回款明细）</span>
			</div>

			<div class="flex-center-x gap-4">
				<ElCheckbox v-model="overdueOnly">仅看逾期</ElCheckbox>
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="应付单号 / 来源订单号" class="max-w-60" />
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">应付总额</span>
				<span class="text-2xl font-semibold">{{ formatMoney(summary.total) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">已回款</span>
				<span class="text-2xl font-semibold text-success">{{ formatMoney(summary.paid) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">未回款</span>
				<span class="text-2xl font-semibold text-primary">{{ formatMoney(summary.remaining) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">逾期未回款（{{ summary.overdueCount }} 笔）</span>
				<span class="text-2xl font-semibold text-danger">{{ formatMoney(summary.overdue) }}</span>
			</div>
		</section>

		<section class="flex-y gap-3 rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:file-document-outline" />
				<span class="font-semibold">应付对账单（{{ filteredData.length }}）</span>
				<span class="text-sm text-gray-400">金额口径与平台财务一致，按「实收数量 × 采购单价」挂账</span>
			</div>

			<Table :schema="payableSchema" :data="filteredData" :operation-width="140">
				<template #operation="{ row }">
					<Button
						type="success"
						:label="BUTTON_ATTR.DETAIL.TEXT"
						:icon="BUTTON_ATTR.DETAIL.ICON"
						@click="detailRef?.open(row as Payable)"
					/>
				</template>
			</Table>
		</section>

		<section class="flex-y gap-3 rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:cash-check" />
				<span class="font-semibold">回款记录（{{ paymentSummary.count }} 笔 / {{ formatMoney(paymentSummary.amount) }}）</span>
				<span class="text-sm text-gray-400">由平台财务登记付款单后同步展示，不可编辑</span>
			</div>

			<Table :schema="paymentSchema" :data="payments" />
		</section>
	</div>

	<Detail ref="detailRef" :payment-items="paymentItems" :payments="payments" />
</template>
