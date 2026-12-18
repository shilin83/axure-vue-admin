<script setup lang="ts">
import type { ChartData } from "./types";

import {
	CanvasRenderer,
	GridComponent,
	LegendComponent,
	LineChart,
	TitleComponent,
	TooltipComponent,
	VChart,
	buildTrendChart,
	use,
} from "./helpers";

use([TitleComponent, TooltipComponent, LegendComponent, GridComponent, LineChart, CanvasRenderer]);

const currentMonthDate = ref(dayjs().format("YYYY-MM"));

/**
 * 销售趋势图数据：faker 虚拟日销售额，按月份固定种子
 *
 * 原型阶段不关联出库单：种子出库只有 3 张，按日聚合出来几乎全为 0；
 * 这里生成一条波动的「预计」线与在其上下浮动的「实际」线，两条线才有对比意义。
 */
const chartData = computed<ChartData>(() => buildTrendChart(currentMonthDate.value));

const chartOption = computed(() => ({
	tooltip: {
		trigger: "axis",
		formatter: (params: any) => {
			let result = `${params[0].axisValue}<br/>`;

			params.forEach((param: any) => (result += `${param.marker} ${param.seriesName}: ${param.value ?? "-"}万<br/>`));

			return result;
		},
	},
	legend: {
		data: ["预计", "实际"],
		right: "center",
		top: 0,
		icon: "rect",
		itemWidth: 12,
		itemHeight: 4,
		textStyle: {
			color: "#9ca3af",
		},
	},
	grid: {
		left: 0,
		right: 0,
		bottom: 0,
		top: "40",
		containLabel: true,
	},
	xAxis: {
		type: "category",
		boundaryGap: false,
		data: chartData.value.dates,
		axisLine: {
			lineStyle: {
				color: "#e5e7eb",
			},
		},
		axisLabel: {
			color: "#9ca3af",
			margin: 15,
		},
		axisTick: {
			show: true,
			lineStyle: {
				color: "#e5e7eb",
			},
		},
	},
	yAxis: {
		type: "value",
		min: 0,
		axisLabel: {
			color: "#9ca3af",
			formatter: "{value}万",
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
			name: "预计",
			type: "line",
			data: chartData.value.forecastData,
			smooth: false,
			symbol: "none",
			lineStyle: {
				color: "#3b82f6",
				width: 2,
			},
			areaStyle: {
				color: {
					type: "linear",
					x: 0,
					y: 0,
					x2: 0,
					y2: 1,
					colorStops: [
						{
							offset: 0,
							color: "rgba(59, 130, 246, 0.2)",
						},
						{
							offset: 1,
							color: "rgba(59, 130, 246, 0)",
						},
					],
				},
			},
		},
		{
			name: "实际",
			type: "line",
			data: chartData.value.actualData,
			smooth: false,
			symbol: "none",
			connectNulls: false,
			lineStyle: {
				color: "#22c55e",
				width: 2,
			},
			areaStyle: {
				color: {
					type: "linear",
					x: 0,
					y: 0,
					x2: 0,
					y2: 1,
					colorStops: [
						{
							offset: 0,
							color: "rgba(34, 197, 94, 0.2)",
						},
						{
							offset: 1,
							color: "rgba(34, 197, 94, 0)",
						},
					],
				},
			},
		},
	],
}));

/**
 * 判断日期是否晚于当前月（用于禁用未来月份选择）
 *
 * @param time 待判断的日期
 *
 * @returns 是否禁用
 */
function disabledDate(time: Date): boolean {
	return dayjs(time).startOf("month").isAfter(dayjs().startOf("month"));
}
</script>

<template>
	<div class="flex-y rounded-lg bg-white p-5">
		<div class="flex-center-x pointer-events-none justify-between">
			<h2 class="text-(lg gray-800) font-600">销售趋势</h2>
			<ElDatePicker
				v-model="currentMonthDate"
				size="small"
				type="month"
				format="YYYY-MM"
				value-format="YYYY-MM"
				:clearable="false"
				:style="{
					width: '100px',
					pointerEvents: 'auto',
				}"
				:disabled-date="disabledDate"
			/>
		</div>
		<div class="min-h-[300px] max-w-[calc(100vw-200px)] flex-1">
			<VChart :option="chartOption" autoresize />
		</div>
	</div>
</template>
