<script setup lang="tsx">
import type { DeliveryDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_DELIVERY, COLUMN_RETURN, DELIVERY_TAG, isOnTimeReceived } from "./helpers";

const props = defineProps<DeliveryDetailProps>();
const showDialog = ref<boolean>(false);
const order = ref<PurchaseOrder>();

/** 当前订单的明细行 */
const currentItems = computed<PurchaseOrderItem[]>(() => {
	if (order.value === undefined) return [];

	return props.items.filter((item) => item.orderId === order.value?.id);
});

/** 当前订单产生的退货单 */
const currentReturns = computed<ReturnOrder[]>(() => {
	if (order.value === undefined) return [];

	return props.returns.filter((row) => row.orderId === order.value?.id);
});

/** 当前订单的收货入库记录 */
const currentStockIns = computed<StockIn[]>(() => {
	if (order.value === undefined) return [];

	return props.stockIns.filter((row) => row.orderId === order.value?.id);
});

/** 订单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_DELIVERY.KEY.CODE,
		label: COLUMN_DELIVERY.LABEL.CODE,
	},
	{
		field: COLUMN_DELIVERY.KEY.STATE,
		label: COLUMN_DELIVERY.LABEL.STATE,
		formatter: (data: PurchaseOrder) => h(Tag, { type: DELIVERY_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_DELIVERY.KEY.EXPECT_DATE,
		label: COLUMN_DELIVERY.LABEL.EXPECT_DATE,
		formatter: (_data: PurchaseOrder, value: Date) => formatDate(value, "YYYY-MM-DD"),
	},
	{
		field: "totalAmount",
		label: "订单金额",
		formatter: (_data: PurchaseOrder, value: number) => `¥${value.toFixed(2)}`,
	},
	{
		field: COLUMN_DELIVERY.KEY.CARRIER,
		label: COLUMN_DELIVERY.LABEL.CARRIER,
		formatter: (_data: PurchaseOrder, value: string) => value || "-",
	},
	{
		field: COLUMN_DELIVERY.KEY.TRACKING_NO,
		label: COLUMN_DELIVERY.LABEL.TRACKING_NO,
		formatter: (_data: PurchaseOrder, value: string) => value || "-",
	},
	{
		field: COLUMN_DELIVERY.KEY.SHIPPED_AT,
		label: COLUMN_DELIVERY.LABEL.SHIPPED_AT,
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_DELIVERY.KEY.ESTIMATED_ARRIVAL,
		label: COLUMN_DELIVERY.LABEL.ESTIMATED_ARRIVAL,
		formatter: (_data: PurchaseOrder, value: Date | null) =>
			value === null || value === undefined ? "-" : formatDate(value, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_DELIVERY.KEY.RECEIVED_AT,
		label: COLUMN_DELIVERY.LABEL.RECEIVED_AT,
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_DELIVERY.KEY.ON_TIME,
		label: COLUMN_DELIVERY.LABEL.ON_TIME,
		formatter: (data: PurchaseOrder) =>
			data.receivedAt === undefined
				? "-"
				: isOnTimeReceived(data)
					? h(Tag, { type: "success", content: "按时" })
					: h(Tag, { type: "danger", content: "超期" }),
	},
]);

/** 订单明细：应收、实收与差异对比 */
const itemSchema: TableSchema[] = [
	{
		field: "name",
		label: "商品名称",
		minWidth: 180,
	},
	{
		field: "spec",
		label: "规格",
		minWidth: 150,
	},
	{
		field: "unit",
		label: "单位",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_DELIVERY.KEY.ORDERED,
		label: COLUMN_DELIVERY.LABEL.ORDERED,
		minWidth: 110,
		formatter: (row: PurchaseOrderItem) => `${row.quantity}`,
	},
	{
		field: COLUMN_DELIVERY.KEY.RECEIVED,
		label: COLUMN_DELIVERY.LABEL.RECEIVED,
		minWidth: 110,
		formatter: (row: PurchaseOrderItem) => `${row.receivedQuantity}`,
	},
	{
		field: COLUMN_DELIVERY.KEY.DIFF,
		label: COLUMN_DELIVERY.LABEL.DIFF,
		minWidth: 110,
		formatter: (row: PurchaseOrderItem) => {
			const diff = row.quantity - row.receivedQuantity;

			return <span class={diff > 0 ? "font-semibold text-danger" : ""}>{diff}</span>;
		},
	},
];

const stockInSchema: TableSchema[] = [
	{
		field: "code",
		label: "入库明细编码",
		minWidth: 180,
	},
	{
		field: "name",
		label: "商品名称",
		minWidth: 180,
	},
	{
		field: "spec",
		label: "规格",
		minWidth: 150,
	},
	{
		field: "quantity",
		label: "入库数量",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "slotCode",
		label: "入库库位",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: StockIn) => row.slotCode ?? "-",
	},
	{
		field: "receivedAt",
		label: "入库时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StockIn) => formatDate(row.receivedAt),
	},
];

const returnSchema: TableSchema[] = [
	{
		field: COLUMN_RETURN.KEY.CODE,
		label: COLUMN_RETURN.LABEL.CODE,
		minWidth: 180,
	},
	{
		field: COLUMN_RETURN.KEY.NAME,
		label: COLUMN_RETURN.LABEL.NAME,
		minWidth: 180,
	},
	{
		field: COLUMN_RETURN.KEY.SPEC,
		label: COLUMN_RETURN.LABEL.SPEC,
		minWidth: 150,
	},
	{
		field: COLUMN_RETURN.KEY.QUANTITY,
		label: COLUMN_RETURN.LABEL.QUANTITY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_RETURN.KEY.REASON,
		label: COLUMN_RETURN.LABEL.REASON,
		minWidth: 180,
	},
	{
		field: COLUMN_RETURN.KEY.CREATED_AT,
		label: COLUMN_RETURN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: ReturnOrder) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
];

defineExpose<CommonExpose<PurchaseOrder>>({
	/**
	 * 打开履约详情弹窗
	 */
	open: (row?: PurchaseOrder) => {
		showDialog.value = true;
		if (row !== undefined) order.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="履约详情" width="1080px" height="640px">
		<div v-if="order !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:truck-delivery-outline" />
					<span class="font-semibold">订单信息</span>
				</div>
				<Description :schema="baseSchema" :data="order" :column="3" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-checks" />
					<span class="font-semibold">收货对账（{{ currentItems.length }} 行）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:package-variant-plus" />
					<span class="font-semibold">收货入库记录（{{ currentStockIns.length }}）</span>
				</div>
				<Table :schema="stockInSchema" :data="currentStockIns" :pagination="false" size="small" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:package-variant-remove" />
					<span class="font-semibold">差异退货（{{ currentReturns.length }}）</span>
				</div>
				<Table :schema="returnSchema" :data="currentReturns" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
