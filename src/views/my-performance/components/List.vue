<script setup lang="tsx">
import type { MyPerformanceProps } from "./types";

import Detail from "./Detail.vue";
import Score from "./Score.vue";
import { COLUMN_MY_PERFORMANCE, LEVEL_TAG, scoreSummary } from "./helpers";

const props = defineProps<MyPerformanceProps>();
const detailRef = ref<CommonExpose<SupplierPerformance>>();

/** 按考核周期倒序排列，首条作为最新考核 */
const sortedData = computed(() =>
	[...props.data].sort((a, b) => b.period.localeCompare(a.period)),
);

/** 最新一期考核记录 */
const latest = computed<SupplierPerformance | undefined>(() => sortedData.value[0]);

/** 历史考核列配置 */
const schema = computed<TableSchema[]>(() => [
	{
		field: COLUMN_MY_PERFORMANCE.KEY.PERIOD,
		label: COLUMN_MY_PERFORMANCE.LABEL.PERIOD,
		minWidth: 120,
		sortable: true,
	},
	{
		field: "summary",
		label: COLUMN_MY_PERFORMANCE.LABEL.SCORE,
		minWidth: 400,
		formatter: (row: SupplierPerformance) => scoreSummary(row),
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.TOTAL,
		label: COLUMN_MY_PERFORMANCE.LABEL.TOTAL,
		minWidth: 120,
		sortable: true,
		formatter: (row: SupplierPerformance) => row.totalScore.toFixed(1),
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.LEVEL,
		label: COLUMN_MY_PERFORMANCE.LABEL.LEVEL,
		minWidth: 110,
		formatter: (row: SupplierPerformance) => <Tag type={LEVEL_TAG[row.level]} content={row.level} />,
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.EVALUATOR,
		label: COLUMN_MY_PERFORMANCE.LABEL.EVALUATOR,
		minWidth: 110,
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.EVALUATED_AT,
		label: COLUMN_MY_PERFORMANCE.LABEL.EVALUATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: SupplierPerformance) => formatDate(row.evaluatedAt),
	},
	{
		field: COLUMN_MY_PERFORMANCE.KEY.REMARK,
		label: COLUMN_MY_PERFORMANCE.LABEL.REMARK,
		minWidth: 220,
	},
]);
</script>

<template>
	<div class="m-5 flex-y gap-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-y gap-1">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:chart-box-outline" class="text-primary" />
					<span class="text-lg font-semibold">{{ props.supplierName }} · 我的绩效</span>
				</div>
				<span class="text-sm text-gray-400">
					考核按月生成，综合得分 = Σ（维度得分 × 权重），等级以最新周期考核结果为准
				</span>
			</div>
		</section>

		<template v-if="latest !== undefined">
			<Score :data="latest" />

			<section class="flex-y gap-3 rounded-lg bg-white p-5">
				<div class="flex-center-x justify-between">
					<div class="flex-y">
						<span class="font-semibold">历史考核记录</span>
						<span class="text-xs text-gray-400">历史周期仅可查看，更正需由采购员在「供应商绩效」发起重新考核</span>
					</div>
					<Tag type="info" :content="`${sortedData.length} 个周期`" />
				</div>

				<Table :schema="schema" :data="sortedData" :operation-width="120">
					<template #operation="{ row }">
						<Button
							type="success"
							:label="BUTTON_ATTR.DETAIL.TEXT"
							:icon="BUTTON_ATTR.DETAIL.ICON"
							@click="detailRef?.open(row as SupplierPerformance)"
						/>
					</template>
				</Table>
			</section>
		</template>

		<section v-else class="rounded-lg bg-white p-10">
			<ElEmpty description="暂无考核记录，完成采购履约后由采购员按月考核" :image-size="80" />
		</section>
	</div>

	<Detail ref="detailRef" />
</template>
