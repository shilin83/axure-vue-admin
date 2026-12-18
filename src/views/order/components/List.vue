<script setup lang="tsx" generic="T extends PurchaseOrder">
import type { OrderProps } from "./types";

import Detail from "./Detail.vue";
import Edit from "./Edit.vue";
import Receive from "./Receive.vue";
import Reorder from "./Reorder.vue";
import { COLUMN_ORDER, ORDER_TAG, cancelOrder, completeOrder } from "./helpers";

const { error, success } = useMessage();
const { data, items, suppliers, stockIns, returnOrders } = defineProps<OrderProps>();
const keyword = ref<string>("");
const supplierId = ref<number>(0);
const detailRef = ref<CommonExpose<T>>();
const editRef = ref<CommonExpose<T>>();
const receiveRef = ref<CommonExpose<T>>();
const reorderRef = ref<CommonExpose<T>>();

/** 供应商筛选项 */
const supplierOptions = computed(() =>
	suppliers.map((supplier) => ({
		id: supplier.id,
		label: supplier.name,
		value: supplier.id,
	})),
);

const schema = computed<TableSchema[]>(() => [
	{
		field: COLUMN_ORDER.KEY.CODE,
		label: COLUMN_ORDER.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_ORDER.KEY.REQUISITION,
		label: COLUMN_ORDER.LABEL.REQUISITION,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_ORDER.KEY.SUPPLIER,
		label: COLUMN_ORDER.LABEL.SUPPLIER,
		minWidth: 220,
	},
	{
		field: COLUMN_ORDER.KEY.LINES,
		label: COLUMN_ORDER.LABEL.LINES,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_ORDER.KEY.AMOUNT,
		label: COLUMN_ORDER.LABEL.AMOUNT,
		minWidth: 150,
		formatter: (row: T) => `¥${row.totalAmount.toFixed(2)}`,
	},
	{
		field: COLUMN_ORDER.KEY.EXPECT_DATE,
		label: COLUMN_ORDER.LABEL.EXPECT_DATE,
		minWidth: 140,
		sortable: true,
		formatter: (row: T) => formatDate(row.expectDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_ORDER.KEY.STATE,
		label: COLUMN_ORDER.LABEL.STATE,
		minWidth: 120,
		formatter: (row: T) => <Tag type={ORDER_TAG[row.state]} content={row.state} />,
		filterMethod: (value: PurchaseOrderState, row: T) => row.state === value,
		filters: Object.values(ORDER_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_ORDER.KEY.SHIPPED_AT,
		label: COLUMN_ORDER.LABEL.SHIPPED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => (row.shippedAt === undefined ? "-" : formatDate(row.shippedAt)),
	},
	{
		field: COLUMN_ORDER.KEY.RECEIVED_AT,
		label: COLUMN_ORDER.LABEL.RECEIVED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => (row.receivedAt === undefined ? "-" : formatDate(row.receivedAt)),
	},
]);

/** 按订单编码、来源申请、供应商与关键字、供应商下拉过滤 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	return data.filter((row) => {
		if (supplierId.value !== 0 && row.supplierId !== supplierId.value) return false;
		if (text === "") return true;

		return [row.code, row.requisitionCode, row.supplierName].some((field) => field.toLowerCase().includes(text));
	});
});

/**
 * 统计某订单的商品行数
 *
 * @param orderId 订单主键
 *
 * @returns 商品行数
 */
function lineCount(orderId: number): number {
	return items.filter((item) => item.orderId === orderId).length;
}

/**
 * 完成履约：二次确认后置为已完成
 *
 * @param row 采购订单
 *
 * @returns 无内容
 */
async function handleComplete(row: T): Promise<void> {
	try {
		await useMessageBox().confirm("完成后订单将计入供应商绩效交付统计，确定完成吗？");
	} catch {
		return;
	}

	const { code, message } = await completeOrder(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 取消订单：二次确认后取消，仅待确认/待发货可操作，成功后列表随 liveQuery 自动刷新
 *
 * @param row 采购订单
 *
 * @returns 无内容
 */
async function handleCancel(row: T): Promise<void> {
	try {
		await useMessageBox().confirm(`确定取消采购订单「${row.code}」吗？取消后不可恢复。`);
	} catch {
		return;
	}

	const { code, message } = await cancelOrder(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
/**
 * 导出当前筛选的采购订单为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "采购订单",
			sheetName: "采购订单",
			columns: [
				{ header: "订单编码", key: "code", width: 22 },
				{ header: "供应商", key: "supplierName", width: 26 },
				{ header: "订单金额（元）", key: "totalAmount", width: 16 },
				{ header: "期望到货日", key: "expectDate", width: 16 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "发货时间", key: "shippedAt", width: 22 },
				{ header: "收货时间", key: "receivedAt", width: 22 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				supplierName: row.supplierName,
				totalAmount: row.totalAmount,
				expectDate: formatDate(row.expectDate, "YYYY-MM-DD"),
				state: row.state,
				shippedAt: row.shippedAt === undefined ? "" : formatDate(row.shippedAt),
				receivedAt: row.receivedAt === undefined ? "" : formatDate(row.receivedAt),
			})),
		});

		success("导出成功！");
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:cart-arrow-right" />
				<span>采购订单</span>
			</div>

			<div class="flex-center-x gap-2">
				<Select v-model="supplierId" :options="supplierOptions" placeholder="全部供应商" class="w-60" />
				<Input
					v-model="keyword"
					:delay="DEBOUNCE_TIME"
					:placeholder="`${COLUMN_ORDER.LABEL.CODE} / ${COLUMN_ORDER.LABEL.REQUISITION}`"
					class="max-w-50"
				/>
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
			</div>
		</div>

		<Table :schema="schema" :data="filteredData" :operation-width="480">
			<template #operation="{ row }">
				<Button
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === ORDER_INFO.STATE[0]"
					type="primary"
					v-perm="PERMISSION_CODE.ORDER_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="editRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === ORDER_INFO.STATE[2] || row.state === ORDER_INFO.STATE[6] || row.state === ORDER_INFO.STATE[8]"
					type="primary"
					v-perm="PERMISSION_CODE.ORDER_RECEIVE"
					:label="BUTTON_ATTR.RECEIVE.TEXT"
					:icon="BUTTON_ATTR.RECEIVE.ICON"
					@click="receiveRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === ORDER_INFO.STATE[3]"
					type="warning"
					v-perm="PERMISSION_CODE.ORDER_RECEIVE"
					:label="BUTTON_ATTR.COMPLETE.TEXT"
					:icon="BUTTON_ATTR.COMPLETE.ICON"
					@click="handleComplete(row as T)"
				/>
				<Button
					v-if="row.state === ORDER_INFO.STATE[5]"
					type="danger"
					v-perm="PERMISSION_CODE.ORDER_REORDER"
					label="重新下单"
					icon="mdi:refresh"
					@click="reorderRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === ORDER_INFO.STATE[0] || row.state === ORDER_INFO.STATE[1]"
					type="danger"
					v-perm="PERMISSION_CODE.ORDER_EDIT"
					label="取消"
					icon="mdi:cancel"
					@click="handleCancel(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Detail ref="detailRef" :items="items" :stockIns="stockIns" :returnOrders="returnOrders" />
	<Edit ref="editRef" :items="items" />
	<Receive ref="receiveRef" :items="items" />
	<Reorder ref="reorderRef" :suppliers="suppliers" />
</template>
