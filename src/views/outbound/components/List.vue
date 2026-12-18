<script setup lang="ts">
import type { OutboundProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_OUTBOUND, OUTBOUND_TAG, confirmOutbound, deleteOutbound } from "./helpers";

const { error, success } = useMessage();
const { data, items, slots, customers } = defineProps<OutboundProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<Outbound>>();
const detailRef = ref<CommonExpose<Outbound>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 出库汇总：单据数、待出库数、本月出库数量、出库库位数 */
const summary = computed(() => {
	const monthIds = new Set(
		data
			.filter(
				(row) =>
					row.state === OUTBOUND_INFO.STATE[1] &&
					row.outboundAt !== undefined &&
					dayjs(row.outboundAt).isSame(dayjs(), "month"),
			)
			.map((row) => row.id),
	);
	const finished = items.filter((item) => monthIds.has(item.outboundId));

	return {
		total: data.length,
		pending: data.filter((row) => row.state === OUTBOUND_INFO.STATE[0]).length,
		monthQuantity: finished.reduce((sum, item) => sum + item.quantity, 0),
		slotCount: new Set(finished.map((item) => item.slotId)).size,
	};
});

/** 按单号、出库对象、商品名称过滤出库单 */
const filteredData = computed<Outbound[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) => {
		const names = items.filter((item) => item.outboundId === row.id).map((item) => item.name);

		return [row.code, row.target, ...names].some((field) => field.toLowerCase().includes(text.value));
	});
});

const schema: TableSchema[] = [
	{
		field: COLUMN_OUTBOUND.KEY.CODE,
		label: COLUMN_OUTBOUND.LABEL.CODE,
		minWidth: 150,
	},
	{
		field: COLUMN_OUTBOUND.KEY.TYPE,
		label: COLUMN_OUTBOUND.LABEL.TYPE,
		minWidth: 120,
		filterMethod: (value: OutboundType, row: Outbound) => row.type === value,
		filters: Object.values(OUTBOUND_INFO.TYPE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_OUTBOUND.KEY.STATE,
		label: COLUMN_OUTBOUND.LABEL.STATE,
		minWidth: 110,
		formatter: (row: Outbound) => h(Tag, { type: OUTBOUND_TAG[row.state], content: row.state }),
		filterMethod: (value: OutboundState, row: Outbound) => row.state === value,
		filters: Object.values(OUTBOUND_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_OUTBOUND.KEY.TARGET,
		label: COLUMN_OUTBOUND.LABEL.TARGET,
		minWidth: 200,
	},
	{
		field: COLUMN_OUTBOUND.KEY.SALES_ORDER,
		label: COLUMN_OUTBOUND.LABEL.SALES_ORDER,
		minWidth: 150,
		formatter: (row: Outbound) => row.salesOrderCode ?? "-",
	},
	{
		field: COLUMN_OUTBOUND.KEY.LINES,
		label: COLUMN_OUTBOUND.LABEL.LINES,
		minWidth: 110,
		formatter: (row: Outbound) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_OUTBOUND.KEY.QUANTITY,
		label: COLUMN_OUTBOUND.LABEL.QUANTITY,
		minWidth: 120,
		formatter: (row: Outbound) => `${totalQuantity(row.id)}`,
	},
	{
		field: COLUMN_OUTBOUND.KEY.AMOUNT,
		label: COLUMN_OUTBOUND.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: Outbound) => `¥ ${row.totalAmount.toFixed(2)}`,
	},
	{
		field: COLUMN_OUTBOUND.KEY.OPERATOR,
		label: COLUMN_OUTBOUND.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_OUTBOUND.KEY.OUTBOUND_AT,
		label: COLUMN_OUTBOUND.LABEL.OUTBOUND_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Outbound) => (row.outboundAt === undefined ? "-" : formatDate(row.outboundAt)),
	},
	{
		field: COLUMN_OUTBOUND.KEY.CREATED_AT,
		label: COLUMN_OUTBOUND.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Outbound) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
];

/**
 * 统计出库单的商品行数
 *
 * @param outboundId 出库单主键
 *
 * @returns 商品行数
 */
function lineCount(outboundId: number): number {
	return items.filter((item) => item.outboundId === outboundId).length;
}

/**
 * 统计出库单的出库数量
 *
 * @param outboundId 出库单主键
 *
 * @returns 数量合计
 */
function totalQuantity(outboundId: number): number {
	return items.filter((item) => item.outboundId === outboundId).reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * 确认出库：二次确认后扣减库位与库存
 *
 * @param row 出库单
 *
 * @returns 无内容
 */
async function handleConfirm(row: Outbound): Promise<void> {
	try {
		await useMessageBox().confirm("确认出库后将扣减对应库位数量与平台库存，确定出库吗？");
	} catch {
		return;
	}

	const { code, message } = await confirmOutbound(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 删除出库单：仅待出库可删除
 *
 * @param row 出库单
 *
 * @returns 无内容
 */
async function handleDelete(row: Outbound): Promise<void> {
	try {
		await useMessageBox().confirm(`删除后不可恢复，确定删除出库单 ${row.code} 吗？`);
	} catch {
		return;
	}

	const { code, message } = await deleteOutbound(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
/**
 * 导出当前筛选的出库单为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "出库单",
			sheetName: "出库单",
			columns: [
				{ header: "出库单号", key: "code", width: 22 },
				{ header: "出库类型", key: "type", width: 14 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "出库对象", key: "target", width: 26 },
				{ header: "出库金额（元）", key: "totalAmount", width: 16 },
				{ header: "出库时间", key: "outboundAt", width: 22 },
				{ header: "操作人", key: "operatorName", width: 14 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				type: row.type,
				state: row.state,
				target: row.target,
				totalAmount: row.totalAmount,
				outboundAt: row.outboundAt === undefined ? "" : formatDate(row.outboundAt),
				operatorName: row.operatorName,
			})),
		});

		success("导出成功！");
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:package-up" />
				<span>出库管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="单号 / 出库对象 / 商品" class="max-w-60" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.OUTBOUND_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">出库单数</span>
				<span class="text-2xl font-semibold">{{ summary.total }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">待出库单数</span>
				<span class="text-2xl font-semibold text-warning">{{ summary.pending }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">本月出库数量</span>
				<span class="text-2xl font-semibold text-primary">{{ summary.monthQuantity }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">本月出库库位</span>
				<span class="text-2xl font-semibold">{{ summary.slotCount }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white p-5">
			<Table :schema="schema" :data="filteredData" :operation-width="330">
				<template #operation="{ row }">
					<Button
						type="success"
						:label="BUTTON_ATTR.DETAIL.TEXT"
						:icon="BUTTON_ATTR.DETAIL.ICON"
						@click="detailRef?.open(row as Outbound)"
					/>
					<template v-if="row.state === OUTBOUND_INFO.STATE[0]">
						<Button
							type="primary"
							v-perm="PERMISSION_CODE.OUTBOUND_CONFIRM"
							label="确认出库"
							icon="mdi:package-variant-closed-check"
							@click="handleConfirm(row as Outbound)"
						/>
						<Button
							v-if="row.salesOrderId === undefined"
							type="warning"
							v-perm="PERMISSION_CODE.OUTBOUND_ADD"
							:label="BUTTON_ATTR.EDIT.TEXT"
							:icon="BUTTON_ATTR.EDIT.ICON"
							@click="writeRef?.open(row as Outbound)"
						/>
						<Button
							type="danger"
							v-perm="PERMISSION_CODE.OUTBOUND_ADD"
							label="删除"
							icon="mdi:trash-can-outline"
							@click="handleDelete(row as Outbound)"
						/>
					</template>
				</template>
			</Table>
		</section>
	</div>

	<Write ref="writeRef" :slots="slots" :customers="customers" />
	<Detail ref="detailRef" :items="items" />
</template>
