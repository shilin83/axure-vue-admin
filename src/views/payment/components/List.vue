<script setup lang="ts">
import type { PaymentProps } from "./types";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_PAYMENT, paymentStateTag } from "./helpers";

const { data, paymentItems, payables } = defineProps<PaymentProps>();
const { error, success } = useMessage();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<Payment>>();
const detailRef = ref<CommonExpose<Payment>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 付款汇总：金额含红冲负数按净额统计，笔数只计正常单据，已作废原单不计入 */
const summary = computed(() => {
	return {
		total: roundAmount(data.reduce((sum, row) => sum + row.amount, 0)),
		settled: roundAmount(paymentItems.reduce((sum, row) => sum + row.amount, 0)),
		count: data.filter((row) => row.state === FINANCE_INFO.DOC_STATE[0]).length,
	};
});

/** 按单号、供应商过滤付款单 */
const filteredData = computed<Payment[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) =>
		[row.code, row.supplierName].some((field) => field.toLowerCase().includes(text.value)),
	);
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

/**
 * 作废付款单：填写作废原因后标记原单并生成红冲单，同时回滚应付已付金额与状态
 *
 * @param row 付款单
 *
 * @returns 无内容
 */
async function handleVoid(row: Payment): Promise<void> {
	let reason = "";

	try {
		const { value } = await useMessageBox().prompt(
			"作废后该付款单的核销将全部回滚，并生成负向红冲单留痕，请填写作废原因",
			"作废付款单",
			{
				inputPlaceholder: "例如：重复付款，需退回款项",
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

	const { code, message } = await voidPayment(row.id, reason);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

const schema: TableSchema[] = [
	{
		field: COLUMN_PAYMENT.KEY.CODE,
		label: COLUMN_PAYMENT.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_PAYMENT.KEY.SUPPLIER,
		label: COLUMN_PAYMENT.LABEL.SUPPLIER,
		minWidth: 200,
	},
	{
		field: COLUMN_PAYMENT.KEY.AMOUNT,
		label: COLUMN_PAYMENT.LABEL.AMOUNT,
		minWidth: 140,
		formatter: (row: Payment) => formatMoney(row.amount),
	},
	{
		field: COLUMN_PAYMENT.KEY.STATE,
		label: COLUMN_PAYMENT.LABEL.STATE,
		minWidth: 110,
		formatter: (row: Payment) => paymentStateTag(row),
	},
	{
		field: COLUMN_PAYMENT.KEY.LINES,
		label: COLUMN_PAYMENT.LABEL.LINES,
		minWidth: 110,
		formatter: (row: Payment) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_PAYMENT.KEY.METHOD,
		label: COLUMN_PAYMENT.LABEL.METHOD,
		minWidth: 120,
	},
	{
		field: COLUMN_PAYMENT.KEY.PAID_AT,
		label: COLUMN_PAYMENT.LABEL.PAID_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Payment) => formatDate(row.paidAt),
	},
	{
		field: COLUMN_PAYMENT.KEY.OPERATOR,
		label: COLUMN_PAYMENT.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_PAYMENT.KEY.REMARK,
		label: COLUMN_PAYMENT.LABEL.REMARK,
		minWidth: 200,
	},
];
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:cash-minus" />
				<span>实付管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="付款单号 / 供应商" class="max-w-60" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.PAYMENT_ADD"
					label="登记付款"
					icon="mdi:cash-minus"
					@click="writeRef?.open()"
				/>
			</div>
		</section>

		<section class="grid-(~ cols-3) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">付款净额（含红冲）</span>
				<span class="text-2xl font-semibold">{{ formatMoney(summary.total) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">核销净额（含红冲）</span>
				<span class="text-2xl font-semibold text-success">{{ formatMoney(summary.settled) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">付款单笔数（不含已作废）</span>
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
						@click="detailRef?.open(row as Payment)"
					/>
					<Button
						v-if="row.state === FINANCE_INFO.DOC_STATE[0] && row.reversalOfId === undefined"
						v-perm="PERMISSION_CODE.PAYMENT_VOID"
						type="danger"
						text
						:label="'作废'"
						@click="handleVoid(row as Payment)"
					/>
				</template>
			</Table>
		</section>
	</div>

	<Write ref="writeRef" :payables="payables" />
	<Detail ref="detailRef" :payment-items="paymentItems" />
</template>
