<script setup lang="ts">
import type { ReceiptDetailProps } from "./types";

import { COLUMN_RECEIPT, receiptStateTag } from "./helpers";

const { receiptItems } = defineProps<ReceiptDetailProps>();
const showDialog = ref<boolean>(false);
const receipt = ref<Receipt>();

/** 当前收款单的核销明细 */
const currentItems = computed<ReceiptItem[]>(() => {
	if (receipt.value === undefined) return [];

	return receiptItems.filter((item) => item.receiptId === receipt.value?.id);
});

/** 收款单基础信息展示配置：已作废原单补充作废留痕，红冲单补充被冲销的原单号 */
const baseSchema = computed<DescriptionSchema[]>(() => {
	const schema: DescriptionSchema[] = [
		{
			field: COLUMN_RECEIPT.KEY.CODE,
			label: COLUMN_RECEIPT.LABEL.CODE,
		},
		{
			field: COLUMN_RECEIPT.KEY.CUSTOMER,
			label: COLUMN_RECEIPT.LABEL.CUSTOMER,
		},
		{
			field: COLUMN_RECEIPT.KEY.AMOUNT,
			label: COLUMN_RECEIPT.LABEL.AMOUNT,
			formatter: (_data: Receipt, value: number) => formatMoney(value),
		},
		{
			field: COLUMN_RECEIPT.KEY.STATE,
			label: COLUMN_RECEIPT.LABEL.STATE,
			formatter: (data: Receipt) => receiptStateTag(data),
		},
		{
			field: COLUMN_RECEIPT.KEY.METHOD,
			label: COLUMN_RECEIPT.LABEL.METHOD,
		},
		{
			field: COLUMN_RECEIPT.KEY.RECEIVED_AT,
			label: COLUMN_RECEIPT.LABEL.RECEIVED_AT,
			formatter: (_data: Receipt, value: Date) => formatDate(value),
		},
		{
			field: COLUMN_RECEIPT.KEY.ACCOUNT,
			label: COLUMN_RECEIPT.LABEL.ACCOUNT,
			formatter: (_data: Receipt, value: string) => value || "-",
		},
		{
			field: COLUMN_RECEIPT.KEY.OPERATOR,
			label: COLUMN_RECEIPT.LABEL.OPERATOR,
		},
		{
			field: COLUMN_RECEIPT.KEY.REMARK,
			label: COLUMN_RECEIPT.LABEL.REMARK,
			formatter: (_data: Receipt, value: string) => value || "-",
		},
	];

	if (receipt.value?.reversalOfCode !== undefined) {
		schema.push({
			field: "reversalOfCode",
			label: "红冲自",
			formatter: (_data: Receipt, value: string) => `收款单 ${value}`,
		});
	}

	if (receipt.value?.state === FINANCE_INFO.DOC_STATE[1]) {
		schema.push(
			{
				field: "voidReason",
				label: "作废原因",
				formatter: (_data: Receipt, value: string) => value || "-",
			},
			{
				field: "voidedAt",
				label: "作废时间",
				formatter: (_data: Receipt, value: Date) => (value === undefined ? "-" : formatDate(value)),
			},
			{
				field: "voidedByName",
				label: "作废人",
				formatter: (_data: Receipt, value: string) => value || "-",
			},
		);
	}

	return schema;
});

const itemSchema: TableSchema[] = [
	{
		field: "receivableCode",
		label: "应收单号",
		minWidth: 180,
	},
	{
		field: "amount",
		label: "核销金额",
		minWidth: 140,
		formatter: (row: ReceiptItem) =>
			h("span", { class: row.amount < 0 ? "font-semibold text-danger" : "" }, formatMoney(row.amount)),
	},
	{
		field: "remainingAfter",
		label: "核销后余额",
		minWidth: 140,
		formatter: (row: ReceiptItem) => formatMoney(row.remainingAfter),
	},
];

defineExpose<CommonExpose<Receipt>>({
	/**
	 * 打开收款单详情弹窗
	 */
	open: (row?: Receipt) => {
		showDialog.value = true;
		if (row !== undefined) receipt.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.RECEIPT]}详情`" width="900px" height="600px">
		<div v-if="receipt !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:cash-plus" />
					<span class="font-semibold">收款信息</span>
				</div>
				<Description :schema="baseSchema" :data="receipt" />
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
