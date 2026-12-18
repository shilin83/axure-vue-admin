import { faker } from "@faker-js/faker";

import type { BusinessMetrics } from "../types";

/**
 * 计算当日随机种子
 *
 * 同一天内无论刷新多少次都得到同一组数字，换天才换一套，
 * 避免演示过程中数值乱跳，也便于截图前后对比。
 *
 * @returns 形如 20261214 的数字种子
 */
function dailySeed(): number {
	return Number(dayjs().format("YYYYMMDD"));
}

/**
 * 生成首页经营维度演示指标
 *
 * 原型首页不接真实单据：种子销售订单只有 4 张，聚合出来是「今日 0 单、0 元」，
 * 演示效果差。这里用 faker 生成量级合理的虚拟经营数据，与明细页单据不做关联。
 *
 * @returns 经营指标快照（金额单位：元，数量为整数）
 */
function createBusinessMetrics(): BusinessMetrics {
	faker.seed(dailySeed());

	const todayOrderCount = faker.number.int({ min: 120, max: 320 });
	// 客单价 120~300 元：与订单数相乘得到今日销售额，保证两张卡片互相自洽
	const averageAmount = faker.number.int({ min: 120, max: 300 });

	return {
		todayOrderCount,
		todayAmount: roundAmount(todayOrderCount * averageAmount),
		stockQuantity: faker.number.int({ min: 128000, max: 356000 }),
		warningCount: faker.number.int({ min: 6, max: 24 }),
	};
}

export { createBusinessMetrics };
