<script setup lang="ts">
import type { MonthValue, RankRow } from "./types";

import {
	BarChart,
	CanvasRenderer,
	GridComponent,
	LegendComponent,
	PieChart,
	TooltipComponent,
	VChart,
	buildRankRows,
	use,
} from "./helpers";

use([TooltipComponent, LegendComponent, GridComponent, BarChart, PieChart, CanvasRenderer]);

const barColors = ["#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#ef4444"];

// 默认看当月：演示数据集中在当月，若默认上个月首屏两张榜单会全空
const currentMonthStr = dayjs().format("YYYY-MM");
const volumeMonth = ref<MonthValue>(currentMonthStr);
const amountMonth = ref<MonthValue>(currentMonthStr);

/** 销量 TOP5：faker 虚拟榜单按销量倒序取前五，金额同步折算为万元 */
const volumeRows = computed<RankRow[]>(() =>
	buildRankRows(volumeMonth.value)
		.sort((a, b) => b.volume - a.volume)
		.slice(0, 5),
);

/** 销售额 TOP5：按成交金额倒序取前五，金额折算为万元与饼图口径一致 */
const amountRows = computed<RankRow[]>(() =>
	buildRankRows(amountMonth.value)
		.sort((a, b) => b.amount - a.amount)
		.slice(0, 5)
		.map((row) => ({ ...row, amount: +((row.amount / 10000).toFixed(2)) })),
);

const volumeOption = computed(() => ({
	tooltip: {
		trigger: "axis",
		axisPointer: {
			type: "shadow",
		},
		formatter: (params: any) => {
			const p = params?.[0];
			if (!p) return "";

			return `${p.name}<br/>${p.marker} 销量：${p.value}`;
		},
	},
	grid: {
		left: 0,
		right: 0,
		// 预留 24px 顶部空间，避免最高柱的数值标签被裁掉
		top: 24,
		bottom: 20,
		containLabel: true,
	},
	xAxis: {
		type: "category",
		data: volumeRows.value.map((i) => i.name),
		axisTick: {
			show: false,
		},
		axisLine: {
			lineStyle: {
				color: "#e5e7eb",
			},
		},
		axisLabel: {
			color: "#6b7280",
			interval: 0,
			rotate: 20,
			formatter: (value: string) => formatShortName(value, 8),
		},
	},
	yAxis: {
		type: "value",
		axisLabel: {
			color: "#9ca3af",
		},
		splitLine: {
			lineStyle: {
				type: "dashed",
				color: "#f3f4f6",
			},
		},
	},
	series: [
		{
			type: "bar",
			data: volumeRows.value.map((i) => i.volume),
			barWidth: 40,
			showBackground: true,
			backgroundStyle: {
				color: "#f3f4f6",
			},
			itemStyle: {
				borderRadius: [6, 6, 0, 0],
				color: (p: any) => barColors[p.dataIndex % barColors.length],
			},
			label: {
				show: true,
				position: "top",
				color: "#374151",
				fontWeight: 600,
			},
		},
	],
}));

const amountOption = computed(() => ({
	tooltip: {
		trigger: "item",
		formatter: (p: any) => `${p.marker} ${p.name}<br/>销售额：${p.value} 万<br/>占比：${p.percent}%`,
	},
	legend: {
		type: "scroll",
		orient: "vertical",
		right: 0,
		top: "center",
		textStyle: {
			color: "#6b7280",
		},
		formatter: (name: string) => formatShortName(name, 14),
	},
	series: [
		{
			type: "pie",
			radius: ["40%", "60%"],
			center: ["40%", "50%"],
			avoidLabelOverlap: true,
			itemStyle: {
				borderRadius: 8,
				borderColor: "#fff",
				borderWidth: 2,
			},
			label: {
				show: false,
			},
			labelLine: {
				show: false,
			},
			data: amountRows.value.map((i) => ({
				name: i.name,
				value: i.amount,
			})),
		},
	],
}));

const rankCards = reactive([
	{
		title: "销量 TOP5",
		month: volumeMonth,
		option: volumeOption,
	},
	{
		title: "销售额 TOP5",
		month: amountMonth,
		option: amountOption,
	},
]);

/**
 * 格式化商品名称，超过最大长度时以省略号截断
 *
 * @param name 商品名称
 * @param maxLen 最大长度（默认 10）
 *
 * @returns 格式化后的名称
 */
function formatShortName(name: string, maxLen = 10): string {
	if (name.length <= maxLen) return name;

	return `${name.slice(0, maxLen)}…`;
}

/**
 * 判断日期是否晚于当前月份（用于禁用未来月份选择）
 *
 * 默认展示当月，因此当月本身必须可选，只禁用「当月之后」的月份。
 *
 * @param time 待判断的日期
 *
 * @returns 是否禁用
 */
function disabledFutureMonth(time: Date): boolean {
	return dayjs(time).startOf("month").isAfter(dayjs().startOf("month"));
}
</script>

<template>
	<div class="grid-(~ cols-1) lg:grid-(~ cols-2) gap-5">
		<div v-for="card in rankCards" :key="card.title" class="flex-y rounded-lg bg-white p-5">
			<div class="flex-center-x pointer-events-none mb-5 justify-between">
				<h2 class="text-(lg gray-800) font-600 leading-none">{{ card.title }}</h2>
				<ElDatePicker
					v-model="card.month"
					size="small"
					type="month"
					format="YYYY-MM"
					value-format="YYYY-MM"
					:clearable="false"
					:style="{
						width: '100px',
						pointerEvents: 'auto',
					}"
					:disabled-date="disabledFutureMonth"
				/>
			</div>
			<div class="h-80 max-w-[calc(100vw-200px)]">
				<VChart :option="card.option" autoresize />
			</div>
		</div>
	</div>
</template>
