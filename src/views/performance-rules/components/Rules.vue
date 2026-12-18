<script setup lang="ts">
import {
	BOUNDARY_RULES,
	DELIVERY_METRICS,
	EXAMPLE_SCORES,
	LEVEL_RULES,
	PROCESS_STEPS,
	RULE_DIMENSIONS,
} from "./helpers";

/** 示例综合得分 */
const exampleTotal = computed<string>(() =>
	EXAMPLE_SCORES.reduce((sum, item) => sum + Number(item.weighted), 0).toFixed(1),
);

/** 示例综合等级，与 83.5 分对应 */
const exampleLevel = computed<string>(
	() => LEVEL_RULES.find((item) => Number(exampleTotal.value) >= Number(item.range.split("–")[0]))?.level ?? "正常",
);
</script>

<template>
	<div class="flex-y gap-5">
		<div class="rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 p-6">
			<div class="flex-center-x gap-3">
				<Icon icon="mdi:clipboard-text-clock-outline" class="text-2xl text-primary" />
				<span class="text-xl font-semibold">供应商绩效打分规则</span>
			</div>
			<p class="mt-2 text-sm text-gray-500">
				以自然月为考核周期，综合询价表现、价格水平、履约交付与人工质量评价，形成五维评分并回写供应商等级。
			</p>
			<div class="mt-4 flex-center-x gap-2">
				<ElTag type="primary" effect="plain">固定权重</ElTag>
				<ElTag type="success" effect="plain">客观数据自动计算</ElTag>
				<ElTag type="warning" effect="plain">质量人工评分</ElTag>
			</div>
		</div>

		<div class="flex-y gap-3">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:chart-donut" class="text-primary" />
				<span class="font-semibold">五维权重</span>
			</div>
			<div class="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
				<div v-for="item in RULE_DIMENSIONS" :key="item.key" class="rounded-lg border border-solid border-neutral-200 p-4">
					<div class="flex-center-x justify-between">
						<span class="font-medium">{{ item.label }}</span>
						<span class="text-lg font-semibold text-primary">{{ item.weight }}</span>
					</div>
					<div class="mt-3 h-1.5 overflow-hidden rounded bg-neutral-100">
						<div class="h-full rounded bg-primary" :style="{ width: item.weight }" />
					</div>
					<div class="mt-2 text-xs text-gray-400">{{ item.type }}</div>
				</div>
			</div>
		</div>

		<div class="flex-y gap-3">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:calculator-variant-outline" class="text-primary" />
				<span class="font-semibold">打分规则明细</span>
			</div>
			<ElTable :data="RULE_DIMENSIONS" border stripe>
				<ElTableColumn prop="label" label="评分维度" width="120" />
				<ElTableColumn prop="weight" label="权重" width="80" align="center" />
				<ElTableColumn prop="type" label="计分方式" width="110" align="center" />
				<ElTableColumn prop="formula" label="计算规则" min-width="360">
					<template #default="{ row }">
						<span class="text-sm text-gray-600">{{ row.formula }}</span>
					</template>
				</ElTableColumn>
				<ElTableColumn prop="source" label="数据来源" min-width="200" />
			</ElTable>
		</div>

		<div class="flex-y gap-3">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:truck-delivery-outline" class="text-primary" />
				<span class="font-semibold">交付履约专项</span>
			</div>
			<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
				<div v-for="item in DELIVERY_METRICS" :key="item.label" class="rounded-lg bg-neutral-50 p-4">
					<div class="flex-center-x justify-between">
						<span class="font-medium">{{ item.label }}</span>
						<span class="text-sm font-semibold text-primary">{{ item.weight }}</span>
					</div>
					<p class="mt-2 text-xs leading-5 text-gray-500">{{ item.description }}</p>
				</div>
			</div>
			<ElAlert type="info" :closable="false" show-icon>
				<template #title>
					<div class="flex-y gap-1 text-sm">
						<span>有预计到货日承诺：50 × 按时收货率 + 20 × 承诺达成率 + 30 × 数量准确率</span>
						<span>无承诺样本：70 × 按时收货率 + 30 × 数量准确率</span>
						<span>无已完成订单但有履约异常：80 − 履约异常扣分；两者都没有时由人工评分</span>
					</div>
				</template>
			</ElAlert>
		</div>

		<div class="grid gap-5 xl:grid-cols-2">
			<div class="flex-y gap-3">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:stairs" class="text-primary" />
					<span class="font-semibold">综合得分与等级</span>
				</div>
				<ElTable :data="LEVEL_RULES" border>
					<ElTableColumn prop="level" label="等级" width="90" align="center">
						<template #default="{ row }">
							<ElTag :type="row.tag" effect="light">{{ row.level }}</ElTag>
						</template>
					</ElTableColumn>
					<ElTableColumn prop="range" label="综合得分" width="110" align="center" />
					<ElTableColumn prop="action" label="管理动作" min-width="180" />
				</ElTable>
				<div class="rounded-lg bg-neutral-50 p-4 text-sm text-gray-600">
					综合得分 = Σ（维度得分 × 权重），结果四舍五入保留一位小数；等级在保存考核时自动回写供应商档案。
				</div>
			</div>

			<div class="flex-y gap-3">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:function-variant" class="text-primary" />
					<span class="font-semibold">示例计算</span>
				</div>
				<div class="rounded-lg border border-solid border-neutral-200 p-4">
					<div v-for="item in EXAMPLE_SCORES" :key="item.label" class="flex-center-x justify-between py-1.5 text-sm">
						<span class="text-gray-500">{{ item.label }}（{{ item.weight }}）</span>
						<span>
							<span class="text-gray-400">{{ item.score }} × {{ item.weight }} =</span>
							<span class="ml-1 font-medium">{{ item.weighted }}</span>
						</span>
					</div>
					<div class="mt-3 flex-center-x justify-between border-t border-solid border-neutral-100 pt-3">
						<span class="font-medium">综合得分</span>
						<div class="flex-center-x gap-2">
							<span class="text-lg font-semibold text-primary">{{ exampleTotal }}</span>
							<ElTag type="warning" effect="light">{{ exampleLevel }}</ElTag>
						</div>
					</div>
				</div>
			</div>
		</div>

		<div class="flex-y gap-3">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:source-branch" class="text-primary" />
				<span class="font-semibold">考核流程</span>
			</div>
			<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
				<div v-for="(step, index) in PROCESS_STEPS" :key="step.title" class="rounded-lg border border-solid border-neutral-200 p-4">
					<div class="flex-center-x gap-2">
						<span class="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-white">
							{{ index + 1 }}
						</span>
						<span class="font-medium">{{ step.title }}</span>
					</div>
					<p class="mt-2 text-xs leading-5 text-gray-500">{{ step.description }}</p>
				</div>
			</div>
		</div>

		<div class="flex-y gap-3">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:shield-check-outline" class="text-primary" />
				<span class="font-semibold">口径与边界</span>
			</div>
			<div class="grid gap-4 md:grid-cols-2">
				<div v-for="item in BOUNDARY_RULES" :key="item.title" class="rounded-lg bg-neutral-50 p-4">
					<div class="font-medium">{{ item.title }}</div>
					<p class="mt-1 text-sm leading-5 text-gray-500">{{ item.description }}</p>
				</div>
			</div>
		</div>

		<ElAlert type="warning" :closable="false" show-icon>
			<template #title>
				当前完成采购订单后不会自动刷新已生成的绩效单，需在「供应商绩效」中使用「重新考核」获取最新履约数据。
			</template>
		</ElAlert>
	</div>
</template>
