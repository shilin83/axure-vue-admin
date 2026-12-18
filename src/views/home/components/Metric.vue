<script setup lang="ts">
import type { MetricProps } from "./types";

import { createBusinessMetrics, createFinanceMetrics } from "./helpers";

/** 逾期指标卡警示配色：有逾期时的红色系 */
const ALERT_COLOR = "bg-gradient-to-r from-red-400 via-red-500 to-red-600";
/** 逾期指标卡中性配色：无逾期时降级为灰色系，避免首页长期飘红 */
const NEUTRAL_COLOR = "bg-gradient-to-r from-gray-400 via-gray-500 to-gray-600";

/** 经营指标：faker 虚拟数据，按日期固定种子，同一天刷新数值不变 */
const business = createBusinessMetrics();

const metrics: MetricProps[] = [
	{
		title: "今日销售订单",
		icon: "mdi:clipboard-text-outline",
		color: "bg-gradient-to-r from-green-400 via-green-500 to-green-600",
		value: business.todayOrderCount.toLocaleString(),
		extra: "不含已取消订单",
	},
	{
		title: "今日销售额",
		icon: "mdi:invoice-text-check-outline",
		color: "bg-gradient-to-r from-sky-400 via-sky-500 to-sky-600",
		value: formatMoney(business.todayAmount),
		extra: "按订单金额汇总",
		// 虚拟数据为五位金额（¥ 96,000.00），沿用 text-4xl 会与图标挤在一起
		compact: true,
	},
	{
		title: "库存总量（件）",
		icon: "mdi:warehouse",
		color: "bg-gradient-to-r from-red-400 via-red-500 to-red-600",
		value: business.stockQuantity.toLocaleString(),
		extra: "平台库存台账合计",
	},
	{
		title: "库存预警（SKU）",
		icon: "mdi:alert-outline",
		color: business.warningCount > 0 ? ALERT_COLOR : NEUTRAL_COLOR,
		value: business.warningCount.toLocaleString(),
		extra: business.warningCount > 0 ? "数量已低于安全库存" : "库存水位正常",
	},
];

/** 资金指标：faker 虚拟数据，种子与经营指标错开 */
const finance = createFinanceMetrics();

/**
 * 生成逾期指标卡副标题文案
 *
 * 逾期笔数已作为主数值展示，副标题改展示逾期占未结清的比例，
 * 便于判断逾期是「个案」还是「普遍现象」，且无未结清单据时不会出现除零。
 *
 * @param overdueCount 逾期笔数
 * @param totalCount 未结清笔数
 *
 * @returns 副标题文案
 */
function overdueNote(overdueCount: number, totalCount: number): string {
	if (totalCount === 0) return "暂无未结清单据";

	return `占未结清 ${Math.round((overdueCount / totalCount) * 100)}%`;
}

/** 资金维度指标卡：逾期笔数大于 0 时切警示色，为 0 时保持中性色 */
const financeCards: MetricProps[] = [
	{
		title: "应收未收",
		icon: "mdi:cash-multiple",
		color: "bg-gradient-to-r from-indigo-400 via-indigo-500 to-indigo-600",
		value: formatMoney(finance.receivableRemaining),
		extra: `共 ${finance.receivableCount} 笔未结清`,
		compact: true,
	},
	{
		title: "应付未付",
		icon: "mdi:cash-minus",
		color: "bg-gradient-to-r from-orange-400 via-orange-500 to-orange-600",
		value: formatMoney(finance.payableRemaining),
		extra: `共 ${finance.payableCount} 笔未结清`,
		compact: true,
	},
	{
		title: "逾期应收（笔）",
		icon: "mdi:clock-alert-outline",
		color: finance.receivableOverdueCount > 0 ? ALERT_COLOR : NEUTRAL_COLOR,
		value: finance.receivableOverdueCount.toLocaleString(),
		extra: overdueNote(finance.receivableOverdueCount, finance.receivableCount),
		compact: true,
	},
	{
		title: "逾期应付（笔）",
		icon: "mdi:alert-decagram-outline",
		color: finance.payableOverdueCount > 0 ? ALERT_COLOR : NEUTRAL_COLOR,
		value: finance.payableOverdueCount.toLocaleString(),
		extra: overdueNote(finance.payableOverdueCount, finance.payableCount),
		compact: true,
	},
];

/** 概览指标全集：经营指标在前、资金指标在后，同网格 4 列排布保证 1440 宽度下两行对齐 */
const overviewMetrics: MetricProps[] = [...metrics, ...financeCards];
</script>

<template>
	<div class="flex-y gap-5 rounded-lg bg-white px-5">
		<h2 class="text-(lg gray-800) font-600 mt-5">数据概览</h2>
		<ElRow :gutter="20" justify="space-between">
			<ElCol v-for="item in overviewMetrics" :key="item.title" :xl="6" :lg="6" :md="12" :sm="12" :xs="24" class="mb-5">
				<div :class="['rounded p-5 text-white', item.color]">
					<div class="flex-y gap-2.5">
						<div class="text-(lg white/90) font-600 leading-none">{{ item.title }}</div>
						<div class="flex-center-x min-h-12 justify-between">
							<div :class="['font-800 leading-none tracking-wide', item.compact ? 'text-3xl' : 'text-4xl']">
								{{ item.value }}
							</div>
							<div :class="['opacity-60', item.compact ? 'text-2xl' : 'text-5xl']"><Icon :icon="item.icon" /></div>
						</div>
						<div class="text-(sm white/90) font-600 leading-none">{{ item.extra }}</div>
					</div>
				</div>
			</ElCol>
		</ElRow>
	</div>
</template>
