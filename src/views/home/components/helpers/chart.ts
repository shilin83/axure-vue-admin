import { faker } from "@faker-js/faker";

import type { ChartData, RankRow } from "../types";

/** 榜单商品池：贴近京东在售商品，名称 + 规格 + 售价（元） */
const RANK_POOL = [
	{ name: "Apple iPhone 16", spec: "128GB 黑色", price: 5999 },
	{ name: "小米 15 Pro", spec: "12G+512G", price: 5299 },
	{ name: "华为 Mate 70", spec: "256GB 雪域白", price: 6499 },
	{ name: "联想 小新 Pro 16", spec: "32G+1T", price: 6299 },
	{ name: "海尔 变频对开门冰箱", spec: "501L", price: 3299 },
	{ name: "美的 新一级能效空调", spec: "1.5匹", price: 2699 },
	{ name: "戴森 吹风机", spec: "HD15", price: 2999 },
	{ name: "索尼 头戴式降噪耳机", spec: "WH-1000XM5", price: 2299 },
	{ name: "罗技 无线鼠标", spec: "MX Master 3S", price: 699 },
	{ name: "格力 塔式电风扇", spec: "落地款", price: 399 },
] as const;

/**
 * 生成「月份 + 用途」维度的随机种子
 *
 * 同一月份反复切换回来得到同一组数据，不同图表的 salt 不同，
 * 避免趋势线与榜单共用同一条随机序列导致数值重复。
 *
 * @param month 月份字符串（YYYY-MM），空值取当前月
 * @param salt 用途偏移量
 *
 * @returns faker 随机种子
 */
function monthSeed(month: Nullable<string>, salt: number): number {
	const base = month === null || month === "" ? dayjs().format("YYYYMM") : month.replace("-", "");

	return Number(base) * 10 + salt;
}

/**
 * 生成销售趋势虚拟数据
 *
 * 预计线用正弦节律叠加小幅噪声生成整月波动，实际线在预计值上下浮动，两条线才会互相穿插；
 * 当月只画到今天，历史月份画满整月，与月份选择器口径保持一致。
 *
 * @param month 月份字符串（YYYY-MM），空值取当前月
 *
 * @returns 折线图数据（万元），未来日期为 null 以断开折线
 */
function buildTrendChart(month: Nullable<string>): ChartData {
	const target = month === null || month === "" ? dayjs() : dayjs(month);

	faker.seed(monthSeed(month, 7));

	const daysInMonth = target.daysInMonth();
	const lastDay = target.format("YYYY-MM") === dayjs().format("YYYY-MM") ? dayjs().date() : daysInMonth;
	const dates = Array.from({ length: daysInMonth }, (_, index) => target.date(index + 1).format("MM/DD"));

	// 预计线：正弦节律 + ±5% 噪声，保证整月起伏自然且不会因触底夹紧形成平段
	const base = faker.number.int({ min: 45000, max: 75000 });
	const phase = faker.number.float({ min: 0, max: Math.PI * 2 });
	const amplitude = faker.number.float({ min: 0.12, max: 0.22 });
	const forecastData = dates.map((_, index) => {
		const wave = Math.sin(phase + ((index + 1) / daysInMonth) * Math.PI * 3);
		const noise = faker.number.int({ min: -5, max: 5 }) / 100;

		return +((base * (1 + wave * amplitude + noise)) / 10000).toFixed(2);
	});

	// 实际线：在当天预计值上下浮动 ±18%，当天之后的日期留空断开
	const actualData = dates.map((_, index) => {
		if (index + 1 > lastDay) return null;

		const deviation = 1 + faker.number.int({ min: -18, max: 18 }) / 100;

		return +((forecastData[index] ?? 0) * deviation).toFixed(2);
	});

	return { dates, forecastData, actualData };
}

/**
 * 生成指定月份的榜单虚拟数据
 *
 * 从商品池随机取 5 个 SKU，销量随机、金额按「销量 × 售价」推导，
 * 保证同一行里销量与销售额逻辑自洽，不会出现「销量低但金额畸高」的假数据。
 *
 * @param month 月份字符串（YYYY-MM），空值取当前月
 *
 * @returns 5 行未排序的榜单数据（金额单位：元）
 */
function buildRankRows(month: Nullable<string>): RankRow[] {
	faker.seed(monthSeed(month, 2));

	return faker.helpers.shuffle([...RANK_POOL]).slice(0, 5).map((item) => {
		const volume = faker.number.int({ min: 26, max: 420 });

		return {
			name: `${item.name} · ${item.spec}`,
			volume,
			amount: roundAmount(volume * item.price),
		};
	});
}

export { buildRankRows, buildTrendChart };
