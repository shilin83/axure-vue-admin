<script setup lang="ts">
import type { OrderDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_ORDER, COLUMN_ORDER_ITEM, ORDER_TAG } from "./helpers";

const { items, stockIns, returnOrders } = defineProps<OrderDetailProps>();
const showDialog = ref<boolean>(false);
const order = ref<PurchaseOrder>();

/** 当前订单的明细行 */
const currentItems = computed<PurchaseOrderItem[]>(() => {
	if (order.value === undefined) return [];

	return items.filter((item) => item.orderId === order.value?.id);
});

/** 当前订单的入库单 */
const currentStockIns = computed<StockIn[]>(() => {
	if (order.value === undefined) return [];

	return stockIns.filter((item) => item.orderId === order.value?.id);
});

/** 当前订单的退货单 */
const currentReturnOrders = computed<ReturnOrder[]>(() => {
	if (order.value === undefined) return [];

	return returnOrders.filter((item) => item.orderId === order.value?.id);
});

/**
 * 行级对账聚合：按 SKU 汇总当前订单的累计已入库与累计已退数量
 * 入库取自 stockIns、退货取自 returnOrders，与订单明细 receivedQuantity 互为校验
 */
const reconciliation = computed<Map<number, { inbound: number; returned: number }>>(() => {
	const map = new Map<number, { inbound: number; returned: number }>();
	const orderId = order.value?.id;

	if (orderId === undefined) return map;

	for (const si of stockIns) {
		if (si.orderId !== orderId) continue;
		const cur = map.get(si.skuId) ?? { inbound: 0, returned: 0 };
		cur.inbound += si.quantity;
		map.set(si.skuId, cur);
	}

	for (const ret of returnOrders) {
		if (ret.orderId !== orderId) continue;
		const cur = map.get(ret.skuId) ?? { inbound: 0, returned: 0 };
		cur.returned += ret.quantity;
		map.set(ret.skuId, cur);
	}

	return map;
});

/** 整单对账汇总：订单总量 / 已入库合计 / 已退合计 / 剩余未收 */
const summary = computed(() => {
	const orderId = order.value?.id;
	let total = 0;
	let inbound = 0;
	let returned = 0;

	if (orderId !== undefined) {
		for (const it of items) if (it.orderId === orderId) total += it.quantity;
		for (const si of stockIns) if (si.orderId === orderId) inbound += si.quantity;
		for (const ret of returnOrders) if (ret.orderId === orderId) returned += ret.quantity;
	}

	return { total, inbound, returned, remaining: Math.max(0, total - inbound) };
});

/** 订单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_ORDER.KEY.CODE,
		label: COLUMN_ORDER.LABEL.CODE,
	},
	{
		field: COLUMN_ORDER.KEY.REQUISITION,
		label: COLUMN_ORDER.LABEL.REQUISITION,
	},
	{
		field: COLUMN_ORDER.KEY.SUPPLIER,
		label: COLUMN_ORDER.LABEL.SUPPLIER,
	},
	{
		field: COLUMN_ORDER.KEY.AMOUNT,
		label: COLUMN_ORDER.LABEL.AMOUNT,
		formatter: (_data: PurchaseOrder, value: number) => `¥${value.toFixed(2)}`,
	},
	{
		field: COLUMN_ORDER.KEY.EXPECT_DATE,
		label: COLUMN_ORDER.LABEL.EXPECT_DATE,
		formatter: (_data: PurchaseOrder, value: Date) => formatDate(value, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_ORDER.KEY.ESTIMATED_ARRIVAL,
		label: COLUMN_ORDER.LABEL.ESTIMATED_ARRIVAL,
		formatter: (_data: PurchaseOrder, value: Date | null) =>
			value === null ? "-" : formatDate(value, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_ORDER.KEY.STATE,
		label: COLUMN_ORDER.LABEL.STATE,
		formatter: (data: PurchaseOrder) => h(Tag, { type: ORDER_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_ORDER.KEY.CARRIER,
		label: COLUMN_ORDER.LABEL.CARRIER,
		formatter: (_data: PurchaseOrder, value: string) => value || "-",
	},
	{
		field: COLUMN_ORDER.KEY.TRACKING_NO,
		label: COLUMN_ORDER.LABEL.TRACKING_NO,
		formatter: (_data: PurchaseOrder, value: string) => value || "-",
	},
	{
		field: "confirmedAt",
		label: "确认时间",
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_ORDER.KEY.SHIPPED_AT,
		label: COLUMN_ORDER.LABEL.SHIPPED_AT,
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_ORDER.KEY.RECEIVED_AT,
		label: COLUMN_ORDER.LABEL.RECEIVED_AT,
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: "completedAt",
		label: "完成时间",
		formatter: (_data: PurchaseOrder, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: "rejectReason",
		label: "拒绝原因",
		span: 2,
	},
]);

const itemSchema = computed((): TableSchema[] => [
	{
		field: COLUMN_ORDER_ITEM.KEY.NAME,
		label: COLUMN_ORDER_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.SPEC,
		label: COLUMN_ORDER_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.UNIT,
		label: COLUMN_ORDER_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.QUANTITY,
		label: COLUMN_ORDER_ITEM.LABEL.QUANTITY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.PRICE,
		label: COLUMN_ORDER_ITEM.LABEL.PRICE,
		minWidth: 150,
		formatter: (row: PurchaseOrderItem) => `¥${row.price.toFixed(2)}`,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.AMOUNT,
		label: COLUMN_ORDER_ITEM.LABEL.AMOUNT,
		minWidth: 150,
		formatter: (row: PurchaseOrderItem) => `¥${row.amount.toFixed(2)}`,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.RECEIVED,
		label: COLUMN_ORDER_ITEM.LABEL.RECEIVED,
		minWidth: 120,
	},
	{
		field: "__inbound",
		label: "累计已入库",
		minWidth: 110,
		formatter: (row: PurchaseOrderItem) => String(reconciliation.value.get(row.skuId)?.inbound ?? 0),
	},
	{
		field: "__returned",
		label: "累计已退",
		minWidth: 100,
		formatter: (row: PurchaseOrderItem) => String(reconciliation.value.get(row.skuId)?.returned ?? 0),
	},
	{
		field: "__remaining",
		label: "剩余未收",
		minWidth: 100,
		formatter: (row: PurchaseOrderItem) => {
			const inbound = reconciliation.value.get(row.skuId)?.inbound ?? 0;

			return String(Math.max(0, row.quantity - inbound));
		},
	},
	{
		field: "__diffRate",
		label: "差异率",
		minWidth: 100,
		formatter: (row: PurchaseOrderItem) => {
			if (row.quantity <= 0) return "-";

			const inbound = reconciliation.value.get(row.skuId)?.inbound ?? 0;
			const rate = ((inbound - row.quantity) / row.quantity) * 100;

			return `${rate > 0 ? "+" : ""}${rate.toFixed(1)}%`;
		},
	},
]);

/** 入库单明细列 */
const stockInSchema: TableSchema[] = [
	{
		field: "code",
		label: "入库单号",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		// 明细编码为「入库单号-行号」，订单详情只展示单号部分
		formatter: (row: StockIn) => row.code.replace(/-\d+$/, ""),
	},
	{
		field: "name",
		label: "商品名称",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "spec",
		label: "规格",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "quantity",
		label: "入库数量",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "receivedAt",
		label: "收货时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StockIn) => formatDate(row.receivedAt),
	},
	{
		field: "operatorName",
		label: "操作人",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];

/** 退货单明细列 */
const returnSchema: TableSchema[] = [
	{
		field: "code",
		label: "退货单号",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "name",
		label: "商品名称",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "spec",
		label: "规格",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "quantity",
		label: "退货数量",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "reason",
		label: "差异原因",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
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
	<Dialog v-model="showDialog" title="采购订单详情" width="1000px" height="720px">
		<div v-if="order !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:cart-arrow-right" />
					<span class="font-semibold">订单信息</span>
				</div>
				<Description :schema="baseSchema" :data="order" />
			</div>

			<div class="grid grid-cols-4 gap-3 rounded-lg bg-gray-50 p-3 text-center">
				<div>
					<div class="text-xs text-gray-500">订单总量</div>
					<div class="text-lg font-semibold">{{ summary.total }}</div>
				</div>
				<div>
					<div class="text-xs text-gray-500">已入库</div>
					<div class="text-lg font-semibold text-green-600">{{ summary.inbound }}</div>
				</div>
				<div>
					<div class="text-xs text-gray-500">已退货</div>
					<div class="text-lg font-semibold text-orange-600">{{ summary.returned }}</div>
				</div>
				<div>
					<div class="text-xs text-gray-500">剩余未收</div>
					<div class="text-lg font-semibold text-blue-600">{{ summary.remaining }}</div>
				</div>
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">订单商品（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>

			<div v-if="currentStockIns.length > 0" class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:package-down" />
					<span class="font-semibold">入库记录（{{ currentStockIns.length }}）</span>
				</div>
				<Table :schema="stockInSchema" :data="currentStockIns" :pagination="false" size="small" />
			</div>

			<div v-if="currentReturnOrders.length > 0" class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:package-variant-remove" />
					<span class="font-semibold">退货记录（{{ currentReturnOrders.length }}）</span>
				</div>
				<Table :schema="returnSchema" :data="currentReturnOrders" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
