type MonthValue = Nullable<string>;

interface ChartData {
	dates: string[];
	/** 预计销售额（万元），按天铺满整月 */
	forecastData: number[];
	/** 实际销售额（万元），未来日期为 null 以断开折线 */
	actualData: (number | null)[];
}

interface RankRow {
	name: string;
	volume: number;
	amount: number;
}

interface MetricProps {
	title: string;
	value: string;
	/** 卡片第三行文案：同比变化（经营指标）或口径说明（资金指标） */
	extra: string;
	icon: string;
	color: string;
	/**
	 * 是否使用紧凑字号
	 *
	 * 金额文本（如「¥ 166,345.70」）比整数、百分比长得多：1440 宽度下指标卡内容区仅约 235px，
	 * 延续 text-4xl 会与右侧图标一起溢出换行，因此资金卡降一级字号保持整行对齐。
	 */
	compact?: boolean;
}

/** 首页资金维度指标：faker 虚拟数据，按日期固定种子，不关联应收/应付台账 */
interface FinanceMetrics {
	/** 应收未收金额合计（元），仅统计状态未结清的应收 */
	receivableRemaining: number;
	/** 应付未付金额合计（元），仅统计状态未结清的应付 */
	payableRemaining: number;
	/** 未结清应收笔数 */
	receivableCount: number;
	/** 未结清应付笔数 */
	payableCount: number;
	/** 逾期应收笔数（未结清且到期日已过） */
	receivableOverdueCount: number;
	/** 逾期应付笔数（未结清且到期日已过） */
	payableOverdueCount: number;
}

/** 首页经营维度指标：faker 虚拟数据，按日期固定种子，不关联销售订单/库存台账 */
interface BusinessMetrics {
	/** 今日新增销售订单数（不含已取消） */
	todayOrderCount: number;
	/** 今日新增销售订单金额合计（元，不含已取消） */
	todayAmount: number;
	/** 库存总量（件）= Σ 库存台账数量 */
	stockQuantity: number;
	/** 低于安全库存的 SKU 数（数量 ≤ 安全库存） */
	warningCount: number;
}

export type {
	BusinessMetrics,
	ChartData,
	FinanceMetrics,
	RankRow,
	MetricProps,
	MonthValue,
};
