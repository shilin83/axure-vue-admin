/** 应收账款字段与标签 */
const COLUMN_RECEIVABLE = {
	KEY: {
		CODE: "code",
		CUSTOMER: "customerName",
		SOURCE: "source",
		AMOUNT: "amount",
		RECEIVED: "receivedAmount",
		REMAINING: "remaining",
		TERM: "termDays",
		DUE: "dueDate",
		STATE: "state",
		BILL_DATE: "billDate",
		OPERATOR: "operatorName",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "应收单号",
		CUSTOMER: "客户名称",
		SOURCE: "应收来源",
		AMOUNT: "应收金额",
		RECEIVED: "已收金额",
		REMAINING: "未收金额",
		TERM: "账期",
		DUE: "到期日",
		STATE: "状态",
		BILL_DATE: "发生日期",
		OPERATOR: "经办人",
		REMARK: "备注",
	},
} as const;

/** 应收状态标签配色 */
const RECEIVABLE_TAG = {
	待收款: "warning",
	部分收款: "primary",
	已结清: "success",
} as const;

/**
 * 生成手工录入应收的初始值
 *
 * @returns 应收录入表单初始数据
 */
function initialReceivable(): ReceivableInput {
	return {
		customerName: "",
		amount: 0,
		termDays: 30,
		billDate: currentDate(),
		invoiceType: DICT_DATA.INVOICE[0],
		remark: "",
	};
}

/**
 * 计算应收未收余额
 *
 * 销售退货红字冲减后可能出现「已收金额 > 冲减后应收金额」的多收场景，
 * 此时未收余额按 0 展示，多收部分在销售退货单上标记需线下退款，避免台账出现负数未收。
 *
 * @param row 应收单
 *
 * @returns 未收金额（元），最小为 0
 */
function receivableBalance(row: Receivable): number {
	return Math.max(0, roundAmount(row.amount - row.receivedAmount));
}

/**
 * 应收来源展示：自动生成显示来源出库单号，手工录入显示固定文案
 *
 * @param row 应收单
 *
 * @returns 来源文案
 */
function receivableSource(row: Receivable): string {
	return row.outboundCode === undefined ? FINANCE_INFO.RECEIVABLE.SOURCE[1] : row.outboundCode;
}

export {
	COLUMN_RECEIVABLE,
	RECEIVABLE_TAG,
	initialReceivable,
	receivableBalance,
	receivableSource,
};
