/** 收款单字段与标签 */
import Tag from "@/components/Tag/Tag.vue";

const COLUMN_RECEIPT = {
	KEY: {
		CODE: "code",
		CUSTOMER: "customerName",
		AMOUNT: "amount",
		STATE: "state",
		LINES: "lineCount",
		METHOD: "method",
		RECEIVED_AT: "receivedAt",
		ACCOUNT: "account",
		OPERATOR: "operatorName",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "收款单号",
		CUSTOMER: "客户名称",
		AMOUNT: "收款金额",
		STATE: "状态",
		LINES: "核销笔数",
		METHOD: "收款方式",
		RECEIVED_AT: "收款时间",
		ACCOUNT: "收款账户",
		OPERATOR: "经办人",
		REMARK: "备注",
	},
} as const;

/** 收款单头初始值 */
interface ReceiptHeader {
	/** 客户名称 */
	customerName: string;
	/** 收款金额（元） */
	amount: number;
	/** 收款方式 */
	method: PaymentMethod;
	/** 收款账户 */
	account: string;
	/** 收款时间 */
	receivedAt: Date;
	/** 备注 */
	remark: string;
}

/**
 * 生成登记收款的初始值
 *
 * @returns 收款单头初始数据
 */
function initialReceipt(): ReceiptHeader {
	return {
		customerName: "",
		amount: 0,
		method: FINANCE_INFO.METHOD[0],
		account: "",
		receivedAt: currentDate(),
		remark: "",
	};
}

/**
 * 渲染收款单状态标签
 *
 * 红冲单与已作废原单都不属于「正常」收款，必须分开标识，
 * 否则列表上两张互为冲销的单据看起来像重复收款。
 *
 * @param row 收款单
 *
 * @returns 状态标签
 */
function receiptStateTag(row: Receipt) {
	if (row.reversalOfId !== undefined) return h(Tag, { type: "warning", content: "红冲" });
	if (row.state === FINANCE_INFO.DOC_STATE[1]) return h(Tag, { type: "info", content: FINANCE_INFO.DOC_STATE[1] });

	return h(Tag, { type: "success", content: FINANCE_INFO.DOC_STATE[0] });
}

export { COLUMN_RECEIPT, initialReceipt, receiptStateTag };
export type { ReceiptHeader };
