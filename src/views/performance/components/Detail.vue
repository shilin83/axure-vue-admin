<script setup lang="tsx">
import {
	COLUMN_PERFORMANCE,
	LEVEL_TAG,
	PERFORMANCE_WEIGHT,
	formatAccuracy,
	formatDeviation,
} from "./helpers";

const showDialog = ref<boolean>(false);
const performance = ref<SupplierPerformance>();

/** 基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_PERFORMANCE.KEY.PERIOD,
		label: COLUMN_PERFORMANCE.LABEL.PERIOD,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.SUPPLIER_NAME,
		label: COLUMN_PERFORMANCE.LABEL.SUPPLIER_NAME,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.EVALUATOR,
		label: COLUMN_PERFORMANCE.LABEL.EVALUATOR,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.EVALUATED_AT,
		label: COLUMN_PERFORMANCE.LABEL.EVALUATED_AT,
		formatter: (_data: SupplierPerformance, value: Date) => formatDate(value),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.REMARK,
		label: COLUMN_PERFORMANCE.LABEL.REMARK,
		span: 2,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.CHANGE_REASON,
		label: COLUMN_PERFORMANCE.LABEL.CHANGE_REASON,
		span: 2,
		formatter: (_data: SupplierPerformance, value: string | undefined) => value || "-",
	},
]);

/** 客观指标展示配置 */
const metricSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_PERFORMANCE.KEY.INVITED,
		label: COLUMN_PERFORMANCE.LABEL.INVITED,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.QUOTED,
		label: COLUMN_PERFORMANCE.LABEL.QUOTED,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.AWARDED,
		label: COLUMN_PERFORMANCE.LABEL.AWARDED,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DEVIATION,
		label: COLUMN_PERFORMANCE.LABEL.DEVIATION,
		formatter: (_data: SupplierPerformance, value: number) => formatDeviation(value),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_TOTAL,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_TOTAL,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_ON_TIME,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_ON_TIME,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_COMMIT_TOTAL,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_COMMIT_TOTAL,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_COMMIT_MET,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_COMMIT_MET,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_REJECT,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_REJECT,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_OVERDUE,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_OVERDUE,
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY_ACCURACY,
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY_ACCURACY,
		formatter: (_data: SupplierPerformance, value: number) =>
			value === undefined ? "-" : formatAccuracy(value),
	},
]);

/** 五维得分明细，包含权重与加权得分 */
const scoreRows = computed(() => {
	const current = performance.value;

	if (current === undefined) return [];

	return PERFORMANCE_WEIGHT.map((item) => ({
		label: item.label,
		weight: `${Math.round(item.weight * 100)}%`,
		score: current[item.key],
		weighted: Math.round(current[item.key] * item.weight * 10) / 10,
	}));
});

const scoreSchema: TableSchema[] = [
	{
		field: "label",
		label: "考核维度",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "weight",
		label: "权重",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "score",
		label: "得分",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "weighted",
		label: "加权得分",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];

defineExpose<CommonExpose<SupplierPerformance>>({
	/**
	 * 打开考核详情弹窗
	 */
	open: (row?: SupplierPerformance) => {
		showDialog.value = true;
		if (row !== undefined) performance.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="绩效考核详情" width="900px" height="600px">
		<div v-if="performance !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:clipboard-account-outline" />
					<span class="font-semibold">基础信息</span>
				</div>
				<Description :schema="baseSchema" :data="performance" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:chart-box-outline" />
					<span class="font-semibold">客观指标</span>
				</div>
				<Description :schema="metricSchema" :data="performance" :column="4" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:star-circle-outline" />
						<span class="font-semibold">得分明细</span>
					</div>
					<div class="flex-center-x gap-2">
						<span class="text-sm text-gray-400">综合得分</span>
						<span class="text-2xl font-semibold text-primary">{{ performance.totalScore.toFixed(1) }}</span>
						<Tag :type="LEVEL_TAG[performance.level]" :content="performance.level" />
					</div>
				</div>
				<Table :schema="scoreSchema" :data="scoreRows" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
