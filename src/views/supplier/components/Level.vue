<script setup lang="ts">
import type { LevelProps } from "./types";

const { level } = defineProps<LevelProps>();

/** 供应商等级对应的分数区间，用于计算积分与星级（与绩效考核等级规则保持一致） */
const LEVEL_SCORE: Record<SupplierLevel, [number, number]> = {
	战略: [90, 100],
	重点: [80, 89],
	正常: [70, 79],
	整改: [60, 69],
	淘汰: [1, 59],
	未评级: [0, 0],
};

/** 根据等级分数区间的中值计算当前积分 */
const score = computed<number>(() => {
	const [min, max] = LEVEL_SCORE[level];

	return Math.round((min + max) / 2);
});

/** 根据当前积分反推命中的等级名称 */
const levelName = computed<SupplierLevel>(() => {
	return (
		SUPPLIER_INFO.LEVEL.find((label) => {
			const [min, max] = LEVEL_SCORE[label];

			return score.value >= min && score.value <= max;
		}) ?? SUPPLIER_INFO.LEVEL[5]
	);
});
</script>

<template>
	<ElPopover width="300px">
		<template #reference>
			<ElRate :model-value="score / 20" disabled />
		</template>

		<div class="flex-y gap-2">
			<div class="flex-center-x justify-between text-sm">
				<span class="text-gray-500">当前积分</span>
				<span class="text-(primary lg) font-semibold">{{ score }}</span>
			</div>

			<div class="flex-center-x justify-between text-sm">
				<span class="text-gray-500">供应商等级</span>
				<Tag :type="level === SUPPLIER_INFO.LEVEL[5] ? 'info' : 'success'" :content="levelName" />
			</div>

			<ElDivider class="my-1!" />

			<div class="flex-y gap-1.5 text-xs">
				<div
					:class="[
						'flex-center-x justify-between',
						level === SUPPLIER_INFO.LEVEL[5] ? 'text-primary font-semibold' : undefined,
					]"
				>
					<span :class="score === 0 ? '' : 'text-gray-500'">{{ SUPPLIER_INFO.LEVEL[5] }}</span>
					<span class="text-gray-400">0 分</span>
				</div>
			</div>

			<div
				v-for="label in SUPPLIER_INFO.LEVEL.filter((label) => label !== SUPPLIER_INFO.LEVEL[5])"
				:key="label"
				:class="['flex-center-x justify-between', label === levelName ? 'text-primary font-semibold' : undefined]"
			>
				<span :class="label === levelName ? undefined : 'text-gray-500'">{{ label }}</span>
				<span class="text-gray-400"> {{ LEVEL_SCORE[label][0] }} - {{ LEVEL_SCORE[label][1] }} 分 </span>
			</div>

			<div class="text-(xs gray-400)">等级由积分自动评定，0 星为未评级</div>
		</div>
	</ElPopover>
</template>
