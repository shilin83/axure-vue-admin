import {
	COLUMN_PERFORMANCE,
	LEVEL_TAG,
	PERFORMANCE_LEVEL,
	PERFORMANCE_WEIGHT,
} from "@/views/performance/components/helpers";

/** 单个评分维度规则 */
interface DimensionRule {
	/** 绩效字段名 */
	key: string;
	/** 维度名称 */
	label: string;
	/** 权重文本 */
	weight: string;
	/** 计分方式 */
	type: string;
	/** 计算公式说明 */
	formula: string;
	/** 数据来源 */
	source: string;
}

/** 读取维度权重并转成百分比文本，保证与考核算法使用同一份配置 */
function weightText(key: string): string {
	const weight = PERFORMANCE_WEIGHT.find((item) => item.key === key)?.weight ?? 0;

	return `${Math.round(weight * 100)}%`;
}

/** 五维评分规则 */
const RULE_DIMENSIONS: DimensionRule[] = [
	{
		key: "responseScore",
		label: COLUMN_PERFORMANCE.LABEL.RESPONSE,
		weight: weightText("responseScore"),
		type: "客观自动",
		formula: "邀约次数 > 0：报价次数 ÷ 邀约次数 × 100；无邀约按 60 分中性兜底",
		source: "周期内询价邀约记录、供应商报价记录",
	},
	{
		key: "awardScore",
		label: COLUMN_PERFORMANCE.LABEL.AWARD_SCORE,
		weight: weightText("awardScore"),
		type: "客观自动",
		formula: "报价次数 > 0：60 + 40 × 中标次数 ÷ 报价次数；无报价按 60 分中性兜底",
		source: "周期内询价定标结果",
	},
	{
		key: "priceScore",
		label: COLUMN_PERFORMANCE.LABEL.PRICE,
		weight: weightText("priceScore"),
		type: "客观自动",
		formula: "可比报价 ≥ 2 家：max(60, 100 − 平均溢价率 × 200)；否则按 60 分",
		source: "周期内报价与最低报价对比",
	},
	{
		key: "deliveryScore",
		label: COLUMN_PERFORMANCE.LABEL.DELIVERY,
		weight: weightText("deliveryScore"),
		type: "自动 / 人工",
		formula:
			"有承诺：50 × 按时率 + 20 × 承诺达成率 + 30 × 数量准确率；无承诺：70 × 按时率 + 30 × 数量准确率；拒单与逾期未发货每单扣 5 分（最多 30 分）",
		source: "周期内采购订单、发货信息、收货记录",
	},
	{
		key: "qualityScore",
		label: COLUMN_PERFORMANCE.LABEL.QUALITY,
		weight: weightText("qualityScore"),
		type: "人工评分",
		formula: "0–100 分，默认 80 分；由考核人结合服务响应、配合度、异常处理综合评分",
		source: "考核人主观评价",
	},
];

/** 交付履约子指标 */
const DELIVERY_METRICS = [
	{
		label: "按时收货率",
		weight: "50%",
		description: "实际收货日不晚于平台期望到货日的订单占比",
	},
	{
		label: "承诺达成率",
		weight: "20%",
		description: "实际收货日不晚于供应商预计到货日的订单占比",
	},
	{
		label: "数量准确率",
		weight: "30%",
		description: "Σ实收数量 ÷ Σ订单数量，最高按 100% 计",
	},
	{
		label: "履约异常扣分",
		weight: "扣分项",
		description: "拒单、超过期望到货日仍未发货，每单扣 5 分，最多扣 30 分",
	},
];

/** 各等级管理动作 */
const LEVEL_ACTION: Record<string, string> = {
	战略: "优先合作，扩大采购份额",
	重点: "维持合作，重点培养",
	正常: "正常合作，持续观察",
	整改: "限制新增，限期整改",
	淘汰: "暂停合作，启动退出",
};

/** 综合得分等级区间 */
const LEVEL_RULES = [
	...PERFORMANCE_LEVEL.map(([level, min], index) => ({
		level,
		range: index === 0 ? `${min}–100` : `${min}–${PERFORMANCE_LEVEL[index - 1]![1] - 1}`,
		tag: LEVEL_TAG[level],
		action: LEVEL_ACTION[level] ?? "-",
	})),
	{
		level: SUPPLIER_INFO.LEVEL[4],
		range: "0–59",
		tag: LEVEL_TAG[SUPPLIER_INFO.LEVEL[4]],
		action: LEVEL_ACTION[SUPPLIER_INFO.LEVEL[4]] ?? "-",
	},
];

/** 考核流程 */
const PROCESS_STEPS = [
	{
		title: "选择周期与供应商",
		description: "默认当前自然月，周期不可选择未来月份；仅「合作」状态供应商可发起考核。",
	},
	{
		title: "自动汇总客观数据",
		description: "按周期读取询价、报价、定标与采购订单，自动计算响应、中标、价格与交付履约分。",
	},
	{
		title: "人工质量评分",
		description: "考核人填写质量与服务分；周期内无履约数据时，交付履约分也由人工填写。",
	},
	{
		title: "保存并回写等级",
		description: "按权重计算综合得分并匹配等级，保存后立即回写供应商档案等级。",
	},
	{
		title: "日志留痕与复盘",
		description: "记录考核操作日志；等级变化时同步写入供应商档案日志，便于追溯。",
	},
];

/** 口径与边界规则 */
const BOUNDARY_RULES = [
	{ title: "考核周期", description: "按自然月考核，禁止选择或保存未来周期。" },
	{ title: "零业务不考核", description: "无邀约、无报价、无中标、无订单、无履约异常的周期不允许发起考核。" },
	{ title: "同周期唯一", description: "同一供应商同一周期仅保留一条考核记录，需要更新时使用「重新考核」。" },
	{
		title: "更正窗口",
		description: "当前月可正常考核；上月仅允许在次月前 5 天补录或更正，更早周期只读；更正需填写不少于 10 个字的原因。",
	},
	{ title: "等级回写", description: "仅当前月考核回写供应商当前等级；历史周期更正只更新考核记录，不影响当前等级。" },
	{ title: "日期按天比较", description: "按时与承诺达成均按天判断，收货日不晚于目标日即视为达成。" },
	{ title: "承诺样本", description: "仅统计发货时填写了预计到货日的已完成订单，未填写的不参与承诺达成率。" },
	{ title: "无样本兜底", description: "无邀约、无报价或无可比报价的客观维度按中性 60 分计，避免不参与反而高分。" },
	{ title: "自动与人工", description: "存在已完成订单或履约异常时交付分自动计算；否则保持人工评分，重新考核无履约数据时沿用上次人工分并标注来源。" },
	{ title: "历史快照", description: "考核记录保存当时的指标与得分，不随询价或订单数据变化自动重算。" },
];

/** 示例得分构成 */
const EXAMPLE_SCORES = [
	{ label: "报价响应", score: 50, weight: "15%", weighted: "7.5" },
	{ label: "中标表现", score: 100, weight: "15%", weighted: "15.0" },
	{ label: "价格竞争力", score: 60, weight: "20%", weighted: "12.0" },
	{ label: "交付履约", score: 100, weight: "25%", weighted: "25.0" },
	{ label: "质量与服务", score: 96, weight: "25%", weighted: "24.0" },
];

export {
	BOUNDARY_RULES,
	DELIVERY_METRICS,
	EXAMPLE_SCORES,
	LEVEL_RULES,
	PROCESS_STEPS,
	RULE_DIMENSIONS,
};
