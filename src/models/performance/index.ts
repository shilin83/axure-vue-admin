interface SupplierPerformance extends BaseModel {
	/** 考核周期，格式 YYYY-MM */
	period: string;
	/** 供应商主键 */
	supplierId: number;
	/** 供应商名称快照 */
	supplierName: string;
	/** 周期内被邀约次数 */
	invitedCount: number;
	/** 周期内报价次数 */
	quotedCount: number;
	/** 周期内中标次数 */
	awardedCount: number;
	/** 可比询价的平均报价溢价率（小数，0.08 表示溢价 8%） */
	priceDeviation: number;
	/** 周期内已完成并收货的采购订单数 */
	deliveryTotalCount: number;
	/** 周期内按时收货的采购订单数（收货时间不晚于期望到货日） */
	deliveryOnTimeCount: number;
	/** 周期内有供应商预计到货日承诺的已完成订单数 */
	deliveryCommitTotalCount: number;
	/** 周期内按供应商预计到货日达成的订单数（实际收货时间不晚于预计到货日） */
	deliveryCommitMetCount: number;
	/** 周期内供应商拒绝的采购订单数 */
	deliveryRejectCount: number;
	/** 周期内超过期望到货日仍未发货的采购订单数 */
	deliveryOverdueCount: number;
	/** 履约数量准确率（Σ实收 / Σ订单，最高 1） */
	deliveryAccuracy: number;
	/** 报价响应得分（客观） */
	responseScore: number;
	/** 中标表现得分（客观） */
	awardScore: number;
	/** 价格竞争力得分（客观） */
	priceScore: number;
	/** 交付履约得分（有履约数据时自动计算，否则人工 0-100） */
	deliveryScore: number;
	/** 质量与服务得分（人工 0-100） */
	qualityScore: number;
	/** 综合得分（保留 1 位小数） */
	totalScore: number;
	/** 综合得分对应等级 */
	level: SupplierLevel;
	/** 考核备注 */
	remark: string;
	/** 重新考核的更正原因，仅重新考核时填写 */
	changeReason?: string;
	/** 考核人主键 */
	evaluatorId: number;
	/** 考核人姓名 */
	evaluatorName: string;
	/** 考核时间 */
	evaluatedAt: Date;
}

/**
 * 初始化供应商绩效种子数据：为首个合作供应商生成上月、前月两条历史考核
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param supplierId 供应商主键
 * @param supplierName 供应商名称
 *
 * @returns 无内容
 */
async function initPerformance(
	createdAt: Date,
	status: boolean,
	supplierId: number,
	supplierName: string,
): Promise<void> {
	const lastMonth = dayjs().subtract(1, "month");
	const beforeLastMonth = dayjs().subtract(2, "month");

	await db.performances.bulkAdd([
		{
			period: lastMonth.format("YYYY-MM"),
			supplierId,
			supplierName,
			invitedCount: 1,
			quotedCount: 1,
			awardedCount: 1,
			priceDeviation: 0,
			deliveryTotalCount: 0,
			deliveryOnTimeCount: 0,
			deliveryCommitTotalCount: 0,
			deliveryCommitMetCount: 0,
			deliveryRejectCount: 0,
			deliveryOverdueCount: 0,
			deliveryAccuracy: 0,
			responseScore: 100,
			awardScore: 100,
			priceScore: 80,
			deliveryScore: 92,
			qualityScore: 96,
			totalScore: 93,
			level: SUPPLIER_INFO.LEVEL[0],
			remark: "交付及时、质量稳定，季度补货响应积极",
			evaluatorId: 1,
			evaluatorName: "超管",
			evaluatedAt: lastMonth.endOf("month").toDate(),
			status,
			createdAt,
		},
		{
			period: beforeLastMonth.format("YYYY-MM"),
			supplierId,
			supplierName,
			invitedCount: 1,
			quotedCount: 1,
			awardedCount: 0,
			priceDeviation: 0.08,
			deliveryTotalCount: 0,
			deliveryOnTimeCount: 0,
			deliveryCommitTotalCount: 0,
			deliveryCommitMetCount: 0,
			deliveryRejectCount: 0,
			deliveryOverdueCount: 0,
			deliveryAccuracy: 0,
			responseScore: 100,
			awardScore: 60,
			priceScore: 84,
			deliveryScore: 72,
			qualityScore: 78,
			totalScore: 78.3,
			level: SUPPLIER_INFO.LEVEL[2],
			remark: "报价高于最低价，交付周期偏长，需持续改进",
			evaluatorId: 1,
			evaluatorName: "超管",
			evaluatedAt: beforeLastMonth.endOf("month").toDate(),
			status,
			createdAt,
		},
	]);
}

export type { SupplierPerformance };
export { initPerformance };
