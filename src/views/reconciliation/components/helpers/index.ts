/** 对账明细字段与标签 */
const COLUMN_RECONCILIATION = {
	KEY: {
		DIRECTION: "direction",
		SETTLE_AT: "settleAt",
		DOC_CODE: "docCode",
		PARTY: "party",
		BILL_CODE: "billCode",
		AMOUNT: "amount",
		REMAINING: "remainingAfter",
		METHOD: "method",
		OPERATOR: "operatorName",
	},
	LABEL: {
		DIRECTION: "方向",
		SETTLE_AT: "核销时间",
		DOC_CODE: "往来单号",
		PARTY: "客户 / 供应商",
		BILL_CODE: "收付款单号",
		AMOUNT: "核销金额",
		REMAINING: "核销后余额",
		METHOD: "收付款方式",
		OPERATOR: "经办人",
	},
} as const;

/** 对账方向枚举与标签配色 */
const RECONCILIATION_DIRECTION = {
	ALL: "全部",
	RECEIVABLE: "应收核销",
	PAYABLE: "应付核销",
} as const;

/** 方向标签配色：应收回款用 success，应付付款用 warning */
const RECONCILIATION_TAG = {
	应收核销: "success",
	应付核销: "warning",
} as const;

export { COLUMN_RECONCILIATION, RECONCILIATION_DIRECTION, RECONCILIATION_TAG };
