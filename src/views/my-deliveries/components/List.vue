<script setup lang="tsx">
import type { DeliveryRow, MovementRow, MyDeliveriesProps } from "./types";

import Detail from "./Detail.vue";
import {
	COLUMN_DELIVERY,
	COLUMN_MOVEMENT,
	COLUMN_RETURN,
	DELIVERY_TAG,
	MOVE_TAG,
	buildMovements,
	buildStatistic,
	formatRate,
	isOnTimeReceived,
	summarizeOrder,
} from "./helpers";

const props = defineProps<MyDeliveriesProps>();
const detailRef = ref<CommonExpose<PurchaseOrder>>();

/** 履约汇总指标 */
const statistic = computed(() => buildStatistic(props.orders, props.items));

/** 可供库存变动流水，按时间倒序 */
const movements = computed(() => buildMovements(props.stockIns, props.returns));

/** 履约台账行：订单 + 应收/实收/差异 + 按时标记，按创建时间倒序 */
const orderRows = computed(() =>
	props.orders
		.map((order) => ({
			id: order.id,
			order,
			state: order.state,
			...summarizeOrder(props.items, order.id),
			onTime: isOnTimeReceived(order),
			createdTime: order.createdAt?.getTime() ?? 0,
		}))
		.sort((a, b) => b.createdTime - a.createdTime),
);

/** 差异退货单，按生成时间倒序 */
const returnRows = computed(() =>
	[...props.returns].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)),
);

/** 履约台账列配置 */
const orderSchema: TableSchema[] = [
	{
		field: COLUMN_DELIVERY.KEY.CODE,
		label: COLUMN_DELIVERY.LABEL.CODE,
		minWidth: 160,
		formatter: (row: DeliveryRow) => row.order.code,
	},
	{
		field: COLUMN_DELIVERY.KEY.EXPECT_DATE,
		label: COLUMN_DELIVERY.LABEL.EXPECT_DATE,
		minWidth: 130,
		formatter: (row: DeliveryRow) => formatDate(row.order.expectDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_DELIVERY.KEY.SHIPPED_AT,
		label: COLUMN_DELIVERY.LABEL.SHIPPED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: DeliveryRow) =>
			row.order.shippedAt === undefined ? "-" : formatDate(row.order.shippedAt),
	},
	{
		field: COLUMN_DELIVERY.KEY.RECEIVED_AT,
		label: COLUMN_DELIVERY.LABEL.RECEIVED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: DeliveryRow) =>
			row.order.receivedAt === undefined ? "-" : formatDate(row.order.receivedAt),
	},
	{
		field: COLUMN_DELIVERY.KEY.ORDERED,
		label: COLUMN_DELIVERY.LABEL.ORDERED,
		minWidth: 110,
	},
	{
		field: COLUMN_DELIVERY.KEY.RECEIVED,
		label: COLUMN_DELIVERY.LABEL.RECEIVED,
		minWidth: 110,
		formatter: (row: DeliveryRow) =>
			row.order.receivedAt === undefined ? <span class="text-gray-400">-</span> : `${row.received}`,
	},
	{
		field: COLUMN_DELIVERY.KEY.DIFF,
		label: COLUMN_DELIVERY.LABEL.DIFF,
		minWidth: 110,
		sortable: true,
		formatter: (row: DeliveryRow) => {
			if (row.order.receivedAt === undefined) return <span class="text-gray-400">-</span>;

			return <span class={row.diff > 0 ? "font-semibold text-danger" : "text-gray-400"}>{row.diff}</span>;
		},
	},
	{
		field: COLUMN_DELIVERY.KEY.STATE,
		label: COLUMN_DELIVERY.LABEL.STATE,
		minWidth: 120,
		formatter: (row: DeliveryRow) => (
			<Tag type={DELIVERY_TAG[row.order.state]} content={row.order.state} />
		),
		filterMethod: (value: PurchaseOrderState, row: DeliveryRow) => row.order.state === value,
		filters: Object.values(ORDER_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_DELIVERY.KEY.ON_TIME,
		label: COLUMN_DELIVERY.LABEL.ON_TIME,
		minWidth: 110,
		formatter: (row: DeliveryRow) => {
			if (row.order.receivedAt === undefined) return <span class="text-gray-400">-</span>;

			return row.onTime ? <Tag type="success" content="按时" /> : <Tag type="danger" content="超期" />;
		},
	},
];

/** 差异退货单列配置 */
const returnSchema: TableSchema[] = [
	{
		field: COLUMN_RETURN.KEY.CODE,
		label: COLUMN_RETURN.LABEL.CODE,
		minWidth: 170,
	},
	{
		field: COLUMN_RETURN.KEY.ORDER,
		label: COLUMN_RETURN.LABEL.ORDER,
		minWidth: 160,
	},
	{
		field: COLUMN_RETURN.KEY.NAME,
		label: COLUMN_RETURN.LABEL.NAME,
		minWidth: 170,
	},
	{
		field: COLUMN_RETURN.KEY.SPEC,
		label: COLUMN_RETURN.LABEL.SPEC,
		minWidth: 150,
	},
	{
		field: COLUMN_RETURN.KEY.QUANTITY,
		label: COLUMN_RETURN.LABEL.QUANTITY,
		minWidth: 110,
		formatter: (row: ReturnOrder) => <span class="font-semibold text-danger">-{row.quantity}</span>,
	},
	{
		field: COLUMN_RETURN.KEY.REASON,
		label: COLUMN_RETURN.LABEL.REASON,
		minWidth: 180,
	},
	{
		field: COLUMN_RETURN.KEY.STATE,
		label: COLUMN_RETURN.LABEL.STATE,
		minWidth: 110,
		formatter: (row: ReturnOrder) => (
			<Tag
				type={row.state === RETURN_INFO.STATE[0] ? "warning" : row.state === RETURN_INFO.STATE[1] ? "success" : "info"}
				content={row.state}
			/>
		),
	},
	{
		field: COLUMN_RETURN.KEY.CREATED_AT,
		label: COLUMN_RETURN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: ReturnOrder) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
];

/** 可供库存变动列配置 */
const movementSchema: TableSchema[] = [
	{
		field: COLUMN_MOVEMENT.KEY.TIME,
		label: COLUMN_MOVEMENT.LABEL.TIME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: MovementRow) =>
			row.time === undefined ? "-" : formatDate(row.time),
	},
	{
		field: COLUMN_MOVEMENT.KEY.SOURCE,
		label: COLUMN_MOVEMENT.LABEL.SOURCE,
		minWidth: 120,
		formatter: (row: MovementRow) => (
			<Tag type={MOVE_TAG[row.source as keyof typeof MOVE_TAG]} content={row.source} />
		),
	},
	{
		field: COLUMN_MOVEMENT.KEY.CODE,
		label: COLUMN_MOVEMENT.LABEL.CODE,
		minWidth: 170,
	},
	{
		field: COLUMN_MOVEMENT.KEY.NAME,
		label: COLUMN_MOVEMENT.LABEL.NAME,
		minWidth: 170,
	},
	{
		field: COLUMN_MOVEMENT.KEY.SPEC,
		label: COLUMN_MOVEMENT.LABEL.SPEC,
		minWidth: 150,
	},
	{
		field: COLUMN_MOVEMENT.KEY.QUANTITY,
		label: COLUMN_MOVEMENT.LABEL.QUANTITY,
		minWidth: 110,
		formatter: (row: MovementRow) => (
			<span class={row.quantity > 0 ? "font-semibold text-success" : "font-semibold text-danger"}>
				{row.quantity > 0 ? `+${row.quantity}` : row.quantity}
			</span>
		),
	},
];
</script>

<template>
	<div class="m-5 flex-y gap-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-y gap-1">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:truck-delivery-outline" class="text-primary" />
					<span class="text-lg font-semibold">{{ props.supplierName }} · 履约与对账</span>
				</div>
				<span class="text-sm text-gray-400">
					应收 = 订单数量，实收 = 平台收货数量，差异部分由平台自动生成退货单并可跟踪处理进度
				</span>
			</div>
		</section>

		<section class="grid gap-5 lt-lg:grid-cols-2 lt-md:grid-cols-1 grid-cols-4">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">履约中订单</span>
				<span class="text-2xl font-semibold text-primary">{{ statistic.inProgress }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">已收货订单</span>
				<span class="text-2xl font-semibold">{{ statistic.receivedOrders }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">按时收货率</span>
				<span class="text-2xl font-semibold text-success">{{ formatRate(statistic.onTimeRate) }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">数量准确率</span>
				<span class="text-2xl font-semibold" :class="statistic.diffQuantity > 0 ? 'text-warning' : 'text-success'">
					{{ formatRate(statistic.accuracy) }}
				</span>
			</div>
		</section>

		<section class="flex-y gap-3 rounded-lg bg-white p-5">
			<div class="flex-center-x justify-between">
				<div class="flex-y">
					<span class="font-semibold">订单履约台账</span>
					<span class="text-xs text-gray-400">仅统计本供应商的采购订单，差异件数大于 0 的订单会同步生成退货单</span>
				</div>
				<Tag :type="statistic.diffQuantity > 0 ? 'danger' : 'success'" :content="`差异 ${statistic.diffQuantity} 件`" />
			</div>

			<Table :schema="orderSchema" :data="orderRows" :operation-width="120">
				<template #operation="{ row }">
					<Button
						type="success"
						:label="BUTTON_ATTR.DETAIL.TEXT"
						:icon="BUTTON_ATTR.DETAIL.ICON"
						@click="detailRef?.open((row as DeliveryRow).order)"
					/>
				</template>
			</Table>
		</section>

		<section class="grid gap-5 lt-lg:grid-cols-1 grid-cols-2">
			<div class="flex-y gap-3 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<span class="font-semibold">差异退货单</span>
					<Tag type="danger" :content="`${returnRows.length} 单`" />
				</div>
				<span class="text-xs text-gray-400">收货数量少于订单数量时按订单行自动生成，处理进度由平台在退货管理中更新</span>
				<Table :schema="returnSchema" :data="returnRows" :pagination="false" />
			</div>

			<div class="flex-y gap-3 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<span class="font-semibold">可供库存变动记录</span>
					<Tag type="info" :content="`${movements.length} 条`" />
				</div>
				<span class="text-xs text-gray-400">收货入库增加可供量、差异退货减少可供量，按发生时间倒序排列</span>
				<Table :schema="movementSchema" :data="movements" :pagination="false" />
			</div>
		</section>
	</div>

	<Detail ref="detailRef" :items="props.items" :returns="props.returns" :stockIns="props.stockIns" />
</template>
