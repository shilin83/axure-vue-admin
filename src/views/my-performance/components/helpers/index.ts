import type { ScoreRow } from "../types";

import {
	LEVEL_TAG,
	PERFORMANCE_LEVEL,
	PERFORMANCE_WEIGHT,
	formatAccuracy,
	formatDeviation,
} from "@/views/performance/components/helpers";

/** 我的绩效字段与标签 */
const COLUMN_MY_PERFORMANCE = {
	KEY: {
		PERIOD: "period",
		TOTAL: "totalScore",
		LEVEL: "level",
		EVALUATOR: "evaluatorName",
		EVALUATED_AT: "evaluatedAt",
		REMARK: "remark",
	},
	LABEL: {
		PERIOD: "考核周期",
		SCORE: "五维得分",
		TOTAL: "综合得分",
		LEVEL: "等级",
		EVALUATOR: "考核人",
		EVALUATED_AT: "考核时间",
		REMARK: "考核备注",
	},
} as const;

/**
 * 生成五维得分明细，附带各维度权重与数据口径说明
 *
 * @param data 绩效考核记录
 *
 * @returns 五维得分明细
 */
function buildScoreRows(data: SupplierPerformance): ScoreRow[] {
	const descriptions: Record<string, string> = {
		报价响应: `邀约 ${data.invitedCount} 次 / 报价 ${data.quotedCount} 次`,
		中标表现: `报价 ${data.quotedCount} 次 / 中标 ${data.awardedCount} 次`,
		价格竞争力: `平均溢价率 ${formatDeviation(data.priceDeviation)}`,
		交付履约: `按时 ${data.deliveryOnTimeCount}/${data.deliveryTotalCount} 单 · 承诺达成 ${data.deliveryCommitMetCount}/${data.deliveryCommitTotalCount} 单 · 数量准确率 ${formatAccuracy(data.deliveryAccuracy)}`,
		质量与服务: "由采购员按到货质量与服务态度人工评分",
	};

	return PERFORMANCE_WEIGHT.map((item) => ({
		label: item.label,
		weight: `${Math.round(item.weight * 100)}%`,
		score: data[item.key],
		weighted: Math.round(data[item.key] * item.weight * 10) / 10,
		desc: descriptions[item.label] ?? "",
	}));
}

/**
 * 生成扣分依据说明
 *
 * 履约异常（拒单、逾期未发货）每单扣 5 分且最多扣 30 分；数量差异与承诺未达成按权重折算进交付履约分。
 *
 * @param data 绩效考核记录
 *
 * @returns 扣分明细文案，无扣分项时返回单条说明
 */
function getDeductions(data: SupplierPerformance): string[] {
	const result: string[] = [];
	const exceptionCount = data.deliveryRejectCount + data.deliveryOverdueCount;

	if (exceptionCount > 0) {
		result.push(
			`履约异常 ${exceptionCount} 单（拒单 ${data.deliveryRejectCount}、逾期未发货 ${data.deliveryOverdueCount}），每单扣 5 分，合计扣 ${Math.min(30, exceptionCount * 5)} 分（上限 30 分）`,
		);
	}

	const unmetCommit = data.deliveryCommitTotalCount - data.deliveryCommitMetCount;

	if (unmetCommit > 0) {
		result.push(`承诺到货未达成 ${unmetCommit} 单，承诺达成率按 20% 权重计入交付履约得分`);
	}

	if (data.deliveryTotalCount > 0 && data.deliveryAccuracy < 1) {
		result.push(
			`收货数量存在差异，数量准确率 ${formatAccuracy(data.deliveryAccuracy)}，按 30% 权重计入交付履约得分`,
		);
	}

	if (data.quotedCount > data.awardedCount) {
		result.push(`报价 ${data.quotedCount} 次、中标 ${data.awardedCount} 次，中标表现得分 ${data.awardScore}`);
	}

	if (data.priceDeviation > 0) {
		result.push(`平均报价溢价 ${formatDeviation(data.priceDeviation)}，价格竞争力得分 ${data.priceScore}`);
	}

	return result.length === 0 ? ["本周期无扣分项，各维度表现稳定"] : result;
}

/**
 * 生成等级区间说明
 *
 * @returns 等级评定规则文案
 */
function getLevelRule(): string {
	const rules = PERFORMANCE_LEVEL.map(([level, min]) => `≥${min} 分 ${level}`);

	return [...rules, "低于 60 分 淘汰"].join(" · ");
}

/**
 * 按综合得分返回进度条颜色
 *
 * @param score 综合得分
 *
 * @returns 十六进制颜色
 */
function scoreColor(score: number): string {
	if (score >= 90) return "#16a34a";
	if (score >= 80) return "#2563eb";
	if (score >= 70) return "#0ea5e9";
	if (score >= 60) return "#f59e0b";

	return "#ef4444";
}

/**
 * 生成五维得分摘要文本
 *
 * @param data 绩效考核记录
 *
 * @returns 形如「响应 100 / 中标 100 / ...」的摘要
 */
function scoreSummary(data: SupplierPerformance): string {
	return buildScoreRows(data)
		.map((row) => `${row.label} ${row.score}`)
		.join(" / ");
}

export {
	COLUMN_MY_PERFORMANCE,
	LEVEL_TAG,
	buildScoreRows,
	formatAccuracy,
	formatDeviation,
	getDeductions,
	getLevelRule,
	scoreColor,
	scoreSummary,
};
