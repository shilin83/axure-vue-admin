/** 供应商应付对账单字段与标签 */
const COLUMN_MY_PAYABLE = {
	KEY: {
		CODE: "code",
		SOURCE: "orderCode",
		AMOUNT: "amount",
		PAID: "paidAmount",
		REMAINING: "remaining",
		TERM: "termDays",
		DUE: "dueDate",
		STATE: "state",
		BILL_DATE: "billDate",
	},
	LABEL: {
		CODE: "应付单号",
		SOURCE: "来源订单",
		AMOUNT: "应付金额",
		PAID: "已回款",
		REMAINING: "未回款",
		TERM: "账期",
		DUE: "到期日",
		STATE: "回款状态",
		BILL_DATE: "发生日期",
	},
} as const;

/** 回款记录字段与标签 */
const COLUMN_MY_PAYMENT = {
	KEY: {
		CODE: "code",
		AMOUNT: "amount",
		LINES: "lineCount",
		METHOD: "method",
		PAID_AT: "paidAt",
		ACCOUNT: "account",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "付款单号",
		AMOUNT: "回款金额",
		LINES: "核销笔数",
		METHOD: "付款方式",
		PAID_AT: "回款时间",
		ACCOUNT: "付款账户",
		REMARK: "备注",
	},
} as const;

/** 回款状态标签配色：与平台端应付台账保持一致 */
const MY_PAYABLE_TAG = {
	待付款: "warning",
	部分付款: "primary",
	已结清: "success",
} as const;

/**
 * 计算应付单未回款金额
 *
 * @param row 应付单
 *
 * @returns 未回款金额（元）
 */
function payableRemaining(row: Payable): number {
	return roundAmount(row.amount - row.paidAmount);
}

/**
 * 应付来源展示：自动挂账显示来源采购订单号，手工录入显示固定文案
 *
 * @param row 应付单
 *
 * @returns 来源文案
 */
function payableOrderCode(row: Payable): string {
	return row.orderCode ?? FINANCE_INFO.PAYABLE.SOURCE[1];
}

export { COLUMN_MY_PAYABLE, COLUMN_MY_PAYMENT, MY_PAYABLE_TAG, payableOrderCode, payableRemaining };
