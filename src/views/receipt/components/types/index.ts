/** 实收管理页面数据 */
interface ReceiptProps {
	/** 全部收款单 */
	data: Receipt[];
	/** 全部收款核销明细 */
	receiptItems: ReceiptItem[];
	/** 全部应收账款 */
	receivables: Receivable[];
}

/** 收款单详情弹窗数据 */
interface ReceiptDetailProps {
	/** 全部收款核销明细 */
	receiptItems: ReceiptItem[];
}

/** 登记收款弹窗数据 */
interface ReceiptWriteProps {
	/** 全部应收账款，仅未收余额大于 0 的可核销 */
	receivables: Receivable[];
}

export type { ReceiptDetailProps, ReceiptProps, ReceiptWriteProps };
