<script setup lang="tsx" generic="T extends PurchaseOrder">
import type { MyOrdersProps } from "./types";

import Detail from "./Detail.vue";
import Ship from "./Ship.vue";
import { COLUMN_MY_ORDERS, MY_ORDER_TAG, confirmOrder, rejectOrder } from "./helpers";

const { error, success } = useMessage();
const { data, items, supplierId } = defineProps<MyOrdersProps>();
const detailRef = ref<CommonExpose<T>>();
const shipRef = ref<CommonExpose<T>>();

const schema = computed<TableSchema[]>(() => [
	{
		field: COLUMN_MY_ORDERS.KEY.CODE,
		label: COLUMN_MY_ORDERS.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.REQUISITION,
		label: COLUMN_MY_ORDERS.LABEL.REQUISITION,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.EXPECT_DATE,
		label: COLUMN_MY_ORDERS.LABEL.EXPECT_DATE,
		minWidth: 140,
		sortable: true,
		formatter: (row: T) => formatDate(row.expectDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.AMOUNT,
		label: COLUMN_MY_ORDERS.LABEL.AMOUNT,
		minWidth: 150,
		formatter: (row: T) => `¥${row.totalAmount.toFixed(2)}`,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.STATE,
		label: COLUMN_MY_ORDERS.LABEL.STATE,
		minWidth: 120,
		formatter: (row: T) => <Tag type={MY_ORDER_TAG[row.state]} content={row.state} />,
		filterMethod: (value: PurchaseOrderState, row: T) => row.state === value,
		filters: Object.values(ORDER_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.CONFIRMED_AT,
		label: COLUMN_MY_ORDERS.LABEL.CONFIRMED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => (row.confirmedAt === undefined ? "-" : formatDate(row.confirmedAt)),
	},
	{
		field: COLUMN_MY_ORDERS.KEY.SHIPPED_AT,
		label: COLUMN_MY_ORDERS.LABEL.SHIPPED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => (row.shippedAt === undefined ? "-" : formatDate(row.shippedAt)),
	},
]);

/**
 * 确认订单：确认后进入待发货状态
 *
 * @param row 采购订单
 *
 * @returns 无内容
 */
async function handleConfirm(row: T): Promise<void> {
	try {
		await useMessageBox().confirm("确认接单后请按期望到货日安排发货，确定确认吗？");
	} catch {
		return;
	}

	const { code, message } = await confirmOrder(row.id, supplierId);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 拒绝订单：必须填写拒绝原因
 *
 * @param row 采购订单
 *
 * @returns 无内容
 */
async function handleReject(row: T): Promise<void> {
	const input = (await useMessageBox()
		.prompt("请输入拒绝原因", "拒绝订单", {
			inputPlaceholder: "请填写拒绝原因",
			inputValidator: (value: string) => (value !== null && value.trim() !== "" ? true : "请填写拒绝原因"),
		})
		.catch(() => undefined)) as Optional<{ value?: string }>;

	if (input === undefined) return;

	const { code, message } = await rejectOrder(row.id, supplierId, input.value ?? "");

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 是否展示发货入口：待发货、部分发货或部分收货且仍有未发数量时可继续发货
 *
 * @param row 采购订单
 *
 * @returns 存在剩余可发数量返回 true
 */
function canShip(row: T): boolean {
	const allowed =
		row.state === ORDER_INFO.STATE[1] || row.state === ORDER_INFO.STATE[8] || row.state === ORDER_INFO.STATE[6];

	return allowed && items.some((item) => item.orderId === row.id && item.shippedQuantity < item.quantity);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="mb-5 flex-center-x gap-2">
			<Icon icon="mdi:clipboard-text-outline" />
			<span class="font-semibold">我的订单</span>
			<span class="text-(sm gray-400)">（仅展示本供应商的采购订单）</span>
		</div>

		<Table :schema="schema" :data="data" :operation-width="300">
			<template #operation="{ row }">
				<Button
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as T)"
				/>
				<template v-if="row.state === ORDER_INFO.STATE[0]">
					<Button type="primary" icon="mdi:check-bold" label="确认" @click="handleConfirm(row as T)" />
					<Button type="danger" :label="BUTTON_ATTR.REJECT.TEXT" @click="handleReject(row as T)" />
				</template>
				<Button
					v-if="canShip(row as T)"
					type="primary"
					:label="BUTTON_ATTR.SHIP.TEXT"
					:icon="BUTTON_ATTR.SHIP.ICON"
					@click="shipRef?.open(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Detail ref="detailRef" :items="items" />
	<Ship ref="shipRef" :supplierId="supplierId" />
</template>
