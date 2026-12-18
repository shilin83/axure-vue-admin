<script setup lang="ts">
import type { PayableDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_PAYABLE, PAYABLE_TAG, payableAccount, payableBalance, payableSource } from "./helpers";

const { paymentItems, payments } = defineProps<PayableDetailProps>();
const showDialog = ref<boolean>(false);
const payable = ref<Payable>();

/** 当前应付单的核销记录 */
const settleRecords = computed<PaymentLine[]>(() => {
	if (payable.value === undefined) return [];

	return paymentItems.filter((item) => item.payableId === payable.value?.id);
});

/** 应付单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_PAYABLE.KEY.CODE,
		label: COLUMN_PAYABLE.LABEL.CODE,
	},
	{
		field: COLUMN_PAYABLE.KEY.SUPPLIER,
		label: COLUMN_PAYABLE.LABEL.SUPPLIER,
	},
	{
		field: COLUMN_PAYABLE.KEY.SOURCE,
		label: COLUMN_PAYABLE.LABEL.SOURCE,
		formatter: (data: Payable) => payableSource(data),
	},
	{
		field: COLUMN_PAYABLE.KEY.STATE,
		label: COLUMN_PAYABLE.LABEL.STATE,
		formatter: (data: Payable) => h(Tag, { type: PAYABLE_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_PAYABLE.KEY.AMOUNT,
		label: COLUMN_PAYABLE.LABEL.AMOUNT,
		formatter: (data: Payable) => formatMoney(data.amount),
	},
	{
		field: COLUMN_PAYABLE.KEY.PAID,
		label: COLUMN_PAYABLE.LABEL.PAID,
		formatter: (data: Payable) => formatMoney(data.paidAmount),
	},
	{
		field: COLUMN_PAYABLE.KEY.REMAINING,
		label: COLUMN_PAYABLE.LABEL.REMAINING,
		formatter: (data: Payable) => formatMoney(payableBalance(data)),
	},
	{
		field: COLUMN_PAYABLE.KEY.INVOICE,
		label: COLUMN_PAYABLE.LABEL.INVOICE,
	},
	{
		field: COLUMN_PAYABLE.KEY.ACCOUNT,
		label: COLUMN_PAYABLE.LABEL.ACCOUNT,
		formatter: (data: Payable) => payableAccount(data),
	},
	{
		field: COLUMN_PAYABLE.KEY.TERM,
		label: COLUMN_PAYABLE.LABEL.TERM,
		formatter: (data: Payable) => `${data.termDays} 天`,
	},
	{
		field: COLUMN_PAYABLE.KEY.DUE,
		label: COLUMN_PAYABLE.LABEL.DUE,
		formatter: (data: Payable) => formatDate(data.dueDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_PAYABLE.KEY.BILL_DATE,
		label: COLUMN_PAYABLE.LABEL.BILL_DATE,
		formatter: (data: Payable) => formatDate(data.billDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_PAYABLE.KEY.OPERATOR,
		label: COLUMN_PAYABLE.LABEL.OPERATOR,
	},
	{
		field: COLUMN_PAYABLE.KEY.REMARK,
		label: COLUMN_PAYABLE.LABEL.REMARK,
		span: 2,
	},
]);

const settleSchema: TableSchema[] = [
	{
		field: "paymentCode",
		label: "付款单号",
		minWidth: 170,
		formatter: (row: PaymentLine) => paymentCode(row.paymentId),
	},
	{
		field: "amount",
		label: "核销金额",
		minWidth: 130,
		formatter: (row: PaymentLine) =>
			h("span", { class: row.amount < 0 ? "font-semibold text-danger" : "" }, formatMoney(row.amount)),
	},
	{
		field: "remainingAfter",
		label: "核销后余额",
		minWidth: 130,
		formatter: (row: PaymentLine) => formatMoney(row.remainingAfter),
	},
	{
		field: "paidAt",
		label: "付款时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: PaymentLine) => {
			const payment = payments.find((item) => item.id === row.paymentId);

			return payment === undefined ? "-" : formatDate(payment.paidAt);
		},
	},
];

/**
 * 查询核销记录对应的付款单号
 *
 * @param paymentId 付款单主键
 *
 * @returns 付款单号，缺失时返回占位符
 */
function paymentCode(paymentId: number): string {
	return payments.find((item) => item.id === paymentId)?.code ?? "-";
}

defineExpose<CommonExpose<Payable>>({
	/**
	 * 打开应付单详情弹窗
	 */
	open: (row?: Payable) => {
		showDialog.value = true;
		if (row !== undefined) payable.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.PAYABLE]}详情`" width="1000px" height="620px">
		<div v-if="payable !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">应付信息</span>
				</div>
				<Description :schema="baseSchema" :data="payable" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:cash-check" />
					<span class="font-semibold">核销记录（{{ settleRecords.length }}）</span>
				</div>
				<Table :schema="settleSchema" :data="settleRecords" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
