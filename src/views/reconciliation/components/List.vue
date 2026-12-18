<script setup lang="ts">
import type { ReconciliationProps, ReconciliationRecord } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_RECONCILIATION, RECONCILIATION_DIRECTION, RECONCILIATION_TAG } from "./helpers";

const { receipts, receiptItems, payments, paymentItems } = defineProps<ReconciliationProps>();
const keyword = ref<string>("");
const direction = ref<string>(RECONCILIATION_DIRECTION.ALL);
const range = ref<[Date, Date] | null>(null);

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/**
 * 聚合全部核销记录：应收核销来自收款明细，应付核销来自付款明细，按核销时间倒序
 */
const records = computed<ReconciliationRecord[]>(() => {
	const receivableRecords = receiptItems.map<ReconciliationRecord>((item) => {
		const receipt = receipts.find((row) => row.id === item.receiptId);

		return {
			id: `${RECONCILIATION_DIRECTION.RECEIVABLE}-${item.id}`,
			direction: RECONCILIATION_DIRECTION.RECEIVABLE,
			settleAt: receipt?.receivedAt ?? item.createdAt ?? currentDate(),
			docCode: item.receivableCode,
			party: receipt?.customerName ?? "-",
			billCode: receipt?.code ?? "-",
			amount: item.amount,
			isReversal: item.amount < 0,
			remainingAfter: item.remainingAfter,
			method: receipt?.method ?? "-",
			operatorName: receipt?.operatorName ?? "-",
		};
	});

	const payableRecords = paymentItems.map<ReconciliationRecord>((item) => {
		const payment = payments.find((row) => row.id === item.paymentId);

		return {
			id: `${RECONCILIATION_DIRECTION.PAYABLE}-${item.id}`,
			direction: RECONCILIATION_DIRECTION.PAYABLE,
			settleAt: payment?.paidAt ?? item.createdAt ?? currentDate(),
			docCode: item.payableCode,
			party: payment?.supplierName ?? "-",
			billCode: payment?.code ?? "-",
			amount: item.amount,
			isReversal: item.amount < 0,
			remainingAfter: item.remainingAfter,
			method: payment?.method ?? "-",
			operatorName: payment?.operatorName ?? "-",
		};
	});

	return [...receivableRecords, ...payableRecords].sort(
		(a, b) => dayjs(b.settleAt).valueOf() - dayjs(a.settleAt).valueOf(),
	);
});

/** 对账汇总：核销笔数只计正向核销，金额按含红冲负数的净额统计，负数与正数自然抵消 */
const summary = computed(() => {
	const receivable = records.value.filter((row) => row.direction === RECONCILIATION_DIRECTION.RECEIVABLE);
	const payable = records.value.filter((row) => row.direction === RECONCILIATION_DIRECTION.PAYABLE);

	return {
		count: records.value.filter((row) => !row.isReversal).length,
		total: roundAmount(records.value.reduce((sum, row) => sum + row.amount, 0)),
		receivable: roundAmount(receivable.reduce((sum, row) => sum + row.amount, 0)),
		payable: roundAmount(payable.reduce((sum, row) => sum + row.amount, 0)),
	};
});

/** 按方向、日期范围与关键字过滤对账记录 */
const filteredData = computed<ReconciliationRecord[]>(() => {
	return records.value.filter((row) => {
		if (direction.value !== RECONCILIATION_DIRECTION.ALL && row.direction !== direction.value) return false;

		if (range.value !== null) {
			const day = dayjs(row.settleAt).startOf("day");
			const [start, end] = range.value;

			if (day.isBefore(dayjs(start).startOf("day")) || day.isAfter(dayjs(end).endOf("day"))) return false;
		}

		if (text.value === "") return true;

		return [row.docCode, row.billCode, row.party].some((field) => field.toLowerCase().includes(text.value));
	});
});

const schema: TableSchema[] = [
	{
		field: COLUMN_RECONCILIATION.KEY.DIRECTION,
		label: COLUMN_RECONCILIATION.LABEL.DIRECTION,
		minWidth: 120,
		formatter: (row: ReconciliationRecord) =>
			h(Tag, { type: RECONCILIATION_TAG[row.direction as keyof typeof RECONCILIATION_TAG], content: row.direction }),
	},
	{
		field: COLUMN_RECONCILIATION.KEY.SETTLE_AT,
		label: COLUMN_RECONCILIATION.LABEL.SETTLE_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: ReconciliationRecord) => formatDate(row.settleAt),
	},
	{
		field: COLUMN_RECONCILIATION.KEY.DOC_CODE,
		label: COLUMN_RECONCILIATION.LABEL.DOC_CODE,
		minWidth: 170,
	},
	{
		field: COLUMN_RECONCILIATION.KEY.PARTY,
		label: COLUMN_RECONCILIATION.LABEL.PARTY,
		minWidth: 200,
	},
	{
		field: COLUMN_RECONCILIATION.KEY.BILL_CODE,
		label: COLUMN_RECONCILIATION.LABEL.BILL_CODE,
		minWidth: 170,
	},
	{
		field: COLUMN_RECONCILIATION.KEY.AMOUNT,
		label: COLUMN_RECONCILIATION.LABEL.AMOUNT,
		minWidth: 160,
		formatter: (row: ReconciliationRecord) =>
			h(
				"span",
				{ class: row.isReversal ? "font-semibold text-danger" : "" },
				row.isReversal ? `${formatMoney(row.amount)}（红冲）` : formatMoney(row.amount),
			),
	},
	{
		field: COLUMN_RECONCILIATION.KEY.REMAINING,
		label: COLUMN_RECONCILIATION.LABEL.REMAINING,
		minWidth: 140,
		formatter: (row: ReconciliationRecord) => formatMoney(row.remainingAfter),
	},
	{
		field: COLUMN_RECONCILIATION.KEY.METHOD,
		label: COLUMN_RECONCILIATION.LABEL.METHOD,
		minWidth: 120,
	},
	{
		field: COLUMN_RECONCILIATION.KEY.OPERATOR,
		label: COLUMN_RECONCILIATION.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:file-compare" />
				<span>对账明细</span>
			</div>

			<div class="flex-center-x gap-2">
				<Select
					v-model="direction"
					class="w-36"
					:options="[
						{ value: RECONCILIATION_DIRECTION.ALL, label: RECONCILIATION_DIRECTION.ALL },
						{ value: RECONCILIATION_DIRECTION.RECEIVABLE, label: RECONCILIATION_DIRECTION.RECEIVABLE },
						{ value: RECONCILIATION_DIRECTION.PAYABLE, label: RECONCILIATION_DIRECTION.PAYABLE },
					]"
				/>
				<ElDatePicker
					v-model="range"
					type="daterange"
					start-placeholder="开始日期"
					end-placeholder="结束日期"
					class="w-70"
				/>
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="往来单号 / 收付款单号 / 客户" class="max-w-60" />
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">核销笔数</span>
				<span class="text-2xl font-semibold">{{ summary.count }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">核销总金额</span>
				<span class="text-2xl font-semibold">{{ formatMoney(summary.total) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">应收核销金额</span>
				<span class="text-2xl font-semibold text-success">{{ formatMoney(summary.receivable) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">应付核销金额</span>
				<span class="text-2xl font-semibold text-warning">{{ formatMoney(summary.payable) }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white p-5">
			<Table :schema="schema" :data="filteredData" />
		</section>
	</div>
</template>
