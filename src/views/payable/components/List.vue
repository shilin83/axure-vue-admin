<script setup lang="ts">
import type { PayableProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_PAYABLE, PAYABLE_TAG, payableAccount, payableBalance, payableSource } from "./helpers";

const { data, paymentItems, payments, suppliers } = defineProps<PayableProps>();
const keyword = ref<string>("");
const overdueOnly = ref<boolean>(false);
const writeRef = ref<CommonExpose<Payable>>();
const detailRef = ref<CommonExpose<Payable>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 应付汇总：应付总额、已付、未付、逾期金额与笔数 */
const summary = computed(() => {
	const total = roundAmount(data.reduce((sum, row) => sum + row.amount, 0));
	const paid = roundAmount(data.reduce((sum, row) => sum + row.paidAmount, 0));
	const overdueRows = data.filter((row) => isOverdue(row.dueDate, row.state));

	return {
		total,
		paid,
		remaining: roundAmount(total - paid),
		overdue: roundAmount(overdueRows.reduce((sum, row) => sum + payableBalance(row), 0)),
		overdueCount: overdueRows.length,
	};
});

/** 按单号、供应商、来源订单号过滤，可叠加「仅看逾期」 */
const filteredData = computed<Payable[]>(() => {
	const rows =
		text.value === ""
			? data
			: data.filter((row) =>
					[row.code, row.supplierName, payableSource(row)].some((field) => field.toLowerCase().includes(text.value)),
				);

	if (!overdueOnly.value) return rows;

	return rows.filter((row) => isOverdue(row.dueDate, row.state));
});

const schema: TableSchema[] = [
	{
		field: COLUMN_PAYABLE.KEY.CODE,
		label: COLUMN_PAYABLE.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_PAYABLE.KEY.SUPPLIER,
		label: COLUMN_PAYABLE.LABEL.SUPPLIER,
		minWidth: 200,
	},
	{
		field: COLUMN_PAYABLE.KEY.SOURCE,
		label: COLUMN_PAYABLE.LABEL.SOURCE,
		minWidth: 160,
		formatter: (row: Payable) => payableSource(row),
	},
	{
		field: COLUMN_PAYABLE.KEY.AMOUNT,
		label: COLUMN_PAYABLE.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: Payable) => formatMoney(row.amount),
	},
	{
		field: COLUMN_PAYABLE.KEY.PAID,
		label: COLUMN_PAYABLE.LABEL.PAID,
		minWidth: 130,
		formatter: (row: Payable) => formatMoney(row.paidAmount),
	},
	{
		field: COLUMN_PAYABLE.KEY.REMAINING,
		label: COLUMN_PAYABLE.LABEL.REMAINING,
		minWidth: 130,
		formatter: (row: Payable) => formatMoney(payableBalance(row)),
	},
	{
		field: COLUMN_PAYABLE.KEY.INVOICE,
		label: COLUMN_PAYABLE.LABEL.INVOICE,
		minWidth: 110,
	},
	{
		field: COLUMN_PAYABLE.KEY.ACCOUNT,
		label: COLUMN_PAYABLE.LABEL.ACCOUNT,
		minWidth: 240,
		formatter: (row: Payable) => payableAccount(row),
	},
	{
		field: COLUMN_PAYABLE.KEY.TERM,
		label: COLUMN_PAYABLE.LABEL.TERM,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Payable) => `${row.termDays} 天`,
	},
	{
		field: COLUMN_PAYABLE.KEY.DUE,
		label: COLUMN_PAYABLE.LABEL.DUE,
		minWidth: 130,
		formatter: (row: Payable) => formatDate(row.dueDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_PAYABLE.KEY.STATE,
		label: COLUMN_PAYABLE.LABEL.STATE,
		minWidth: 160,
		formatter: (row: Payable) =>
			h("div", { class: "flex-center-x gap-1" }, [
				h(Tag, { type: PAYABLE_TAG[row.state], content: row.state }),
				...(isOverdue(row.dueDate, row.state) ? [h(Tag, { type: "danger", content: "已逾期" })] : []),
			]),
		filterMethod: (value: PayableState, row: Payable) => row.state === value,
		filters: FINANCE_INFO.PAYABLE.STATE.map((value) => ({ value, text: value })),
	},
	{
		field: COLUMN_PAYABLE.KEY.BILL_DATE,
		label: COLUMN_PAYABLE.LABEL.BILL_DATE,
		minWidth: 130,
		formatter: (row: Payable) => formatDate(row.billDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_PAYABLE.KEY.OPERATOR,
		label: COLUMN_PAYABLE.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];
/**
 * 导出当前筛选的应付账款为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "应付账款",
			sheetName: "应付账款",
			columns: [
				{ header: "应付单号", key: "code", width: 22 },
				{ header: "供应商", key: "supplierName", width: 30 },
				{ header: "应付来源", key: "source", width: 16 },
				{ header: "来源采购订单", key: "orderCode", width: 22 },
				{ header: "应付金额（元）", key: "amount", width: 16 },
				{ header: "已付金额（元）", key: "paidAmount", width: 16 },
				{ header: "未付金额（元）", key: "balance", width: 16 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "发生日", key: "billDate", width: 16 },
				{ header: "到期日", key: "dueDate", width: 16 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				supplierName: row.supplierName,
				source: row.source,
				orderCode: row.orderCode ?? "",
				amount: row.amount,
				paidAmount: row.paidAmount,
				balance: roundAmount(Math.max(0, row.amount - row.paidAmount)),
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
				<Icon icon="mdi:cash-minus" />
				<span>应付账款</span>
			</div>

			<div class="flex-center-x gap-4">
				<ElCheckbox v-model="overdueOnly">仅看逾期</ElCheckbox>
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="单号 / 供应商 / 来源订单号" class="max-w-60" />
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.PAYABLE_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">应付总额</span>
				<span class="text-2xl font-semibold">{{ formatMoney(summary.total) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">已付金额</span>
				<span class="text-2xl font-semibold text-success">{{ formatMoney(summary.paid) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">未付金额</span>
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
						@click="detailRef?.open(row as Payable)"
					/>
				</template>
			</Table>
		</section>
	</div>

	<Write ref="writeRef" :suppliers="suppliers" />
	<Detail ref="detailRef" :payment-items="paymentItems" :payments="payments" />
</template>
