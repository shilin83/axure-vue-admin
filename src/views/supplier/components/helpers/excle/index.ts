import { omit, uniq } from "es-toolkit";
import { Workbook, type DataValidation, type Row, type Worksheet } from "exceljs-community";

import { COLUMN_SUPPLIER, INITIAL_SUPPLIER, createSupplier } from "..";

const DEFAULT_SEPARATOR = "、";
const CATEGORY_SPLIT = /[、,，;；]/;
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const TEMPLATE_ROW = 100;

const REQUIRED_HEADERS = [
	COLUMN_SUPPLIER.LABEL.NAME,
	COLUMN_SUPPLIER.LABEL.ADDRESS,
	COLUMN_SUPPLIER.LABEL.TYPE,
	COLUMN_SUPPLIER.LABEL.CATEGORY,
	COLUMN_SUPPLIER.LABEL.TAX_NO,
	COLUMN_SUPPLIER.LABEL.TAX_RATE,
	COLUMN_SUPPLIER.LABEL.INVOICE_TYPE,
	COLUMN_SUPPLIER.LABEL.SETTLE_TYPE,
	COLUMN_SUPPLIER.LABEL.SETTLE_DAY,
	COLUMN_SUPPLIER.LABEL.BANK_NAME,
	COLUMN_SUPPLIER.LABEL.BANK_BRANCH,
	COLUMN_SUPPLIER.LABEL.BANK_ACCOUNT,
	COLUMN_SUPPLIER.LABEL.REMARK,
] as const;

const REQUIRED_VALUES: readonly string[] = REQUIRED_HEADERS.filter((header) => header !== COLUMN_SUPPLIER.LABEL.REMARK);

const EXPORT_COLUMNS = [
	{ header: COLUMN_SUPPLIER.LABEL.CODE, key: COLUMN_SUPPLIER.KEY.CODE },
	{ header: COLUMN_SUPPLIER.LABEL.NAME, key: COLUMN_SUPPLIER.KEY.NAME },
	{ header: COLUMN_SUPPLIER.LABEL.ADDRESS, key: COLUMN_SUPPLIER.KEY.ADDRESS },
	{ header: COLUMN_SUPPLIER.LABEL.CATEGORY, key: COLUMN_SUPPLIER.KEY.CATEGORY },
	{ header: COLUMN_SUPPLIER.LABEL.TYPE, key: COLUMN_SUPPLIER.KEY.TYPE },
	{ header: COLUMN_SUPPLIER.LABEL.LEVEL, key: COLUMN_SUPPLIER.KEY.LEVEL },
	{ header: COLUMN_SUPPLIER.LABEL.STATE, key: COLUMN_SUPPLIER.KEY.STATE },
	{ header: COLUMN_SUPPLIER.LABEL.TAX_NO, key: COLUMN_SUPPLIER.KEY.TAX_NO },
	{ header: COLUMN_SUPPLIER.LABEL.TAX_RATE, key: COLUMN_SUPPLIER.KEY.TAX_RATE },
	{ header: COLUMN_SUPPLIER.LABEL.INVOICE_TYPE, key: COLUMN_SUPPLIER.KEY.INVOICE_TYPE },
	{ header: COLUMN_SUPPLIER.LABEL.SETTLE_TYPE, key: COLUMN_SUPPLIER.KEY.SETTLE_TYPE },
	{ header: COLUMN_SUPPLIER.LABEL.SETTLE_DAY, key: COLUMN_SUPPLIER.KEY.SETTLE_DAY },
	{ header: COLUMN_SUPPLIER.LABEL.BANK_NAME, key: COLUMN_SUPPLIER.KEY.BANK_NAME },
	{ header: COLUMN_SUPPLIER.LABEL.BANK_BRANCH, key: COLUMN_SUPPLIER.KEY.BANK_BRANCH },
	{ header: COLUMN_SUPPLIER.LABEL.BANK_ACCOUNT, key: COLUMN_SUPPLIER.KEY.BANK_ACCOUNT },
	{ header: COLUMN_SUPPLIER.LABEL.REMARK, key: COLUMN_SUPPLIER.KEY.REMARK },
] as const;

/** 由系统维护、不允许导入的列 */
const SYSTEM_COLUMNS: readonly string[] = [
	COLUMN_SUPPLIER.LABEL.CODE,
	COLUMN_SUPPLIER.LABEL.LEVEL,
	COLUMN_SUPPLIER.LABEL.STATE,
];

/** 部分列内容较长，单独放宽列宽 */
const COLUMN_WIDTH: Recordable<number> = {
	[COLUMN_SUPPLIER.KEY.ADDRESS]: 40,
	[COLUMN_SUPPLIER.KEY.REMARK]: 40,
	[COLUMN_SUPPLIER.KEY.BANK_ACCOUNT]: 25,
	[COLUMN_SUPPLIER.KEY.TAX_NO]: 25,
};

/** 模板仅保留可填写列，编码、等级、状态由系统维护 */
const TEMPLATE_COLUMNS = EXPORT_COLUMNS.filter((item) => !SYSTEM_COLUMNS.includes(item.header));
const TYPE_OPTIONS: readonly string[] = SUPPLIER_INFO.TYPE;
const INVOICE_OPTIONS: readonly string[] = DICT_DATA.INVOICE.filter((item) => item !== "");
const SETTLE_OPTIONS: readonly string[] = DICT_DATA.SETTLE.filter((item) => item !== "");

type ParseResult = { data: Omit<Supplier, PrimaryKey> } | { error: string };

/**
 * 创建工作表并写入统一表头样式
 *
 * @param workbook 工作簿
 * @param name 工作表名称
 * @param columns 列定义
 *
 * @returns 已设置表头样式的工作表
 */
function createWorksheet(
	workbook: Workbook,
	name: string,
	columns: readonly { header: string; key: string }[],
): Worksheet {
	const worksheet = workbook.addWorksheet(name);

	worksheet.columns = columns.map((column) => ({
		...column,
		width: COLUMN_WIDTH[column.key] ?? 20,
	}));

	const header = worksheet.getRow(1);

	header.height = 20;
	header.font = { bold: true };
	header.alignment = { vertical: "middle", horizontal: "center" };
	header.eachCell((cell) => {
		cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F7FA" } };
	});

	// 冻结表头，便于大批量录入时对照列名
	worksheet.views = [{ state: "frozen", ySplit: 1 }];

	return worksheet;
}

/**
 * 将 Excel 行解析为供应商数据，同时完成格式与枚举校验
 *
 * @param row 当前行
 * @param columnMap 表头文本与列号的映射
 * @param validCategories 允许的经营范围
 *
 * @returns 解析成功返回数据，失败返回错误提示
 */
function parseRow(row: Row, columnMap: Map<string, number>, validCategories: readonly string[]): ParseResult {
	/**
	 * 读取指定表头列的文本内容
	 *
	 * @param label 表头名称
	 *
	 * @returns 去除首尾空白后的单元格文本，列不存在时返回空字符串
	 */
	const read = (label: string): string => {
		const column = columnMap.get(label);

		return column === undefined ? "" : row.getCell(column).text.trim();
	};

	const errors: string[] = [];

	for (const label of REQUIRED_VALUES) {
		if (read(label) === "") errors.push(`「${label}」不能为空`);
	}

	const type = read(COLUMN_SUPPLIER.LABEL.TYPE);
	if (type !== "" && !TYPE_OPTIONS.includes(type)) errors.push(`类型「${type}」无效`);

	const invoiceType = read(COLUMN_SUPPLIER.LABEL.INVOICE_TYPE);
	if (invoiceType !== "" && !INVOICE_OPTIONS.includes(invoiceType)) {
		errors.push(`发票类型「${invoiceType}」无效`);
	}

	const settleType = read(COLUMN_SUPPLIER.LABEL.SETTLE_TYPE);
	if (settleType !== "" && !SETTLE_OPTIONS.includes(settleType)) {
		errors.push(`结算方式「${settleType}」无效`);
	}

	const categories = uniq(
		read(COLUMN_SUPPLIER.LABEL.CATEGORY)
			.split(CATEGORY_SPLIT)
			.map((item) => item.trim())
			.filter((item) => item !== ""),
	);
	const invalidCategories = categories.filter((item) => !validCategories.includes(item));
	if (invalidCategories.length > 0) {
		errors.push(`经营范围「${invalidCategories.join(DEFAULT_SEPARATOR)}」无效`);
	}

	const taxRate = Number(read(COLUMN_SUPPLIER.LABEL.TAX_RATE).replace("%", ""));
	if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) errors.push("税率需为 0~100 的数字");

	const settleDay = Number(read(COLUMN_SUPPLIER.LABEL.SETTLE_DAY));
	if (!Number.isInteger(settleDay) || settleDay < 0) errors.push("结算天数需为非负整数");

	if (errors.length > 0) return { error: errors.join("；") };

	return {
		data: {
			...omit(INITIAL_SUPPLIER, [TABLE_COLUMN.KEY.ID]),
			name: read(COLUMN_SUPPLIER.LABEL.NAME),
			address: read(COLUMN_SUPPLIER.LABEL.ADDRESS),
			type: type as SupplierType,
			categories: categories as CategoryName[],
			taxNo: read(COLUMN_SUPPLIER.LABEL.TAX_NO),
			taxRate,
			invoiceType: invoiceType as InvoiceType,
			settleType: settleType as SettleType,
			settleDay,
			bankName: read(COLUMN_SUPPLIER.LABEL.BANK_NAME),
			bankBranch: read(COLUMN_SUPPLIER.LABEL.BANK_BRANCH),
			bankAccount: read(COLUMN_SUPPLIER.LABEL.BANK_ACCOUNT),
			remark: read(COLUMN_SUPPLIER.LABEL.REMARK),
		},
	};
}

/**
 * 解析 Excel 并批量新增供应商
 *
 * @param file 用户上传的 Excel 文件
 * @param categories 分类列表，用于匹配经营范围
 *
 * @returns 导入成功数量与失败明细
 */
async function importSuppliers(
	file: File,
	categories: CategoryName[],
): Promise<{
	successCount: number;
	failures: string[];
}> {
	const workbook = new Workbook();

	await workbook.xlsx.load(await file.arrayBuffer());

	const worksheet = workbook.worksheets[0];

	if (worksheet === undefined) throw new Error("未找到工作表");

	const columnMap = new Map<string, number>();

	worksheet.getRow(1).eachCell((cell, column) => columnMap.set(cell.text.trim(), column));

	const missing = REQUIRED_HEADERS.filter((header) => !columnMap.has(header));

	if (missing.length > 0) throw new Error(`缺少列：${missing.join(DEFAULT_SEPARATOR)}`);

	let successCount = 0;
	const failures: string[] = [];

	for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
		const row = worksheet.getRow(rowNumber);

		// 跳过空行，避免用户在表格尾部留下的空行被当作错误数据
		if (row.actualCellCount === 0) continue;

		const result = parseRow(row, columnMap, categories);

		if ("error" in result) {
			failures.push(`第 ${rowNumber} 行：${result.error}`);

			continue;
		}

		// 逐行串行写入，确保唯一性校验基于前一行已入库的数据
		const response = await createSupplier(result.data);

		if (response.code === HTTP_CODE.CREATED) successCount++;
		else failures.push(`第 ${rowNumber} 行：${response.message}`);
	}

	return { successCount, failures };
}

/**
 * 导出供应商列表为 Excel
 *
 * @param rows 供应商列表
 *
 * @returns 无内容
 */
async function exportSuppliers(rows: Supplier[]): Promise<void> {
	const workbook = new Workbook();
	const worksheet = createWorksheet(workbook, "供应商列表", EXPORT_COLUMNS);

	for (const row of rows) {
		worksheet.addRow({
			...row,
			[COLUMN_SUPPLIER.KEY.CATEGORY]: row.categories.join(DEFAULT_SEPARATOR),
		});
	}

	const buffer = await workbook.xlsx.writeBuffer();

	downloadBlob(
		new Blob([new Uint8Array(buffer)], { type: XLSX_MIME }),
		`供应商列表_${dayjs().format("YYYYMMDDHHmmss")}.xlsx`,
	);
}

/**
 * 下载供应商导入模板：仅保留可填写字段，并为枚举字段设置下拉选项
 *
 * @param categories 经营范围为多选字段，Excel 不支持多选下拉，改为批注提示分隔符写法，导入时逐项校验
 *
 * @returns 无内容
 */
async function downloadTemplate(categories: CategoryName[]): Promise<void> {
	const workbook = new Workbook();
	const worksheet = createWorksheet(workbook, "供应商导入模板", TEMPLATE_COLUMNS);

	const enumColumns: readonly [string, readonly string[]][] = [
		[COLUMN_SUPPLIER.KEY.TYPE, TYPE_OPTIONS],
		[COLUMN_SUPPLIER.KEY.INVOICE_TYPE, INVOICE_OPTIONS],
		[COLUMN_SUPPLIER.KEY.SETTLE_TYPE, SETTLE_OPTIONS],
	];

	for (const [key, options] of enumColumns) {
		const column = TEMPLATE_COLUMNS.findIndex((item) => item.key === key) + 1;
		const validation: DataValidation = {
			type: "list",
			allowBlank: true,
			formulae: [`"${options.join(",")}"`],
			showErrorMessage: true,
			errorTitle: "输入有误",
			error: `请从下拉列表中选择：${options.join(DEFAULT_SEPARATOR)}`,
		};

		for (let rowNumber = 2; rowNumber <= TEMPLATE_ROW; rowNumber++) {
			worksheet.getCell(rowNumber, column).dataValidation = validation;
		}
	}

	// Excel 下拉仅支持单选，经营范围改为表头批注提示多值分隔符
	const categoryColumn = TEMPLATE_COLUMNS.findIndex((item) => item.key === COLUMN_SUPPLIER.KEY.CATEGORY) + 1;

	worksheet.getCell(1, categoryColumn).note =
		`多个经营范围请使用「${DEFAULT_SEPARATOR}」分隔，可选：${categories.join(DEFAULT_SEPARATOR)}`;

	const buffer = await workbook.xlsx.writeBuffer();

	downloadBlob(new Blob([new Uint8Array(buffer)], { type: XLSX_MIME }), "供应商导入模板.xlsx");
}

/**
 * 触发浏览器下载
 *
 * @param blob 文件内容
 * @param filename 文件名
 *
 * @returns 无内容
 */
function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");

	link.href = url;
	link.download = filename;
	link.click();

	URL.revokeObjectURL(url);
}

export { importSuppliers, exportSuppliers, downloadTemplate };
