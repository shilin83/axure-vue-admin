<script setup lang="tsx">
import type { ListProps } from "./types";

import { uniq } from "es-toolkit/array";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_PERFORMANCE, LEVEL_TAG, formatDeviation, isWithinCorrectionWindow } from "./helpers";

const { data, suppliers } = defineProps<ListProps>();
const keyword = ref<string>("");
const period = ref<string>("");
const writeRef = ref<CommonExpose<SupplierPerformance>>();
const detailRef = ref<CommonExpose<SupplierPerformance>>();

/** 周期筛选选项：由已有考核数据去重后倒序生成 */
const periodOptions = computed(() => [
	{
		id: 0,
		label: "全部周期",
		value: "",
	},
	...uniq(data.map((item) => item.period))
		.sort((a, b) => b.localeCompare(a))
		.map((value) => ({
			id: 0,
			label: value,
			value,
		})),
]);

/** 五维得分展示文本 */
function scoreText(row: SupplierPerformance): string {
	return `响应 ${row.responseScore} / 中标 ${row.awardScore} / 价格 ${row.priceScore} / 交付 ${row.deliveryScore} / 质量 ${row.qualityScore}`;
}

const schema = computed<TableSchema[]>(() => [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.PERIOD,
		label: COLUMN_PERFORMANCE.LABEL.PERIOD,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		sortable: true,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.SUPPLIER_NAME,
		label: COLUMN_PERFORMANCE.LABEL.SUPPLIER_NAME,
		minWidth: 240,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.INVITED,
		label: "邀约 / 报价 / 中标",
		minWidth: 160,
		formatter: (row: SupplierPerformance) => `${row.invitedCount} / ${row.quotedCount} / ${row.awardedCount}`,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DEVIATION,
		label: COLUMN_PERFORMANCE.LABEL.DEVIATION,
		minWidth: 140,
		sortable: true,
		formatter: (row: SupplierPerformance) => formatDeviation(row.priceDeviation),
	},
	{
		field: "scoreText",
		label: "五维得分",
		minWidth: 360,
		formatter: (row: SupplierPerformance) => scoreText(row),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.TOTAL,
		label: COLUMN_PERFORMANCE.LABEL.TOTAL,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		sortable: true,
		formatter: (row: SupplierPerformance) => row.totalScore.toFixed(1),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.LEVEL,
		label: COLUMN_PERFORMANCE.LABEL.LEVEL,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: SupplierPerformance) => <Tag type={LEVEL_TAG[row.level]} content={row.level} />,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.EVALUATOR,
		label: COLUMN_PERFORMANCE.LABEL.EVALUATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.EVALUATED_AT,
		label: COLUMN_PERFORMANCE.LABEL.EVALUATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: SupplierPerformance) => formatDate(row.evaluatedAt),
	},
]);

/** 按周期与供应商名称过滤考核记录 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	return data.filter((item) => {
		if (period.value !== "" && item.period !== period.value) return false;
		if (text === "") return true;

		return item.supplierName.toLowerCase().includes(text);
	});
});
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.PERFORMANCE_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>

			<div class="flex-center-x gap-3">
				<Select
					v-model="period"
					:options="periodOptions"
					:clearable="false"
					placeholder="全部周期"
					class="w-40"
				/>
				<Input
					v-model="keyword"
					:delay="DEBOUNCE_TIME"
					:placeholder="COLUMN_PERFORMANCE.LABEL.SUPPLIER_NAME"
					class="max-w-50"
				/>
			</div>
		</div>

		<Table :schema="schema" :data="filteredData" :operation-width="240">
			<template #operation="{ row }">
				<Button
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as SupplierPerformance)"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.PERFORMANCE_EDIT"
					label="重新考核"
					icon="mdi:refresh"
					:disabled="!isWithinCorrectionWindow(row.period)"
					:title="isWithinCorrectionWindow(row.period) ? '' : '已超过更正窗口（次月前 5 天），历史考核只读'"
					@click="writeRef?.open(row as SupplierPerformance)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :suppliers="suppliers" />
	<Detail :ref="COMPONENT_REF.DETAIL" />
</template>
