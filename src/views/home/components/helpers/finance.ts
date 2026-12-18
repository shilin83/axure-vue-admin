import { faker } from "@faker-js/faker";

import type { FinanceMetrics } from "../types";

/**
 * 生成首页资金维度演示指标
 *
 * 与经营指标一致走 faker 虚拟数据，不读取应收/应付台账：
 * 种子台账只有 2 张应收、2 张应付，聚合后金额与笔数都偏小，展示效果不足。
 *
 * @returns 资金指标快照（金额单位：元，笔数为整数）
 */
function createFinanceMetrics(): FinanceMetrics {
	// 种子 +1 与经营指标错开，避免两组数字出现完全相同的随机序列
	faker.seed(Number(dayjs().format("YYYYMMDD")) + 1);

	const receivableCount = faker.number.int({ min: 4, max: 14 });
	const payableCount = faker.number.int({ min: 3, max: 11 });

	return {
		receivableRemaining: roundAmount(faker.number.float({ min: 186000, max: 726000, fractionDigits: 2 })),
		payableRemaining: roundAmount(faker.number.float({ min: 92000, max: 486000, fractionDigits: 2 })),
		receivableCount,
		payableCount,
		// 逾期笔数上限取未结清笔数：避免出现「逾期 5 笔 / 共 4 笔」的矛盾数据
		receivableOverdueCount: faker.number.int({ min: 0, max: Math.min(3, receivableCount) }),
		payableOverdueCount: faker.number.int({ min: 0, max: Math.min(2, payableCount) }),
	};
}

export { createFinanceMetrics };
