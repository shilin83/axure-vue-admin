/** 对账明细页面数据：由收款/付款核销明细实时聚合，不单独落库 */
interface ReconciliationProps {
	/** 全部收款单 */
	receipts: Receipt[];
	/** 全部收款核销明细 */
	receiptItems: ReceiptItem[];
	/** 全部付款单 */
	payments: Payment[];
	/** 全部付款核销明细 */
	paymentItems: PaymentLine[];
}

/** 一条对账记录：对应一次核销动作 */
interface ReconciliationRecord {
	/** 记录主键：方向前缀 + 核销明细主键，用于表格行 key */
	id: string;
	/** 方向：应收核销 / 应付核销 */
	direction: string;
	/** 核销时间（收款时间 / 付款时间） */
	settleAt: Date;
	/** 往来账单号 */
	docCode: string;
	/** 客户 / 供应商 */
	party: string;
	/** 收付款单号 */
	billCode: string;
	/** 本次核销金额，红冲行为负数 */
	amount: number;
	/** 是否为红冲产生的负向核销行 */
	isReversal: boolean;
	/** 核销后余额 */
	remainingAfter: number;
	/** 收付款方式 */
	method: string;
	/** 经办人 */
	operatorName: string;
}

export type { ReconciliationProps, ReconciliationRecord };
