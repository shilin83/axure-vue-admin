<script setup lang="ts">
import type { ScoreProps } from "./types";

import {
	LEVEL_TAG,
	buildScoreRows,
	formatAccuracy,
	formatDeviation,
	getDeductions,
	getLevelRule,
	scoreColor,
} from "./helpers";

const props = defineProps<ScoreProps>();

/** 五维得分明细 */
const scoreRows = computed(() => buildScoreRows(props.data));

/** 扣分依据 */
const deductions = computed(() => getDeductions(props.data));

/** 履约客观指标 */
const metrics = computed(() => [
	{ label: "已完成订单", value: `${props.data.deliveryTotalCount} 单` },
	{ label: "按时收货", value: `${props.data.deliveryOnTimeCount} 单` },
	{ label: "承诺达成", value: `${props.data.deliveryCommitMetCount} / ${props.data.deliveryCommitTotalCount} 单` },
	{ label: "拒单订单", value: `${props.data.deliveryRejectCount} 单` },
	{ label: "逾期未发货", value: `${props.data.deliveryOverdueCount} 单` },
	{ label: "数量准确率", value: formatAccuracy(props.data.deliveryAccuracy) },
	{ label: "平均溢价率", value: formatDeviation(props.data.priceDeviation) },
	{ label: "中标次数", value: `${props.data.awardedCount} 次` },
]);
</script>

<template>
	<div class="flex-y gap-5">
		<section class="grid gap-5 lt-lg:grid-cols-1 grid-cols-3">
			<div class="flex-y items-center justify-center gap-3 rounded-lg bg-white p-5">
				<div class="flex-y items-center gap-1">
					<span class="text-sm text-gray-400">最新考核周期</span>
					<span class="text-lg font-semibold">{{ props.data.period }}</span>
				</div>

				<ElProgress
					type="dashboard"
					:percentage="props.data.totalScore"
					:width="150"
					:stroke-width="10"
					:color="scoreColor(props.data.totalScore)"
				/>

				<Tag :type="LEVEL_TAG[props.data.level]" :content="`当前等级：${props.data.level}`" />

				<span class="text-xs text-gray-400">
					考核人 {{ props.data.evaluatorName }} · {{ formatDate(props.data.evaluatedAt) }}
				</span>
			</div>

			<div class="flex flex-col gap-4 rounded-lg bg-white p-5 lt-lg:col-span-1 col-span-2">
				<div class="flex-y gap-1">
					<span class="font-semibold">五维得分构成</span>
					<span class="text-xs text-gray-400">
						综合得分 = Σ（维度得分 × 权重），当前 {{ props.data.totalScore.toFixed(1) }} 分
					</span>
				</div>

				<div class="flex-y gap-3">
					<div v-for="row in scoreRows" :key="row.label" class="flex-y gap-1.5">
						<div class="flex-center-x justify-between">
							<div class="flex-center-x gap-2">
								<span class="text-sm font-medium">{{ row.label }}</span>
								<Tag type="info" :content="`权重 ${row.weight}`" round />
							</div>
							<span class="text-sm font-semibold">
								{{ row.score }}
								<span class="text-xs font-normal text-gray-400">/ 加权 {{ row.weighted }}</span>
							</span>
						</div>

						<ElProgress
							:percentage="row.score"
							:show-text="false"
							:stroke-width="6"
							:color="scoreColor(row.score)"
						/>
						<span class="text-xs text-gray-400">{{ row.desc }}</span>
					</div>
				</div>
			</div>
		</section>

		<section class="grid gap-5 lt-lg:grid-cols-1 grid-cols-2">
			<div class="flex-y gap-4 rounded-lg bg-white p-5">
				<div class="flex-y gap-1">
					<span class="font-semibold">履约客观指标</span>
					<span class="text-xs text-gray-400">取自平台采购订单的收货与时效数据，按考核周期统计</span>
				</div>

				<div class="grid gap-3 lt-md:grid-cols-2 grid-cols-4">
					<div
						v-for="item in metrics"
						:key="item.label"
						class="flex-y gap-1 rounded-lg bg-gray-50 px-3 py-2.5"
					>
						<span class="text-xs text-gray-400">{{ item.label }}</span>
						<span class="text-sm font-semibold">{{ item.value }}</span>
					</div>
				</div>

				<div class="flex-y gap-1 rounded-lg bg-gray-50 px-3 py-2.5">
					<span class="text-xs text-gray-400">等级评定规则</span>
					<span class="text-xs text-gray-500">{{ getLevelRule() }}</span>
				</div>
			</div>

			<div class="flex-y gap-3 rounded-lg bg-white p-5">
				<div class="flex-y gap-1">
					<span class="font-semibold">扣分依据</span>
					<span class="text-xs text-gray-400">客观指标自动计算，质量与服务由采购员人工评分</span>
				</div>

				<div class="flex-y gap-2">
					<div
						v-for="(item, index) in deductions"
						:key="index"
						class="flex gap-2 rounded-lg bg-gray-50 px-3 py-2.5"
					>
						<Icon
							icon="mdi:alert-circle-outline"
							:width="16"
							:height="16"
							class="mt-0.5 shrink-0 text-warning"
						/>
						<span class="text-sm text-gray-600">{{ item }}</span>
					</div>
				</div>

				<div v-if="props.data.remark !== ''" class="flex-y gap-1 rounded-lg bg-gray-50 px-3 py-2.5">
					<span class="text-xs text-gray-400">考核备注</span>
					<span class="text-sm text-gray-600">{{ props.data.remark }}</span>
				</div>
			</div>
		</section>
	</div>
</template>
