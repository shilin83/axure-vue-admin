/** 付款单字段与标签 */
import Tag from "@/components/Tag/Tag.vue";

const COLUMN_PAYMENT = {
	KEY: {
		CODE: "code",
		SUPPLIER: "supplierName",
		AMOUNT: "amount",
		STATE: "state",
		LINES: "lineCount",
		METHOD: "method",
		PAID_AT: "paidAt",
		ACCOUNT: "account",
		OPERATOR: "operatorName",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "付款单号",
		SUPPLIER: "供应商",
		AMOUNT: "付款金额",
		STATE: "状态",
		LINES: "核销笔数",
		METHOD: "付款方式",
		PAID_AT: "付款时间",
		ACCOUNT: "付款账户",
		OPERATOR: "经办人",
		REMARK: "备注",
	},
} as const;

/** 付款单头初始值 */
interface PaymentHeader {
	/** 供应商主键，0 表示未选择 */
	supplierId: number;
	/** 供应商名称快照 */
	supplierName: string;
	/** 付款金额（元） */
	amount: number;
	/** 付款方式 */
	method: PaymentMethod;
	/** 付款账户 */
	account: string;
	/** 付款时间 */
	paidAt: Date;
	/** 备注 */
	remark: string;
}

/**
 * 生成登记付款的初始值
 *
 * @returns 付款单头初始数据
 */
function initialPayment(): PaymentHeader {
	return {
		supplierId: 0,
		supplierName: "",
		amount: 0,
		method: FINANCE_INFO.METHOD[0],
		account: "",
		paidAt: currentDate(),
		remark: "",
	};
}

/**
 * 渲染付款单状态标签
 *
 * 红冲单与已作废原单都不属于「正常」付款，必须分开标识，
 * 否则列表上两张互为冲销的单据看起来像重复付款。
 *
 * @param row 付款单
 *
 * @returns 状态标签
 */
function paymentStateTag(row: Payment) {
	if (row.reversalOfId !== undefined) return h(Tag, { type: "warning", content: "红冲" });
	if (row.state === FINANCE_INFO.DOC_STATE[1]) return h(Tag, { type: "info", content: FINANCE_INFO.DOC_STATE[1] });

	return h(Tag, { type: "success", content: FINANCE_INFO.DOC_STATE[0] });
}

export { COLUMN_PAYMENT, initialPayment, paymentStateTag };
export type { PaymentHeader };
