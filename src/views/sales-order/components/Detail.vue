<script setup lang="ts">
import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_SALES_ORDER, COLUMN_SALES_ORDER_ITEM } from "./helpers";

const { items } = defineProps<{ items: SalesOrderItem[] }>();
const showDialog = ref<boolean>(false);
const order = ref<SalesOrder>();
/** 关联应收单：出库确认后生成，通过 outboundId 反查 */
const receivable = ref<Receivable>();

/** 当前订单的明细行 */
const currentItems = computed<SalesOrderItem[]>(() => {
	if (order.value === undefined) return [];

	return items.filter((item) => item.orderId === order.value?.id);
});

/** 订单头展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{ field: COLUMN_SALES_ORDER.KEY.CODE, label: COLUMN_SALES_ORDER.LABEL.CODE },
	{ field: COLUMN_SALES_ORDER.KEY.CUSTOMER, label: COLUMN_SALES_ORDER.LABEL.CUSTOMER },
	{
		field: COLUMN_SALES_ORDER.KEY.STATE,
		label: COLUMN_SALES_ORDER.LABEL.STATE,
		formatter: (data: SalesOrder) => h(Tag, { type: SALES_ORDER_STATE_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.TOTAL_AMOUNT,
		label: COLUMN_SALES_ORDER.LABEL.TOTAL_AMOUNT,
		formatter: (_data: SalesOrder, value: number) => `¥ ${value.toFixed(2)}`,
	},
	{
		field: COLUMN_SALES_ORDER.KEY.ORDER_AT,
		label: COLUMN_SALES_ORDER.LABEL.ORDER_AT,
		formatter: (_data: SalesOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.EXPECT_DATE,
		label: COLUMN_SALES_ORDER.LABEL.EXPECT_DATE,
		formatter: (_data: SalesOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.OUTBOUND_CODE,
		label: COLUMN_SALES_ORDER.LABEL.OUTBOUND_CODE,
		formatter: (data: SalesOrder) => data.outboundCode ?? "-",
	},
	{ field: COLUMN_SALES_ORDER.KEY.OPERATOR, label: COLUMN_SALES_ORDER.LABEL.OPERATOR },
	{
		// 下单即确认，展示订单创建时间作为「确认时间」，不再有审核环节
		field: "createdAt",
		label: "确认时间",
		formatter: (_data: SalesOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.REMARK,
		label: COLUMN_SALES_ORDER.LABEL.REMARK,
		span: 2,
		formatter: (_data: SalesOrder, value: string) => value || "-",
	},
]);

const itemSchema: TableSchema[] = [
	{ field: COLUMN_SALES_ORDER_ITEM.KEY.NAME, label: COLUMN_SALES_ORDER_ITEM.LABEL.NAME, minWidth: 200 },
	{ field: COLUMN_SALES_ORDER_ITEM.KEY.SPEC, label: COLUMN_SALES_ORDER_ITEM.LABEL.SPEC, minWidth: 160 },
	{ field: COLUMN_SALES_ORDER_ITEM.KEY.UNIT, label: COLUMN_SALES_ORDER_ITEM.LABEL.UNIT, minWidth: 80 },
	{ field: COLUMN_SALES_ORDER_ITEM.KEY.QUANTITY, label: COLUMN_SALES_ORDER_ITEM.LABEL.QUANTITY, minWidth: 100 },
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.PRICE,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.PRICE,
		minWidth: 120,
		formatter: (row: SalesOrderItem) => `¥ ${row.price.toFixed(2)}`,
	},
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.AMOUNT,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.AMOUNT,
		minWidth: 120,
		formatter: (row: SalesOrderItem) => `¥ ${row.amount.toFixed(2)}`,
	},
];

defineExpose<CommonExpose<SalesOrder>>({
	/**
	 * 打开详情弹窗：加载订单明细与关联应收单
	 */
	open: async (row?: SalesOrder) => {
		showDialog.value = true;
		order.value = row;
		receivable.value =
			row?.outboundId === undefined ? undefined : await db.receivables.where("outboundId").equals(row.outboundId).first();
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.SALES_ORDER]}详情`" width="1000px" height="600px">
		<div v-if="order !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">订单信息</span>
				</div>
				<Description :schema="baseSchema" :data="order" label-width="100px" />
			</div>

			<div v-if="order.rejectReason !== ''" class="rounded border border-red-200 bg-red-50 p-3 text-14px text-danger">
				备注原因：{{ order.rejectReason }}
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">订单明细（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>

			<div v-if="receivable !== undefined" class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:currency-usd" />
					<span class="font-semibold">关联应收单</span>
				</div>
				<div class="rounded bg-gray-50 p-3 text-14px">
					应收单号：<b>{{ receivable.code }}</b> · 应收金额：<b class="text-danger">¥ {{ receivable.amount.toFixed(2) }}</b>
					· 已核销：¥ {{ (receivable.receivedAmount ?? 0).toFixed(2) }} · 状态：{{ receivable.state }}
				</div>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
