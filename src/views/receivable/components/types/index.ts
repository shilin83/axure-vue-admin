/** 应收账款页面数据 */
interface ReceivableProps {
	/** 全部应收账款 */
	data: Receivable[];
	/** 全部收款核销明细 */
	receiptItems: ReceiptItem[];
	/** 全部收款单，用于核销记录展示单号与收款时间 */
	receipts: Receipt[];
}

/** 应收账款详情弹窗数据 */
interface ReceivableDetailProps {
	/** 全部收款核销明细 */
	receiptItems: ReceiptItem[];
	/** 全部收款单 */
	receipts: Receipt[];
}

export type { ReceivableDetailProps, ReceivableProps };
