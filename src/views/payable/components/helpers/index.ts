/** 应付账款字段与标签 */
const COLUMN_PAYABLE = {
	KEY: {
		CODE: "code",
		SUPPLIER: "supplierName",
		SOURCE: "source",
		AMOUNT: "amount",
		PAID: "paidAmount",
		REMAINING: "remaining",
		TERM: "termDays",
		DUE: "dueDate",
		STATE: "state",
		BILL_DATE: "billDate",
		INVOICE: "invoiceType",
		ACCOUNT: "bankAccount",
		OPERATOR: "operatorName",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "应付单号",
		SUPPLIER: "供应商",
		SOURCE: "应付来源",
		AMOUNT: "应付金额",
		PAID: "已付金额",
		REMAINING: "未付金额",
		TERM: "账期",
		DUE: "到期日",
		STATE: "状态",
		BILL_DATE: "发生日期",
		INVOICE: "发票类型",
		ACCOUNT: "收款账户",
		OPERATOR: "经办人",
		REMARK: "备注",
	},
} as const;

/** 应付状态标签配色 */
const PAYABLE_TAG = {
	待付款: "warning",
	部分付款: "primary",
	已结清: "success",
} as const;

/**
 * 生成手工录入应付的初始值
 *
 * @returns 应付录入表单初始数据
 */
function initialPayable(): PayableInput {
	return {
		supplierId: 0,
		amount: 0,
		termDays: 30,
		billDate: currentDate(),
		remark: "",
	};
}

/**
 * 计算应付未付余额
 *
 * @param row 应付单
 *
 * @returns 未付金额（元）
 */
function payableBalance(row: Payable): number {
	return roundAmount(row.amount - row.paidAmount);
}

/**
 * 应付来源展示：自动生成显示来源订单号，手工录入显示固定文案
 *
 * @param row 应付单
 *
 * @returns 来源文案
 */
function payableSource(row: Payable): string {
	return row.orderCode === undefined ? FINANCE_INFO.PAYABLE.SOURCE[1] : row.orderCode;
}

/**
 * 拼接供应商收款账户展示文本
 *
 * @param row 应付单
 *
 * @returns 「开户行 · 账号」，缺失时返回占位符
 */
function payableAccount(row: Payable): string {
	return [row.bankName, row.bankAccount].filter((value) => value !== "").join(" · ") || "-";
}

export {
	COLUMN_PAYABLE,
	PAYABLE_TAG,
	initialPayable,
	payableAccount,
	payableBalance,
	payableSource,
};
