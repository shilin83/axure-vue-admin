import { omit } from "es-toolkit/object";

/** 绩效考核单字段与标签 */
const COLUMN_PERFORMANCE = {
	KEY: {
		PERIOD: "period",
		SUPPLIER_ID: "supplierId",
		SUPPLIER_NAME: "supplierName",
		INVITED: "invitedCount",
		QUOTED: "quotedCount",
		AWARDED: "awardedCount",
		DEVIATION: "priceDeviation",
		DELIVERY_TOTAL: "deliveryTotalCount",
		DELIVERY_ON_TIME: "deliveryOnTimeCount",
		DELIVERY_COMMIT_TOTAL: "deliveryCommitTotalCount",
		DELIVERY_COMMIT_MET: "deliveryCommitMetCount",
		DELIVERY_REJECT: "deliveryRejectCount",
		DELIVERY_OVERDUE: "deliveryOverdueCount",
		DELIVERY_ACCURACY: "deliveryAccuracy",
		RESPONSE: "responseScore",
		AWARD_SCORE: "awardScore",
		PRICE: "priceScore",
		DELIVERY: "deliveryScore",
		QUALITY: "qualityScore",
		TOTAL: "totalScore",
		LEVEL: "level",
		REMARK: "remark",
		CHANGE_REASON: "changeReason",
		EVALUATOR: "evaluatorName",
		EVALUATED_AT: "evaluatedAt",
	},
	LABEL: {
		PERIOD: "考核周期",
		SUPPLIER_ID: "供应商",
		SUPPLIER_NAME: "供应商",
		INVITED: "邀约次数",
		QUOTED: "报价次数",
		AWARDED: "中标次数",
		DEVIATION: "平均溢价率",
		DELIVERY_TOTAL: "已完成订单",
		DELIVERY_ON_TIME: "按时收货订单",
		DELIVERY_COMMIT_TOTAL: "承诺到货订单",
		DELIVERY_COMMIT_MET: "承诺达成订单",
		DELIVERY_REJECT: "拒单订单",
		DELIVERY_OVERDUE: "逾期未发货",
		DELIVERY_ACCURACY: "数量准确率",
		RESPONSE: "报价响应",
		AWARD_SCORE: "中标表现",
		PRICE: "价格竞争力",
		DELIVERY: "交付履约",
		QUALITY: "质量与服务",
		TOTAL: "综合得分",
		LEVEL: "等级",
		REMARK: "备注",
		CHANGE_REASON: "更正原因",
		EVALUATOR: "考核人",
		EVALUATED_AT: "考核时间",
	},
} as const;

/** 五维考核权重，固定不可配置 */
const PERFORMANCE_WEIGHT = [
	{ key: "responseScore", label: "报价响应", weight: 0.15 },
	{ key: "awardScore", label: "中标表现", weight: 0.15 },
	{ key: "priceScore", label: "价格竞争力", weight: 0.2 },
	{ key: "deliveryScore", label: "交付履约", weight: 0.25 },
	{ key: "qualityScore", label: "质量与服务", weight: 0.25 },
] as const;

/** 综合得分对应的等级下限，按从高到低匹配 */
const PERFORMANCE_LEVEL: [SupplierLevel, number][] = [
	[SUPPLIER_INFO.LEVEL[0], 90],
	[SUPPLIER_INFO.LEVEL[1], 80],
	[SUPPLIER_INFO.LEVEL[2], 70],
	[SUPPLIER_INFO.LEVEL[3], 60],
];

/** 等级标签配色 */
const LEVEL_TAG = {
	战略: "success",
	重点: "primary",
	正常: "info",
	整改: "warning",
	淘汰: "danger",
	未评级: "info",
} as const;

/** 客观指标计算结果 */
interface ObjectiveStat {
	/** 周期内邀约次数 */
	invitedCount: number;
	/** 周期内报价次数 */
	quotedCount: number;
	/** 周期内中标次数 */
	awardedCount: number;
	/** 平均溢价率（小数） */
	priceDeviation: number;
	/** 周期内已完成并收货的采购订单数 */
	deliveryTotalCount: number;
	/** 周期内按时收货的采购订单数 */
	deliveryOnTimeCount: number;
	/** 周期内有供应商预计到货日承诺的已完成订单数 */
	deliveryCommitTotalCount: number;
	/** 周期内按供应商预计到货日达成的订单数 */
	deliveryCommitMetCount: number;
	/** 周期内供应商拒绝的采购订单数 */
	deliveryRejectCount: number;
	/** 周期内超过期望到货日仍未发货的采购订单数 */
	deliveryOverdueCount: number;
	/** 数量准确率（小数，最高 1） */
	deliveryAccuracy: number;
	/** 交付履约得分：有已完成订单时由履约数据自动计算 */
	deliveryScore: number;
	/** 报价响应得分 */
	responseScore: number;
	/** 中标表现得分 */
	awardScore: number;
	/** 价格竞争力得分 */
	priceScore: number;
}

/** 操作日志业务类型 */
const BIZ_TYPE = "供应商绩效";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "生成考核",
	UPDATE: "更新考核",
	LEVEL: "绩效评级",
} as const;

/**
 * 获取当前自然月，格式 YYYY-MM
 *
 * @returns 当前考核周期
 */
function currentPeriod(): string {
	return dayjs().format("YYYY-MM");
}

/**
 * 判断考核周期是否处于更正窗口
 *
 * 当前月可正常考核；上月仅允许在次月前 5 天补录或更正，超过窗口后历史记录只读。
 *
 * @param period 考核周期（YYYY-MM）
 *
 * @returns 是否允许保存
 */
function isWithinCorrectionWindow(period: string): boolean {
	const today = dayjs();
	const current = today.format("YYYY-MM");

	if (period === current) return true;

	const previous = today.subtract(1, "month").format("YYYY-MM");

	return period === previous && today.date() <= 5;
}

/**
 * 创建空白客观指标：无询价数据时各维度按 60 分中性兜底
 *
 * @returns 客观指标
 */
function createObjective(): ObjectiveStat {
	return {
		invitedCount: 0,
		quotedCount: 0,
		awardedCount: 0,
		priceDeviation: 0,
		deliveryTotalCount: 0,
		deliveryOnTimeCount: 0,
		deliveryCommitTotalCount: 0,
		deliveryCommitMetCount: 0,
		deliveryRejectCount: 0,
		deliveryOverdueCount: 0,
		deliveryAccuracy: 0,
		deliveryScore: 80,
		responseScore: 60,
		awardScore: 60,
		priceScore: 60,
	};
}

/**
 * 按已完成订单统计交付履约指标
 *
 * 日期口径统一按天比较，避免期望到货日/预计到货日为 00:00 导致当天到货被判迟到。
 * 存在供应商承诺时：交付履约分 = 50 × 按时率 + 20 × 承诺达成率 + 30 × 数量准确率；
 * 无承诺样本时回退：交付履约分 = 70 × 按时率 + 30 × 数量准确率；
 * 拒单与逾期未发货按每单 5 分扣减，最多扣 30 分；无已完成订单但有履约异常时以 80 为基线扣分。
 *
 * @param supplierId 供应商主键
 * @param period 考核周期（YYYY-MM）
 *
 * @returns 履约指标与自动得分
 */
async function fetchDelivery(
	supplierId: number,
	period: string,
): Promise<
	Pick<
		ObjectiveStat,
		| "deliveryTotalCount"
		| "deliveryOnTimeCount"
		| "deliveryCommitTotalCount"
		| "deliveryCommitMetCount"
		| "deliveryRejectCount"
		| "deliveryOverdueCount"
		| "deliveryAccuracy"
		| "deliveryScore"
	>
> {
	const [orders, orderItems] = await Promise.all([
		db.purchaseOrders.where("supplierId").equals(supplierId).toArray(),
		db.purchaseOrderItems.toArray(),
	]);

	const completedOrders = orders.filter(
		(order) =>
			order.state === ORDER_INFO.STATE[4] &&
			order.receivedAt !== undefined &&
			dayjs(order.receivedAt).format("YYYY-MM") === period,
	);

	// 拒单按拒绝操作时间归属周期，逾期未发货按期望到货日归属周期且要求至今仍未发货
	const deliveryRejectCount = orders.filter(
		(order) =>
			order.state === ORDER_INFO.STATE[5] &&
			order.updatedAt !== undefined &&
			dayjs(order.updatedAt).format("YYYY-MM") === period,
	).length;
	const deliveryOverdueCount = orders.filter(
		(order) =>
			(order.state === ORDER_INFO.STATE[0] || order.state === ORDER_INFO.STATE[1]) &&
			dayjs(order.expectDate).format("YYYY-MM") === period &&
			dayjs(order.expectDate).isBefore(dayjs(), "day"),
	).length;

	const exceptionCount = deliveryRejectCount + deliveryOverdueCount;
	const deduction = Math.min(30, exceptionCount * 5);

	if (completedOrders.length === 0) {
		return {
			deliveryTotalCount: 0,
			deliveryOnTimeCount: 0,
			deliveryCommitTotalCount: 0,
			deliveryCommitMetCount: 0,
			deliveryRejectCount,
			deliveryOverdueCount,
			deliveryAccuracy: 0,
			deliveryScore: Math.max(0, 80 - deduction),
		};
	}

	const deliveryOnTimeCount = completedOrders.filter(
		(order) => !dayjs(order.receivedAt as Date).isAfter(dayjs(order.expectDate), "day"),
	).length;

	// 仅统计供应商发货时填写了预计到货日的订单，未填写的不参与承诺达成率
	const committedOrders = completedOrders.filter(
		(order) => order.estimatedArrival !== null && order.estimatedArrival !== undefined,
	);
	const deliveryCommitMetCount = committedOrders.filter(
		(order) => !dayjs(order.receivedAt as Date).isAfter(dayjs(order.estimatedArrival as Date), "day"),
	).length;

	const completedIds = new Set(completedOrders.map((order) => order.id));
	const relatedItems = orderItems.filter((item) => completedIds.has(item.orderId));
	const orderQuantity = relatedItems.reduce((sum, item) => sum + item.quantity, 0);
	const receivedQuantity = relatedItems.reduce((sum, item) => sum + item.receivedQuantity, 0);
	const deliveryAccuracy = orderQuantity === 0 ? 0 : Math.min(1, receivedQuantity / orderQuantity);
	const onTimeRate = deliveryOnTimeCount / completedOrders.length;
	const commitRate = committedOrders.length === 0 ? 0 : deliveryCommitMetCount / committedOrders.length;
	const baseScore =
		committedOrders.length === 0
			? Math.round(70 * onTimeRate + 30 * deliveryAccuracy)
			: Math.round(50 * onTimeRate + 20 * commitRate + 30 * deliveryAccuracy);

	return {
		deliveryTotalCount: completedOrders.length,
		deliveryOnTimeCount,
		deliveryCommitTotalCount: committedOrders.length,
		deliveryCommitMetCount,
		deliveryRejectCount,
		deliveryOverdueCount,
		deliveryAccuracy,
		deliveryScore: Math.max(0, baseScore - deduction),
	};
}

/** 新增考核单的初始值 */
const INITIAL_PERFORMANCE: SupplierPerformance = {
	id: 0,
	period: currentPeriod(),
	supplierId: 0,
	supplierName: "",
	invitedCount: 0,
	quotedCount: 0,
	awardedCount: 0,
	priceDeviation: 0,
	deliveryTotalCount: 0,
	deliveryOnTimeCount: 0,
	deliveryCommitTotalCount: 0,
	deliveryCommitMetCount: 0,
	deliveryRejectCount: 0,
	deliveryOverdueCount: 0,
	deliveryAccuracy: 0,
	responseScore: 60,
	awardScore: 60,
	priceScore: 60,
	deliveryScore: 80,
	qualityScore: 80,
	totalScore: 80,
	level: SUPPLIER_INFO.LEVEL[5],
	remark: "",
	changeReason: "",
	evaluatorId: 0,
	evaluatorName: "",
	evaluatedAt: currentDate(),
	status: true,
};

/**
 * 按周期统计供应商的询价客观指标
 *
 * 询价单按 createdAt 归属考核周期；价格竞争力仅统计有 2 家及以上报价的可比询价。
 *
 * @param supplierId 供应商主键
 * @param period 考核周期（YYYY-MM）
 *
 * @returns 客观指标与三项客观得分
 */
async function fetchObjective(supplierId: number, period: string): Promise<ObjectiveStat> {
	if (supplierId === 0 || period === "") return createObjective();

	const [inquiries, quotes] = await Promise.all([db.inquiries.toArray(), db.quotes.toArray()]);

	const periodInquiries = inquiries.filter((inquiry) => {
		if (inquiry.createdAt === undefined) return false;

		return dayjs(inquiry.createdAt).format("YYYY-MM") === period && inquiry.supplierIds.includes(supplierId);
	});

	const invitedCount = periodInquiries.length;
	const quotedCount = periodInquiries.filter((inquiry) =>
		quotes.some((quote) => quote.inquiryId === inquiry.id && quote.supplierId === supplierId),
	).length;
	const awardedCount = periodInquiries.filter(
		(inquiry) => inquiry.state === INQUIRY_INFO.STATE[1] && inquiry.awardSupplierId === supplierId,
	).length;

	// 仅统计本供应商参与且有其他供应商同台报价的询价，避免独家报价无法比较价格
	const deviations = periodInquiries.reduce<number[]>((prev, inquiry) => {
		const inquiryQuotes = quotes.filter((quote) => quote.inquiryId === inquiry.id);
		const mine = inquiryQuotes.find((quote) => quote.supplierId === supplierId);

		if (inquiryQuotes.length < 2 || mine === undefined) return prev;

		const lowest = Math.min(...inquiryQuotes.map((quote) => quote.totalAmount));

		if (lowest <= 0) return prev;

		prev.push(mine.totalAmount / lowest - 1);

		return prev;
	}, []);

	const priceDeviation =
		deviations.length === 0 ? 0 : deviations.reduce((sum, value) => sum + value, 0) / deviations.length;
	// 无样本时使用中性 60 分，避免「未参与」反而高于「参与未中标」；有样本按实际表现计分
	const responseScore = invitedCount > 0 ? Math.round((quotedCount / invitedCount) * 100) : 60;
	const awardScore = quotedCount > 0 ? Math.round(60 + (40 * awardedCount) / quotedCount) : 60;
	const priceScore = deviations.length > 0 ? Math.max(60, Math.round(100 - priceDeviation * 200)) : 60;

	// 履约维度由采购订单自动计算，无已完成订单时回退人工分
	const delivery = await fetchDelivery(supplierId, period);

	return {
		...delivery,
		invitedCount,
		quotedCount,
		awardedCount,
		priceDeviation,
		responseScore,
		awardScore,
		priceScore,
	};
}

/**
 * 计算五维加权综合得分
 *
 * @param scores 五维得分
 *
 * @returns 保留 1 位小数的综合得分
 */
function calcTotal(scores: {
	responseScore: number;
	awardScore: number;
	priceScore: number;
	deliveryScore: number;
	qualityScore: number;
}): number {
	const total = PERFORMANCE_WEIGHT.reduce((sum, item) => sum + scores[item.key] * item.weight, 0);

	return Math.round(total * 10) / 10;
}

/**
 * 按综合得分匹配供应商等级
 *
 * @param total 综合得分
 *
 * @returns 命中的供应商等级
 */
function getLevel(total: number): SupplierLevel {
	return PERFORMANCE_LEVEL.find(([, min]) => total >= min)?.[0] ?? SUPPLIER_INFO.LEVEL[4];
}

/**
 * 格式化溢价率展示文本
 *
 * @param value 溢价率小数
 *
 * @returns 百分比文本
 */
function formatDeviation(value: number): string {
	return `${(value * 100).toFixed(2)}%`;
}

/**
 * 格式化数量准确率展示文本
 *
 * @param value 准确率小数
 *
 * @returns 百分比文本
 */
function formatAccuracy(value: number): string {
	return `${Math.round(value * 100)}%`;
}

/**
 * 保存考核单：重新计算客观分与综合得分，回写供应商等级并记录日志
 *
 * @param data 考核单数据（id 为 0 时新增）
 *
 * @returns 保存结果响应
 */
async function savePerformance(data: SupplierPerformance): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const supplier = await db.suppliers.get(data.supplierId);

		if (supplier === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (data.id === 0 && supplier.state !== SUPPLIER_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「合作」状态的供应商可发起绩效考核！";

			return result;
		}

		// 仅当前月可正常考核；上月只在次月前 5 天允许补录或更正，历史周期只读
		if (!isWithinCorrectionWindow(data.period)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅可考核当前月，或次月前 5 天补录/更正上月绩效！";

			return result;
		}

		// 重新考核必须说明更正原因，避免无痕覆盖历史结论
		if (data.id !== 0 && (data.changeReason ?? "").trim().length < 10) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "重新考核需填写不少于 10 个字的更正原因！";

			return result;
		}

		if (data.id === 0) {
			const duplicate = await db.performances
				.where("[supplierId+period]")
				.equals([data.supplierId, data.period])
				.first();

			if (duplicate !== undefined) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "该供应商在当前周期已存在考核记录，请使用「重新考核」！";

				return result;
			}
		}

		const existing = data.id === 0 ? undefined : await db.performances.get(data.id);

		if (data.id !== 0 && existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 保存时以数据库中的询价/报价/订单数据重算客观分，避免页面预览数据过期
		const objective = await fetchObjective(data.supplierId, data.period);
		const exceptionCount = objective.deliveryRejectCount + objective.deliveryOverdueCount;
		const hasBusiness =
			objective.invitedCount > 0 ||
			objective.quotedCount > 0 ||
			objective.awardedCount > 0 ||
			objective.deliveryTotalCount > 0 ||
			exceptionCount > 0;

		// 零业务周期不生成考核单，避免默认分被误评为高等级
		if (!hasBusiness) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该周期暂无业务数据，无需发起考核！";

			return result;
		}

		// 周期内存在履约数据（已完成订单或履约异常）时交付履约分自动计算，否则沿用人工评分
		const deliveryAuto = objective.deliveryTotalCount > 0 || exceptionCount > 0;
		const deliveryScore = deliveryAuto ? objective.deliveryScore : data.deliveryScore;
		const totalScore = calcTotal({
			responseScore: objective.responseScore,
			awardScore: objective.awardScore,
			priceScore: objective.priceScore,
			deliveryScore,
			qualityScore: data.qualityScore,
		});
		const level = getLevel(totalScore);
		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			supplierName: supplier.name,
			...objective,
			deliveryScore,
			totalScore,
			level,
			evaluatorId: getAuth().employeeId,
			evaluatorName: getAuth().name,
			evaluatedAt: now,
			updatedAt: now,
		};

		let performanceId = data.id;
		// 只有当前月考核回写供应商等级；上月更正仅更新记录，避免历史结果覆盖当前等级
		const isCurrentPeriod = data.period === currentPeriod();
		const levelChanged = isCurrentPeriod && supplier.level !== level;

		// 考核单与供应商等级在同一事务内落库，保证等级始终与最新考核结果一致
		await db.transaction("rw", db.performances, db.suppliers, async () => {
			if (performanceId === 0) {
				performanceId = await db.performances.add({
					...payload,
					createdAt: now,
				});
			} else {
				await db.performances.update(performanceId, payload);
			}

			if (levelChanged) {
				await db.suppliers.update(supplier.id, {
					level,
					updatedAt: now,
				});
			}
		});

		// 日志写入失败不阻断主流程，仅打印错误便于排查
		try {
			if (data.id === 0) {
				await writeLog(performanceId, BIZ_TYPE, OPERATE_TYPE.CREATE);
			} else if (existing !== undefined) {
				await writeLog(
					performanceId,
					BIZ_TYPE,
					OPERATE_TYPE.UPDATE,
					diffRecord(existing, { ...existing, ...payload } as SupplierPerformance),
				);
			}

			if (levelChanged) {
				await writeLog(
					supplier.id,
					MENU_PATH[MENU_KEY.SUPPLIER],
					OPERATE_TYPE.LEVEL,
					diffRecord(supplier, { ...supplier, level }),
				);
			}
		} catch (e) {
			console.error(e);
		}

		result.code = data.id === 0 ? HTTP_CODE.CREATED : HTTP_CODE.NO_CONTENT;

		if (data.id === 0) {
			result.message = RESPONSE_MESSAGE.CREATED;
		} else if (!isCurrentPeriod) {
			result.message = "历史考核已更正，未回写供应商当前等级！";
		} else {
			result.message = RESPONSE_MESSAGE.UPDATED;
		}
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_PERFORMANCE,
	INITIAL_PERFORMANCE,
	LEVEL_TAG,
	OPERATE_TYPE,
	PERFORMANCE_LEVEL,
	PERFORMANCE_WEIGHT,
	calcTotal,
	createObjective,
	currentPeriod,
	fetchDelivery,
	fetchObjective,
	formatAccuracy,
	formatDeviation,
	getLevel,
	isWithinCorrectionWindow,
	savePerformance,
};
export type { ObjectiveStat };
