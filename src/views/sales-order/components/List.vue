<script setup lang="ts">
import type { SalesOrderProps } from "./types";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_SALES_ORDER, cancelSalesOrder, deleteSalesOrder, generateOutbound } from "./helpers";
import Tag from "@/components/Tag/Tag.vue";

const { error, success } = useMessage();
const { data, items, customers, skuOptions } = defineProps<SalesOrderProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<SalesOrder>>();
const detailRef = ref<CommonExpose<SalesOrder>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 按订单号、客户、商品名称过滤订单 */
const filtered = computed<SalesOrder[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) => {
		const names = items.filter((item) => item.orderId === row.id).map((item) => item.name);

		return [row.code, row.customerName, ...names].some((field) => field.toLowerCase().includes(text.value));
	});
});

/** 汇总：订单总数、已确认待出库数、进行中（已生成出库/已完成）数、有效订单金额（已取消不计入，避免虚增） */
const summary = computed(() => ({
	total: data.length,
	pending: data.filter((row) => row.state === SALES_ORDER_INFO.STATE[2]).length,
	shipping: data.filter((row) => row.state === SALES_ORDER_INFO.STATE[6] || row.state === SALES_ORDER_INFO.STATE[4])
		.length,
	amount: roundAmount(
		data.filter((row) => row.state !== SALES_ORDER_INFO.STATE[5]).reduce((sum, row) => sum + row.totalAmount, 0),
	),
}));

/** 状态下拉：排除历史保留位（待审核 / 已驳回 / 已出库），避免出现永远无数据的筛选项 */
const STATE_OPTIONS = [
	SALES_ORDER_INFO.STATE[2],
	SALES_ORDER_INFO.STATE[6],
	SALES_ORDER_INFO.STATE[4],
	SALES_ORDER_INFO.STATE[5],
];

const columns: TableSchema[] = [
	{
		field: COLUMN_SALES_ORDER.KEY.CODE,
		label: COLUMN_SALES_ORDER.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_SALES_ORDER.KEY.CUSTOMER,
		label: COLUMN_SALES_ORDER.LABEL.CUSTOMER,
		minWidth: 160,
		filterMethod: (value: string, row: SalesOrder) => row.customerId === Number(value),
		filters: customers.map((customer) => ({ value: String(customer.id), text: customer.name })),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.STATE,
		label: COLUMN_SALES_ORDER.LABEL.STATE,
		minWidth: 100,
		formatter: (row: SalesOrder) => h(Tag, { type: SALES_ORDER_STATE_TAG[row.state], content: row.state }),
		filterMethod: (value: SalesOrderState, row: SalesOrder) => row.state === value,
		filters: STATE_OPTIONS.map((value) => ({ value, text: value })),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.TOTAL_AMOUNT,
		label: COLUMN_SALES_ORDER.LABEL.TOTAL_AMOUNT,
		minWidth: 120,
		formatter: (row: SalesOrder) => `¥ ${row.totalAmount.toFixed(2)}`,
	},
	{
		field: COLUMN_SALES_ORDER.KEY.ORDER_AT,
		label: COLUMN_SALES_ORDER.LABEL.ORDER_AT,
		minWidth: 110,
		formatter: (row: SalesOrder) => (row.orderAt === undefined ? "-" : formatDate(row.orderAt)),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.EXPECT_DATE,
		label: COLUMN_SALES_ORDER.LABEL.EXPECT_DATE,
		minWidth: 110,
		formatter: (row: SalesOrder) => (row.expectDate === undefined ? "-" : formatDate(row.expectDate)),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.OUTBOUND_CODE,
		label: COLUMN_SALES_ORDER.LABEL.OUTBOUND_CODE,
		minWidth: 150,
		formatter: (row: SalesOrder) => row.outboundCode ?? "-",
	},
	{
		field: COLUMN_SALES_ORDER.KEY.OPERATOR,
		label: COLUMN_SALES_ORDER.LABEL.OPERATOR,
		minWidth: 100,
	},
];

/**
 * 生成出库单：二次确认后调用，成功后订单自动流转为「已生成出库」
 *
 * @param row 当前订单行
 *
 * @returns 无内容
 */
async function handleGenerate(row: SalesOrder): Promise<void> {
	try {
		await useMessageBox().confirm(`确定为销售订单「${row.code}」生成出库单吗？生成后不可撤销。`);
	} catch {
		return;
	}

	const { code, message } = await generateOutbound(row.id);

	if (code === HTTP_CODE.CREATED) success(message);
	else error(message);
}

/**
 * 取消订单：二次确认后调用，仅已确认且未生成出库单的订单可取消
 *
 * @param row 当前订单行
 *
 * @returns 无内容
 */
async function handleCancel(row: SalesOrder): Promise<void> {
	try {
		await useMessageBox().confirm(`确定取消销售订单「${row.code}」吗？取消后不可恢复。`);
	} catch {
		return;
	}

	const { code, message } = await cancelSalesOrder(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 删除订单：二次确认后调用，仅已确认且未生成出库单的订单可删除
 *
 * @param row 当前订单行
 *
 * @returns 无内容
 */
async function handleDelete(row: SalesOrder): Promise<void> {
	try {
		await useMessageBox().confirm(`确定删除销售订单「${row.code}」吗？删除后不可恢复。`);
	} catch {
		return;
	}

	const { code, message } = await deleteSalesOrder(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
/**
 * 导出当前筛选的销售订单为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "销售订单",
			sheetName: "销售订单",
			columns: [
				{ header: "订单号", key: "code", width: 22 },
				{ header: "客户", key: "customerName", width: 26 },
				{ header: "订单金额（元）", key: "totalAmount", width: 16 },
				{ header: "下单日期", key: "orderAt", width: 16 },
				{ header: "期望发货日", key: "expectDate", width: 16 },
				{ header: "状态", key: "state", width: 14 },
				{ header: "出库单号", key: "outboundCode", width: 22 },
			],
			rows: filtered.value.map((row) => ({
				code: row.code,
				customerName: row.customerName,
				totalAmount: row.totalAmount,
				orderAt: row.orderAt === undefined ? "" : formatDate(row.orderAt, "YYYY-MM-DD"),
				expectDate: row.expectDate === undefined ? "" : formatDate(row.expectDate, "YYYY-MM-DD"),
				state: row.state,
				outboundCode: row.outboundCode ?? "",
			})),
		});

		success("导出成功！");
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="flex-y m-5 gap-5">
		<div class="grid grid-cols-4 gap-5">
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">订单总数</div>
				<div class="text-24px mt-1 font-semibold">{{ summary.total }}</div>
			</div>
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">待生成出库</div>
				<div class="text-24px text-warning mt-1 font-semibold">{{ summary.pending }}</div>
			</div>
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">已生成出库 / 已完成</div>
				<div class="text-24px text-success mt-1 font-semibold">{{ summary.shipping }}</div>
			</div>
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">有效订单金额</div>
				<div class="text-24px mt-1 font-semibold">¥ {{ summary.amount.toFixed(2) }}</div>
			</div>
		</div>
	</div>

	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<div class="flex-center-x">
				<Button
					v-perm="PERMISSION_CODE.SALES_ORDER_ADD"
					type="primary"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
			</div>
			<Input v-model="keyword" :delay="DELAY_TIME" placeholder="搜索订单号 / 客户 / 商品名称" class="w-60" />
		</div>

		<Table :schema="columns" :data="filtered" :operation-width="400">
			<template #operation="{ row }">
				<template v-if="row.state === SALES_ORDER_INFO.STATE[2]">
					<Button text label="详情" @click="detailRef?.open(row as SalesOrder)" />
					<Button
						v-perm="PERMISSION_CODE.SALES_ORDER_EDIT"
						text
						label="编辑"
						@click="writeRef?.open(row as SalesOrder)"
					/>
					<Button
						v-perm="PERMISSION_CODE.SALES_ORDER_OUTBOUND"
						text
						label="生成出库单"
						type="success"
						@click="handleGenerate(row as SalesOrder)"
					/>
					<Button
						v-perm="PERMISSION_CODE.SALES_ORDER_CANCEL"
						text
						label="取消"
						@click="handleCancel(row as SalesOrder)"
					/>
					<Button
						v-perm="PERMISSION_CODE.SALES_ORDER_DELETE"
						text
						label="删除"
						type="danger"
						@click="handleDelete(row as SalesOrder)"
					/>
				</template>
				<template v-else-if="row.state === SALES_ORDER_INFO.STATE[6]">
					<Button text label="详情" @click="detailRef?.open(row as SalesOrder)" />
					<span class="text-sm text-gray-400">已生成出库单，待确认出库</span>
				</template>
				<template v-else>
					<Button text label="详情" @click="detailRef?.open(row as SalesOrder)" />
				</template>
			</template>
		</Table>
	</div>

	<Detail ref="detailRef" :items="items" />
	<Write ref="writeRef" :customers="customers" :sku-options="skuOptions" />
</template>
