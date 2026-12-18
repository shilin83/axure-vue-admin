<script setup lang="tsx">
import { COLUMN_SALES_RETURN_ITEM, confirmSalesReturn } from "./helpers";

const { error, success } = useMessage();
const { items, receivables } = defineProps<{ items: SalesReturnItem[]; receivables: Receivable[] }>();
const showDialog = ref<boolean>(false);
const current = ref<SalesReturn>();

/** 当前退货单明细 */
const currentItems = computed<SalesReturnItem[]>(() =>
	items.filter((item) => item.returnId === current.value?.id),
);

/** 来源应收单：用于预览冲减后净应收与是否需线下退款 */
const receivable = computed<Receivable | undefined>(() => {
	if (current.value?.outboundId === undefined) return undefined;

	return receivables.find((row) => row.outboundId === current.value?.outboundId);
});

/** 冲减后净应收（元） */
const netAmount = computed<number>(() =>
	receivable.value === undefined || current.value === undefined
		? 0
		: roundAmount(receivable.value.amount - current.value.amount),
);

/** 需线下退款金额（元）：实收超过冲减后净应收的差额 */
const refundAmount = computed<number>(() =>
	receivable.value === undefined ? 0 : Math.max(0, roundAmount(receivable.value.receivedAmount - netAmount.value)),
);

const itemSchema: TableSchema[] = [
	{ field: COLUMN_SALES_RETURN_ITEM.KEY.NAME, label: COLUMN_SALES_RETURN_ITEM.LABEL.NAME, minWidth: 200 },
	{ field: COLUMN_SALES_RETURN_ITEM.KEY.SPEC, label: COLUMN_SALES_RETURN_ITEM.LABEL.SPEC, minWidth: 160 },
	{ field: COLUMN_SALES_RETURN_ITEM.KEY.UNIT, label: COLUMN_SALES_RETURN_ITEM.LABEL.UNIT, minWidth: 80 },
	{ field: COLUMN_SALES_RETURN_ITEM.KEY.QUANTITY, label: COLUMN_SALES_RETURN_ITEM.LABEL.QUANTITY, minWidth: 100 },
	{
		field: COLUMN_SALES_RETURN_ITEM.KEY.PRICE,
		label: COLUMN_SALES_RETURN_ITEM.LABEL.PRICE,
		minWidth: 120,
		formatter: (row: SalesReturnItem) => formatMoney(row.price),
	},
	{
		field: COLUMN_SALES_RETURN_ITEM.KEY.AMOUNT,
		label: COLUMN_SALES_RETURN_ITEM.LABEL.AMOUNT,
		minWidth: 120,
		formatter: (row: SalesReturnItem) => <span class="font-semibold">{formatMoney(row.amount)}</span>,
	},
	{ field: COLUMN_SALES_RETURN_ITEM.KEY.SLOT, label: COLUMN_SALES_RETURN_ITEM.LABEL.SLOT, minWidth: 120 },
];

/**
 * 提交确认：回库并冲减来源应收，实收超出的部分标记需线下退款
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (current.value === undefined) return;

	const { code, message } = await confirmSalesReturn(current.value.id);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<SalesReturn>>({
	/**
	 * 打开确认退货弹窗
	 */
	open: (row?: SalesReturn) => {
		showDialog.value = true;
		if (row !== undefined) current.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="确认销售退货" width="960px" @submit="handleSubmit">
		<div v-if="current !== undefined" class="flex-y gap-4">
			<div class="grid-(~ cols-2) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">退货单号</span>
					<span class="font-medium">{{ current.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">来源订单</span>
					<span class="font-medium">{{ current.orderCode }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">客户</span>
					<span class="font-medium">{{ current.customerName }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">退货金额</span>
					<span class="font-semibold text-danger">{{ formatMoney(current.amount) }}</span>
				</div>
			</div>

			<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />

			<ElAlert
				v-if="receivable === undefined"
				title="来源出库未挂应收，确认后仅退货回库，不涉及应收冲减"
				type="info"
				:closable="false"
				show-icon
			/>
			<ElAlert
				v-else-if="refundAmount > 0"
				:title="`冲减后净应收 ${formatMoney(netAmount)}，已收 ${formatMoney(receivable.receivedAmount)}，超出 ${formatMoney(refundAmount)} 元需线下退款`"
				type="warning"
				:closable="false"
				show-icon
			/>
			<ElAlert
				v-else
				:title="`确认后将冲减应收单 ${receivable.code}：应收 ${formatMoney(receivable.amount)} → ${formatMoney(netAmount)}，不生成退款单`"
				type="info"
				:closable="false"
				show-icon
			/>

			<ElAlert
				title="确认后商品按明细库位回库，库存台账与库位数量同步回增；已退数量计入退货单，不可重复退货"
				type="success"
				:closable="false"
				show-icon
			/>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
