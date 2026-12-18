<script setup lang="ts">
import type { ReceivableDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_RECEIVABLE, RECEIVABLE_TAG, receivableBalance, receivableSource } from "./helpers";

const { receiptItems, receipts } = defineProps<ReceivableDetailProps>();
const showDialog = ref<boolean>(false);
const receivable = ref<Receivable>();

/** 当前应收单的核销记录 */
const settleRecords = computed<ReceiptItem[]>(() => {
	if (receivable.value === undefined) return [];

	return receiptItems.filter((item) => item.receivableId === receivable.value?.id);
});

/** 应收单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_RECEIVABLE.KEY.CODE,
		label: COLUMN_RECEIVABLE.LABEL.CODE,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.CUSTOMER,
		label: COLUMN_RECEIVABLE.LABEL.CUSTOMER,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.SOURCE,
		label: COLUMN_RECEIVABLE.LABEL.SOURCE,
		formatter: (data: Receivable) => receivableSource(data),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.STATE,
		label: COLUMN_RECEIVABLE.LABEL.STATE,
		formatter: (data: Receivable) => h(Tag, { type: RECEIVABLE_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.AMOUNT,
		label: COLUMN_RECEIVABLE.LABEL.AMOUNT,
		formatter: (data: Receivable) => formatMoney(data.amount),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.RECEIVED,
		label: COLUMN_RECEIVABLE.LABEL.RECEIVED,
		formatter: (data: Receivable) => formatMoney(data.receivedAmount),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.REMAINING,
		label: COLUMN_RECEIVABLE.LABEL.REMAINING,
		formatter: (data: Receivable) => formatMoney(receivableBalance(data)),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.TERM,
		label: COLUMN_RECEIVABLE.LABEL.TERM,
		formatter: (data: Receivable) => `${data.termDays} 天`,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.DUE,
		label: COLUMN_RECEIVABLE.LABEL.DUE,
		formatter: (data: Receivable) => formatDate(data.dueDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.BILL_DATE,
		label: COLUMN_RECEIVABLE.LABEL.BILL_DATE,
		formatter: (data: Receivable) => formatDate(data.billDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_RECEIVABLE.KEY.OPERATOR,
		label: COLUMN_RECEIVABLE.LABEL.OPERATOR,
	},
	{
		field: COLUMN_RECEIVABLE.KEY.REMARK,
		label: COLUMN_RECEIVABLE.LABEL.REMARK,
		span: 2,
	},
]);

const settleSchema: TableSchema[] = [
	{
		field: "receiptCode",
		label: "收款单号",
		minWidth: 170,
		formatter: (row: ReceiptItem) => receiptCode(row.receiptId),
	},
	{
		field: "amount",
		label: "核销金额",
		minWidth: 130,
		formatter: (row: ReceiptItem) =>
			h("span", { class: row.amount < 0 ? "font-semibold text-danger" : "" }, formatMoney(row.amount)),
	},
	{
		field: "remainingAfter",
		label: "核销后余额",
		minWidth: 130,
		formatter: (row: ReceiptItem) => formatMoney(row.remainingAfter),
	},
	{
		field: "receivedAt",
		label: "收款时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: ReceiptItem) => {
			const receipt = receipts.find((item) => item.id === row.receiptId);

			return receipt === undefined ? "-" : formatDate(receipt.receivedAt);
		},
	},
];

/**
 * 查询核销记录对应的收款单号
 *
 * @param receiptId 收款单主键
 *
 * @returns 收款单号，缺失时返回占位符
 */
function receiptCode(receiptId: number): string {
	return receipts.find((item) => item.id === receiptId)?.code ?? "-";
}

defineExpose<CommonExpose<Receivable>>({
	/**
	 * 打开应收单详情弹窗
	 */
	open: (row?: Receivable) => {
		showDialog.value = true;
		if (row !== undefined) receivable.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.RECEIVABLE]}详情`" width="1000px" height="600px">
		<div v-if="receivable !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">应收信息</span>
				</div>
				<Description :schema="baseSchema" :data="receivable" />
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
