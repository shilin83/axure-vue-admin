<script setup lang="tsx">
import type { DashboardProps } from "./types";

import {
	ORDER_TAG,
	TODO_TAG,
	countOrderItems,
	getMonthlyAwardAmount,
	getMonthlyReturns,
	getPendingInquiries,
	getStockWarnings,
	groupOrders,
	isOverdueArrival,
	isUrgentDeadline,
} from "./helpers";

const props = defineProps<DashboardProps>();

const today = computed(() => dayjs().format("YYYY年MM月DD日"));

/** 待报价询价单 */
const pendingInquiries = computed(() => getPendingInquiries(props.inquiries, props.quotes, props.supplierId));

/** 订单待办分组 */
const orderGroups = computed(() => groupOrders(props.orders));

/** 订单待办：待确认 + 待发货 */
const orderTodos = computed(() => [...orderGroups.value.pendingConfirm, ...orderGroups.value.pendingShip]);

/** 本月退货单与退货数量 */
const monthlyReturns = computed(() => getMonthlyReturns(props.returns));
const monthlyReturnQuantity = computed(() => monthlyReturns.value.reduce((sum, row) => sum + row.quantity, 0));

/** 库存预警商品 */
const stockWarnings = computed(() => getStockWarnings(props.goods));

/** 本月中标金额 */
const monthlyAward = computed(() => getMonthlyAwardAmount(props.inquiries, props.quotes, props.supplierId));

/** 待办总数：仅统计需要供应商主动处理的三类单据 */
const todoCount = computed(
	() => pendingInquiries.value.length + orderGroups.value.pendingConfirm.length + orderGroups.value.pendingShip.length,
);

/** 最近 5 条订单，按创建时间倒序 */
const recentOrders = computed(() =>
	[...props.orders]
		.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
		.slice(0, 5),
);

/** 库存预警列表列配置 */
const stockSchema: TableSchema[] = [
	{ field: "code", label: "供货货号", minWidth: 140 },
	{ field: "name", label: "商品名称", minWidth: 180 },
	{ field: "spec", label: "规格", minWidth: 160 },
	{
		field: "stock",
		label: "可供库存",
		minWidth: 110,
		formatter: (row: SupplierGoods) => <span class="font-semibold text-danger">{row.stock}</span>,
	},
	{ field: "minOrder", label: "起订量", minWidth: TABLE_COLUMN.WIDTH.DEFAULT },
];

/** 最近订单列表列配置 */
const orderSchema: TableSchema[] = [
	{ field: "code", label: "订单编码", minWidth: 160 },
	{
		field: "items",
		label: "商品行数",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: PurchaseOrder) => `${countOrderItems(props.items, row.id)}`,
	},
	{
		field: "totalAmount",
		label: "订单金额",
		minWidth: 140,
		formatter: (row: PurchaseOrder) => `¥${row.totalAmount.toFixed(2)}`,
	},
	{
		field: "state",
		label: "状态",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: PurchaseOrder) => <Tag type={ORDER_TAG[row.state]} content={row.state} />,
	},
	{
		field: "createdAt",
		label: "创建时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: PurchaseOrder) => formatDate(row.createdAt ?? new Date()),
	},
];
</script>

<template>
	<div class="m-5 flex-y gap-5">
		<section class="rounded-lg bg-white p-5">
			<div class="flex-y gap-1">
				<span class="text-xl font-semibold">{{ props.supplierName }}，您好</span>
				<span class="text-sm text-gray-400">
					{{ today }} · 当前共有
					<span class="font-semibold text-primary">{{ todoCount }}</span>
					项待办需要处理
				</span>
			</div>
		</section>

		<section class="grid gap-5 lt-lg:grid-cols-2 lt-md:grid-cols-1 grid-cols-4">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">待办总数</span>
				<span class="text-2xl font-semibold text-primary">{{ todoCount }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">待报价询价</span>
				<span class="text-2xl font-semibold text-warning">{{ pendingInquiries.length }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">待确认 / 待发货</span>
				<span class="text-2xl font-semibold">
					{{ orderGroups.pendingConfirm.length }}
					<span class="text-sm text-gray-400">/ {{ orderGroups.pendingShip.length }}</span>
				</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">本月中标金额</span>
				<span class="text-2xl font-semibold text-success">¥{{ monthlyAward.toFixed(2) }}</span>
			</div>
		</section>

		<section class="grid gap-5 lt-lg:grid-cols-1 grid-cols-3">
			<div class="flex-y gap-4 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2.5">
						<div class="h-8 w-8 flex-center rounded-lg bg-amber-50 text-amber-500">
							<Icon icon="mdi:file-document-edit-outline" :width="18" :height="18" />
						</div>
						<div class="flex-y">
							<span class="text-sm leading-5 font-semibold">报价待办</span>
							<span class="text-xs leading-4 text-gray-400">等待提交报价的询价单</span>
						</div>
					</div>
					<Tag :type="TODO_TAG.PENDING_QUOTE" :content="`${pendingInquiries.length} 项`" />
				</div>

				<div
					v-if="pendingInquiries.length === 0"
					class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-gray-200 py-7"
				>
					<Icon icon="mdi:check-circle-outline" :width="22" :height="22" class="text-gray-300" />
					<span class="text-xs text-gray-400">暂无待报价询价</span>
				</div>

				<div v-else class="flex-y gap-2">
					<div
						v-for="row in pendingInquiries.slice(0, 4)"
						:key="row.id"
						class="flex-y gap-1.5 rounded-lg bg-gray-50 px-3 py-2.5 transition-colors hover:bg-gray-100"
					>
						<div class="flex-center-x justify-between gap-2">
							<span class="truncate text-sm font-medium">{{ row.title }}</span>
							<Tag v-if="isUrgentDeadline(row)" type="danger" content="即将截止" />
						</div>
						<span class="text-xs text-gray-400">
							{{ row.code }} · 截止 {{ formatDate(row.deadline, "MM-DD HH:mm") }}
						</span>
					</div>
				</div>
			</div>

			<div class="flex-y gap-4 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2.5">
						<div class="h-8 w-8 flex-center rounded-lg bg-blue-50 text-blue-500">
							<Icon icon="mdi:clipboard-text-outline" :width="18" :height="18" />
						</div>
						<div class="flex-y">
							<span class="text-sm leading-5 font-semibold">订单待办</span>
							<span class="text-xs leading-4 text-gray-400">待确认与待发货的采购订单</span>
						</div>
					</div>
					<Tag :type="TODO_TAG.PENDING_CONFIRM" :content="`${orderTodos.length} 项`" />
				</div>

				<div
					v-if="orderTodos.length === 0"
					class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-gray-200 py-7"
				>
					<Icon icon="mdi:check-circle-outline" :width="22" :height="22" class="text-gray-300" />
					<span class="text-xs text-gray-400">暂无待处理订单</span>
				</div>

				<div v-else class="flex-y gap-2">
					<div
						v-for="row in orderTodos.slice(0, 4)"
						:key="row.id"
						class="flex-y gap-1.5 rounded-lg bg-gray-50 px-3 py-2.5 transition-colors hover:bg-gray-100"
					>
						<div class="flex-center-x justify-between gap-2">
							<span class="text-sm font-medium">{{ row.code }}</span>
							<Tag
								:type="row.state === ORDER_INFO.STATE[0] ? TODO_TAG.PENDING_CONFIRM : TODO_TAG.PENDING_SHIP"
								:content="row.state"
							/>
						</div>
						<span class="text-xs text-gray-400">
							期望到货 {{ formatDate(row.expectDate, "YYYY-MM-DD") }} · ¥{{ row.totalAmount.toFixed(2) }}
						</span>
					</div>
				</div>
			</div>

			<div class="flex-y gap-4 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2.5">
						<div class="h-8 w-8 flex-center rounded-lg bg-slate-100 text-slate-500">
							<Icon icon="mdi:truck-fast-outline" :width="18" :height="18" />
						</div>
						<div class="flex-y">
							<span class="text-sm leading-5 font-semibold">履约提醒</span>
							<span class="text-xs leading-4 text-gray-400">在途运输与收货差异</span>
						</div>
					</div>
					<Tag type="info" :content="`${orderGroups.inTransit.length} 单在途`" />
				</div>

				<div
					v-if="orderGroups.inTransit.length === 0"
					class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-gray-200 py-7"
				>
					<Icon icon="mdi:check-circle-outline" :width="22" :height="22" class="text-gray-300" />
					<span class="text-xs text-gray-400">暂无在途订单</span>
				</div>

				<div v-else class="flex-y gap-2">
					<div
						v-for="row in orderGroups.inTransit.slice(0, 3)"
						:key="row.id"
						class="flex-y gap-1.5 rounded-lg bg-gray-50 px-3 py-2.5 transition-colors hover:bg-gray-100"
					>
						<div class="flex-center-x justify-between gap-2">
							<span class="text-sm font-medium">{{ row.code }}</span>
							<Tag v-if="isOverdueArrival(row)" type="danger" content="已超期" />
						</div>
						<span class="text-xs text-gray-400">
							{{ row.carrier }} · {{ row.trackingNo }} · 预计到货
							{{ row.estimatedArrival === null ? "-" : formatDate(row.estimatedArrival, "YYYY-MM-DD") }}
						</span>
					</div>
				</div>

				<div class="flex-center-x mt-auto gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-xs text-gray-500">
					<Icon icon="mdi:package-variant-remove" :width="16" :height="16" class="shrink-0 text-gray-400" />
					<span>本月退货 {{ monthlyReturns.length }} 单 / {{ monthlyReturnQuantity }} 件，如有差异请及时联系采购员</span>
				</div>
			</div>
		</section>

		<section class="grid gap-5 lt-lg:grid-cols-1 grid-cols-2">
			<div class="flex-y gap-3 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<span class="font-semibold">可供库存偏低</span>
					<Tag type="warning" :content="`${stockWarnings.length} 个商品`" />
				</div>
				<span class="text-xs text-gray-400">以下商品的可供库存已低于起订量，请及时补货或更新可供量</span>
				<Table :schema="stockSchema" :data="stockWarnings" :pagination="false" />
			</div>

			<div class="flex-y gap-3 rounded-lg bg-white p-5">
				<span class="font-semibold">最近订单</span>
				<Table :schema="orderSchema" :data="recentOrders" :pagination="false" />
			</div>
		</section>
	</div>
</template>
