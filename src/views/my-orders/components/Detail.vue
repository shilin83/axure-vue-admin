<script setup lang="ts">
import type { MyOrdersProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_MY_ORDERS, COLUMN_MY_ORDER_ITEM, MY_ORDER_TAG } from "./helpers";

const { items } = defineProps<Pick<MyOrdersProps, "items">>();
const showDialog = ref<boolean>(false);
const order = ref<PurchaseOrder>();

/** 当前订单的明细行 */
const currentItems = computed<PurchaseOrderItem[]>(() => {
	if (order.value === undefined) return [];

	return items.filter((item) => item.orderId === order.value?.id);
});

/** 订单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_MY_ORDERS.KEY.CODE,
		label: COLUMN_MY_ORDERS.LABEL.CODE,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.REQUISITION,
		label: COLUMN_MY_ORDERS.LABEL.REQUISITION,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.AMOUNT,
		label: COLUMN_MY_ORDERS.LABEL.AMOUNT,
		formatter: (_data: PurchaseOrder, value: number) => `¥${value.toFixed(2)}`,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.EXPECT_DATE,
		label: COLUMN_MY_ORDERS.LABEL.EXPECT_DATE,
		formatter: (_data: PurchaseOrder, value: Date) => formatDate(value, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.STATE,
		label: COLUMN_MY_ORDERS.LABEL.STATE,
		formatter: (data: PurchaseOrder) => h(Tag, { type: MY_ORDER_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.CONFIRMED_AT,
		label: COLUMN_MY_ORDERS.LABEL.CONFIRMED_AT,
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.CARRIER,
		label: COLUMN_MY_ORDERS.LABEL.CARRIER,
		formatter: (_data: PurchaseOrder, value: string) => value || "-",
	},
	{
		field: COLUMN_MY_ORDERS.KEY.TRACKING_NO,
		label: COLUMN_MY_ORDERS.LABEL.TRACKING_NO,
		formatter: (_data: PurchaseOrder, value: string) => value || "-",
	},
	{
		field: COLUMN_MY_ORDERS.KEY.SHIPPED_AT,
		label: COLUMN_MY_ORDERS.LABEL.SHIPPED_AT,
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.ESTIMATED_ARRIVAL,
		label: COLUMN_MY_ORDERS.LABEL.ESTIMATED_ARRIVAL,
		formatter: (_data: PurchaseOrder, value: Date | null) => (value == null ? "-" : formatDate(value, "YYYY-MM-DD")),
	},
	{
		field: "rejectReason",
		label: "拒绝原因",
		span: 2,
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_MY_ORDER_ITEM.KEY.NAME,
		label: COLUMN_MY_ORDER_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_MY_ORDER_ITEM.KEY.SPEC,
		label: COLUMN_MY_ORDER_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_MY_ORDER_ITEM.KEY.UNIT,
		label: COLUMN_MY_ORDER_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_MY_ORDER_ITEM.KEY.QUANTITY,
		label: COLUMN_MY_ORDER_ITEM.LABEL.QUANTITY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_MY_ORDER_ITEM.KEY.PRICE,
		label: COLUMN_MY_ORDER_ITEM.LABEL.PRICE,
		minWidth: 150,
		formatter: (row: PurchaseOrderItem) => `¥${row.price.toFixed(2)}`,
	},
	{
		field: COLUMN_MY_ORDER_ITEM.KEY.AMOUNT,
		label: COLUMN_MY_ORDER_ITEM.LABEL.AMOUNT,
		minWidth: 150,
		formatter: (row: PurchaseOrderItem) => `¥${row.amount.toFixed(2)}`,
	},
];

defineExpose<CommonExpose<PurchaseOrder>>({
	/**
	 * 打开订单详情弹窗
	 */
	open: (row?: PurchaseOrder) => {
		showDialog.value = true;
		if (row !== undefined) order.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="订单详情" width="1000px" height="600px">
		<div v-if="order !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:clipboard-text-outline" />
					<span class="font-semibold">订单信息</span>
				</div>
				<Description :schema="baseSchema" :data="order" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">订单商品（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
