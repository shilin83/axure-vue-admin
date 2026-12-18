<script setup lang="tsx">
import type { ScoreRow } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import {
	COLUMN_MY_PERFORMANCE,
	LEVEL_TAG,
	buildScoreRows,
	formatAccuracy,
	formatDeviation,
	getDeductions,
} from "./helpers";

const showDialog = ref<boolean>(false);
const record = ref<SupplierPerformance>();

/** 基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_MY_PERFORMANCE.KEY.PERIOD,
		label: COLUMN_MY_PERFORMANCE.LABEL.PERIOD,
	},
	{
		field: "totalScore",
		label: COLUMN_MY_PERFORMANCE.LABEL.TOTAL,
		formatter: (_data: SupplierPerformance, value: number) => value.toFixed(1),
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.LEVEL,
		label: COLUMN_MY_PERFORMANCE.LABEL.LEVEL,
		formatter: (data: SupplierPerformance) => h(Tag, { type: LEVEL_TAG[data.level], content: data.level }),
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.EVALUATOR,
		label: COLUMN_MY_PERFORMANCE.LABEL.EVALUATOR,
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.EVALUATED_AT,
		label: COLUMN_MY_PERFORMANCE.LABEL.EVALUATED_AT,
		formatter: (_data: SupplierPerformance, value: Date) => formatDate(value),
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.REMARK,
		label: COLUMN_MY_PERFORMANCE.LABEL.REMARK,
		span: 2,
	},
]);

/** 客观指标展示配置 */
const metricSchema: DescriptionSchema[] = [
	{
		field: "invitedCount",
		label: "邀约次数",
	},
	{
		field: "quotedCount",
		label: "报价次数",
	},
	{
		field: "awardedCount",
		label: "中标次数",
	},
	{
		field: "priceDeviation",
		label: "平均溢价率",
		formatter: (_data: SupplierPerformance, value: number) => formatDeviation(value),
	},
	{
		field: "deliveryTotalCount",
		label: "已完成订单",
	},
	{
		field: "deliveryOnTimeCount",
		label: "按时收货订单",
	},
	{
		field: "deliveryCommitMetCount",
		label: "承诺达成订单",
	},
	{
		field: "deliveryCommitTotalCount",
		label: "承诺到货订单",
	},
	{
		field: "deliveryRejectCount",
		label: "拒单订单",
	},
	{
		field: "deliveryOverdueCount",
		label: "逾期未发货",
	},
	{
		field: "deliveryAccuracy",
		label: "数量准确率",
		formatter: (_data: SupplierPerformance, value: number) => formatAccuracy(value),
	},
];

/** 五维得分明细 */
const scoreRows = computed<ScoreRow[]>(() =>
	record.value === undefined ? [] : buildScoreRows(record.value),
);

/** 扣分依据 */
const deductions = computed<string[]>(() => (record.value === undefined ? [] : getDeductions(record.value)));

/** 五维得分表列配置 */
const scoreSchema: TableSchema[] = [
	{
		field: "label",
		label: "考核维度",
		minWidth: 130,
	},
	{
		field: "weight",
		label: "权重",
		minWidth: 90,
	},
	{
		field: "score",
		label: "得分",
		minWidth: 90,
	},
	{
		field: "weighted",
		label: "加权得分",
		minWidth: 100,
	},
	{
		field: "desc",
		label: "数据口径",
		minWidth: 320,
	},
];

defineExpose<CommonExpose<SupplierPerformance>>({
	/**
	 * 打开绩效考核详情弹窗
	 */
	open: (row?: SupplierPerformance) => {
		showDialog.value = true;
		if (row !== undefined) record.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="考核详情" width="1000px" height="620px">
		<div v-if="record !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:clipboard-account-outline" />
					<span class="font-semibold">考核信息</span>
				</div>
				<Description :schema="baseSchema" :data="record" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:chart-box-outline" />
					<span class="font-semibold">客观指标</span>
				</div>
				<Description :schema="metricSchema" :data="record" :column="4" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:star-circle-outline" />
					<span class="font-semibold">五维得分</span>
				</div>
				<Table :schema="scoreSchema" :data="scoreRows" :pagination="false" size="small" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:alert-circle-outline" />
					<span class="font-semibold">扣分依据</span>
				</div>
				<div class="flex-y gap-2">
					<div
						v-for="(item, index) in deductions"
						:key="index"
						class="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600"
					>
						{{ item }}
					</div>
				</div>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
