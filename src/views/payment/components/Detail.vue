<script setup lang="ts">
import type { PaymentDetailProps } from "./types";

import { COLUMN_PAYMENT, paymentStateTag } from "./helpers";

const { paymentItems } = defineProps<PaymentDetailProps>();
const showDialog = ref<boolean>(false);
const payment = ref<Payment>();

/** 当前付款单的核销明细 */
const currentItems = computed<PaymentLine[]>(() => {
	if (payment.value === undefined) return [];

	return paymentItems.filter((item) => item.paymentId === payment.value?.id);
});

/** 付款单基础信息展示配置：已作废原单补充作废留痕，红冲单补充被冲销的原单号 */
const baseSchema = computed<DescriptionSchema[]>(() => {
	const schema: DescriptionSchema[] = [
		{
			field: COLUMN_PAYMENT.KEY.CODE,
			label: COLUMN_PAYMENT.LABEL.CODE,
		},
		{
			field: COLUMN_PAYMENT.KEY.SUPPLIER,
			label: COLUMN_PAYMENT.LABEL.SUPPLIER,
		},
		{
			field: COLUMN_PAYMENT.KEY.AMOUNT,
			label: COLUMN_PAYMENT.LABEL.AMOUNT,
			formatter: (_data: Payment, value: number) => formatMoney(value),
		},
		{
			field: COLUMN_PAYMENT.KEY.STATE,
			label: COLUMN_PAYMENT.LABEL.STATE,
			formatter: (data: Payment) => paymentStateTag(data),
		},
		{
			field: COLUMN_PAYMENT.KEY.METHOD,
			label: COLUMN_PAYMENT.LABEL.METHOD,
		},
		{
			field: COLUMN_PAYMENT.KEY.PAID_AT,
			label: COLUMN_PAYMENT.LABEL.PAID_AT,
			formatter: (_data: Payment, value: Date) => formatDate(value),
		},
		{
			field: COLUMN_PAYMENT.KEY.ACCOUNT,
			label: COLUMN_PAYMENT.LABEL.ACCOUNT,
			formatter: (_data: Payment, value: string) => value || "-",
		},
		{
			field: COLUMN_PAYMENT.KEY.OPERATOR,
			label: COLUMN_PAYMENT.LABEL.OPERATOR,
		},
		{
			field: COLUMN_PAYMENT.KEY.REMARK,
			label: COLUMN_PAYMENT.LABEL.REMARK,
			formatter: (_data: Payment, value: string) => value || "-",
		},
	];

	if (payment.value?.reversalOfCode !== undefined) {
		schema.push({
			field: "reversalOfCode",
			label: "红冲自",
			formatter: (_data: Payment, value: string) => `付款单 ${value}`,
		});
	}

	if (payment.value?.state === FINANCE_INFO.DOC_STATE[1]) {
		schema.push(
			{
				field: "voidReason",
				label: "作废原因",
				formatter: (_data: Payment, value: string) => value || "-",
			},
			{
				field: "voidedAt",
				label: "作废时间",
				formatter: (_data: Payment, value: Date) => (value === undefined ? "-" : formatDate(value)),
			},
			{
				field: "voidedByName",
				label: "作废人",
				formatter: (_data: Payment, value: string) => value || "-",
			},
		);
	}

	return schema;
});

const itemSchema: TableSchema[] = [
	{
		field: "payableCode",
		label: "应付单号",
		minWidth: 180,
	},
	{
		field: "amount",
		label: "核销金额",
		minWidth: 140,
		formatter: (row: PaymentLine) =>
			h("span", { class: row.amount < 0 ? "font-semibold text-danger" : "" }, formatMoney(row.amount)),
	},
	{
		field: "remainingAfter",
		label: "核销后余额",
		minWidth: 140,
		formatter: (row: PaymentLine) => formatMoney(row.remainingAfter),
	},
];

defineExpose<CommonExpose<Payment>>({
	/**
	 * 打开付款单详情弹窗
	 */
	open: (row?: Payment) => {
		showDialog.value = true;
		if (row !== undefined) payment.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.PAYMENT]}详情`" width="900px" height="600px">
		<div v-if="payment !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:cash-minus" />
					<span class="font-semibold">付款信息</span>
				</div>
				<Description :schema="baseSchema" :data="payment" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">核销明细（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
