interface MyPerformanceProps {
	/** 当前登录供应商名称 */
	supplierName: string;
	/** 当前供应商的绩效考核记录 */
	data: SupplierPerformance[];
}

interface ScoreProps {
	/** 绩效考核记录 */
	data: SupplierPerformance;
}

/** 得分构成行 */
interface ScoreRow {
	/** 考核维度 */
	label: string;
	/** 权重文本 */
	weight: string;
	/** 维度得分 */
	score: number;
	/** 加权得分 */
	weighted: number;
	/** 维度口径说明 */
	desc: string;
}

export type { MyPerformanceProps, ScoreProps, ScoreRow };
