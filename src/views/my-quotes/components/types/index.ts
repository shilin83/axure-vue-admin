interface MyQuotesProps<T = Inquiry> {
	/** 被邀约的询价单列表 */
	data: T[];
	/** 全部询价明细 */
	items: InquiryItem[];
	/** 本供应商的报价单 */
	quotes: Quote[];
	/** 当前登录供应商主键 */
	supplierId: number;
}

/** 报价弹窗入参 */
interface QuoteWriteArgs {
	/** 询价单 */
	inquiry: Inquiry;
	/** 询价明细 */
	items: InquiryItem[];
	/** 已有报价单（修改时传入） */
	quote?: Quote;
	/** 已有报价明细 */
	quoteItems: QuoteItem[];
	/** 当前供应商主键 */
	supplierId: number;
}

type QuoteWriteExpose = {
	open: (args: QuoteWriteArgs) => void;
};

/** 报价弹窗内的明细行：报价字段 + 询价商品快照，便于表格展示 */
interface QuoteDraft extends QuoteItem {
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number;
}

export type { MyQuotesProps, QuoteDraft, QuoteWriteArgs, QuoteWriteExpose };
