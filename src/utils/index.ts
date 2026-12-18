import dayjs from "dayjs";
import { isEqual, isJSONArray } from "es-toolkit/predicate";
import { Workbook } from "exceljs-community";

/**
 * 创建应用根节点
 *
 * @returns 根节点 DOM 元素
 */
function createRoot(): HTMLElement {
	const el = document.createElement("div");

	el.id = "app";
	document.body.appendChild(el);

	return el;
}

/**
 * 获取当前日期
 *
 * @returns 当前日期
 */
function currentDate(): Date {
	return dayjs().toDate();
}

/**
 * 格式化日期
 *
 * @param date 输入日期
 * @param format 日期格式，默认值为 "YYYY-MM-DD HH:mm:ss"
 *
 * @returns 格式化后的日期字符串
 */

function formatDate(date: Date, format: string = "YYYY-MM-DD HH:mm:ss"): string {
	return dayjs(date).format(format);
}

/**
 * 将字典值转换为下拉选项
 *
 * @param values 字典值列表
 *
 * @returns 下拉选项列表
 */
function dictOptions(dict: readonly string[]): DictOptions[] {
	return dict
		.filter((value) => value !== "")
		.map((value, index) => ({
			id: index + 1,
			label: value,
			value,
		}));
}

/**
 * 过滤状态文本
 *
 * @returns 状态文本数组
 */
function filterStatus(): {
	value: boolean;
	text: (typeof STATUS_TEXT)[number];
}[] {
	return Object.values([true, false]).map((value) => ({
		value,
		text: value ? STATUS_TEXT[0] : STATUS_TEXT[1],
	}));
}

/**
 * 跳转页面
 *
 * @param key 路由键
 *
 * @returns 无内容
 */
function redirectPage(key: MenuKey): void {
	if (!Object.values(MENU_KEY).includes(key)) {
		useNotification().warning("暂未开放，敬请期待！");
		return;
	}

	if (import.meta.env.DEV) {
		window.location.href = `/${key}/`;
	} else {
		const dom = document.querySelector('[data-label="page"] input');
		if (dom !== null && dom instanceof HTMLInputElement) {
			dom.value = MENU_PATH[key];
			dom.dispatchEvent(
				new Event("input", {
					bubbles: true,
				}),
			);
		} else {
			throw new Error("DOM 不存在！");
		}
	}
}

/**
 * 一维数组转树形结构：将扁平化的列表根据父级引用组装为树，父级缺失的节点作为根节点
 *
 * @param items 数据列表
 * @param idKey 主键字段名，默认 id
 * @param parentId 父级字段名，默认 parentId
 * @param childrenKey 子级字段名，默认 children
 *
 * @returns 树形结构数组
 */
function buildTree<T extends Recordable<any>>(
	items: T[],
	idKey: PrimaryKey = TABLE_COLUMN.KEY.ID,
	parentId: keyof T = "parentId",
	childrenKey: keyof T = "children",
): T[] {
	if (items.length === 0) return [];

	const map = new Map<PrimaryKey, T>(
		items.map((item) => {
			return [
				item[idKey],
				{
					...item,
					[childrenKey]: [],
				},
			] as const;
		}),
	);

	return items.reduce<T[]>((prev, curr) => {
		const item = map.get(curr[idKey]);
		if (item === undefined) return prev;

		if (item[parentId] === 0) {
			prev.push(item);
		} else {
			const parent = map.get(item[parentId]);
			if (parent === undefined) {
				prev.push(item);
			} else {
				parent[childrenKey].push(item);
			}
		}

		return prev;
	}, []);
}

/**
 * 对比变更前后的数据，仅保留发生变化的字段
 *
 * @param before 变更前的数据
 * @param after 变更后的数据
 *
 * @returns 变更内容快照，包含变化字段的前后值
 */
function diffRecord(before: object, after: object): Log["operateContent"] {
	const prev = before as Recordable<any>;
	const next = after as Recordable<any>;

	const changes: Log["operateContent"] = {
		before: {},
		after: {},
	};

	Object.keys(next).forEach((key) => {
		if (key === TABLE_COLUMN.KEY.CREATED_AT || key === TABLE_COLUMN.KEY.UPDATED_AT || key === "children") return;

		const beforeValue = prev[key];
		const afterValue = next[key];

		if (!beforeValue && !afterValue) return;
		if (beforeValue === afterValue) return;
		if (beforeValue instanceof Date && afterValue instanceof Date && beforeValue.getTime() === afterValue.getTime()) return;
		if (isJSONArray(beforeValue) && isJSONArray(afterValue) && isEqual(beforeValue, afterValue)) return;

		changes.before[key] = beforeValue ?? null;
		changes.after[key] = afterValue ?? null;
	});

	return changes;
}

/**
 * 金额四舍五入保留两位小数
 *
 * 统一全链路金额口径：明细小计与主表总额都必须经过本函数，
 * 否则浮点累加会出现 0.30000000000000004 类尾差，导致「总额 ≠ 明细之和」。
 *
 * @param value 待处理金额
 *
 * @returns 保留两位小数的金额
 */
function roundAmount(value: number): number {
	return Math.round(value * 100) / 100;
}

/**
 * 计算密码摘要（SHA-256 十六进制）
 *
 * 本地原型没有服务端，无法实现加盐后端的口令校验；此处至少避免明文落库，
 * 登录、重置密码、修改密码与账号初始化必须统一走本函数，保证比对口径一致。
 *
 * @param value 明文密码
 *
 * @returns 密码摘要
 */
async function hashPassword(value: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));

	return Array.from(new Uint8Array(digest))
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
}

/**
 * 判断往来账是否逾期
 *
 * 逾期是派生标签而非落库状态：按「未结清且到期日早于今天」实时计算，
 * 避免跨天后需要批量刷库改状态；应收、应付、对账三处共用同一口径。
 *
 * @param dueDate 到期日
 * @param state 往来账状态
 *
 * @returns 是否逾期
 */
function isOverdue(dueDate: Date, state: string): boolean {
	if (state === FINANCE_INFO.RECEIVABLE.STATE[2]) return false;

	return dayjs(dueDate).startOf("day").isBefore(dayjs().startOf("day"));
}

/**
 * 金额展示格式化
 *
 * 财务页面统一以「¥ 123.45」展示两位小数，避免各模块自行拼接导致精度与符号不一致。
 *
 * @param value 金额（元）
 *
 * @returns 带货币符号的金额文本
 */
function formatMoney(value: number | undefined): string {
	return `¥ ${(value ?? 0).toFixed(2)}`;
}

/** Excel 导出列定义 */
interface ExcelColumn {
	/** 列标题 */
	header: string;
	/** 取值字段名 */
	key: string;
	/** 列宽，默认 20 */
	width?: number;
}

/** 浏览器下载 Excel 的 MIME 类型 */
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * 将列表数据导出为 Excel 并触发浏览器下载
 *
 * 统一表头样式与冻结首行，列宽按需放宽；文件名追加时间戳避免覆盖历史导出。
 *
 * @param options 导出配置：文件名、工作表名、列定义与数据行
 *
 * @returns 无内容
 */
async function exportExcel(options: {
	fileName: string;
	sheetName: string;
	columns: ExcelColumn[];
	rows: Recordable<any>[];
}): Promise<void> {
	const workbook = new Workbook();
	const worksheet = workbook.addWorksheet(options.sheetName);

	worksheet.columns = options.columns.map((column) => ({
		header: column.header,
		key: column.key,
		width: column.width ?? 20,
	}));

	const header = worksheet.getRow(1);

	header.font = { bold: true };
	header.alignment = { vertical: "middle", horizontal: "center" };
	header.eachCell((cell) => {
		cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F7FA" } };
	});

	// 冻结表头，长列表滚动时仍可对照列名
	worksheet.views = [{ state: "frozen", ySplit: 1 }];

	for (const row of options.rows) worksheet.addRow(row);

	const buffer = await workbook.xlsx.writeBuffer();
	const url = URL.createObjectURL(new Blob([new Uint8Array(buffer)], { type: XLSX_MIME }));
	const link = document.createElement("a");

	link.href = url;
	link.download = `${options.fileName}_${dayjs().format("YYYYMMDDHHmmss")}.xlsx`;
	link.click();
	URL.revokeObjectURL(url);
}

/**
 * 计算库存可用数量
 *
 * 冻结库存已被质检等场景占用，预占库存已被销售订单承诺给客户；
 * 出库、报损移出等消耗库存的操作只能使用剩余可用部分，否则会出现
 * 「账面有货但实际既不能发也不能报损」的超卖。
 *
 * @param inventory 库存台账行
 *
 * @returns 可用数量（不为负）
 */
function availableQuantity(inventory: Inventory): number {
	const frozen = inventory.frozenQuantity ?? 0;
	const reserved = inventory.reservedQuantity ?? 0;

	return Math.max(0, inventory.quantity - frozen - reserved);
}

/**
 * 生成入库批次号
 *
 * @param now 业务发生时间
 * @param sequence 当日批次序号（从 1 开始）
 *
 * @returns 批次号，格式 P{yyyyMMdd}{三位序号}
 */
function formatBatchNo(now: Date, sequence: number): string {
	return `P${dayjs(now).format("YYYYMMDD")}${String(sequence).padStart(3, "0")}`;
}

/**
 * 按商品品类保质期推算批次生产日期与到期日
 *
 * 生产日期默认取入库当日，到期日 = 生产日期 + 品类保质期天数；
 * 品类缺失时使用默认保质期，避免批次到期日为空导致临期统计失真。
 *
 * @param now 业务发生时间
 * @param category 商品品类
 *
 * @returns 生产日期与到期日
 */
function buildBatchDates(
	now: Date,
	category?: CategoryName,
): { productionDate: Date; expiryDate: Date } {
	const days = GOODS_SHELF_LIFE[category ?? ""] ?? SHELF_LIFE_DEFAULT;
	const productionDate = dayjs(now).startOf("day").toDate();

	return {
		productionDate,
		expiryDate: dayjs(productionDate).add(days, "day").toDate(),
	};
}

/**
 * 判断批次是否临期（到期日距今不超过阈值）
 *
 * @param expiryDate 批次到期日
 *
 * @returns 临期或已过期返回 true
 */
function isExpiringSoon(expiryDate: Date | undefined): boolean {
	if (expiryDate === undefined) return false;

	return dayjs(expiryDate).diff(dayjs().startOf("day"), "day") <= EXPIRY_WARNING_DAYS;
}

export {
	dayjs,
	createRoot,
	redirectPage,
	currentDate,
	formatDate,
	buildTree,
	dictOptions,
	filterStatus,
	diffRecord,
	roundAmount,
	hashPassword,
	isOverdue,
	formatMoney,
	exportExcel,
	availableQuantity,
	formatBatchNo,
	buildBatchDates,
	isExpiringSoon,
};
