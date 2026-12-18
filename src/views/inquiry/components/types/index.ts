interface InquiryProps<T = Inquiry> {
	/** 询价单列表 */
	data: T[];
	/** 全部询价明细 */
	items: InquiryItem[];
	/** 全部报价单 */
	quotes: Quote[];
	/** 全部报价明细 */
	quoteItems: QuoteItem[];
	/** 全部供应商 */
	suppliers: Supplier[];
	/** 平台商品列表 */
	goods: Goods[];
	/** 平台商品 SKU 列表 */
	skus: Sku[];
}

interface WriteProps {
	/** 平台商品列表 */
	goods: Goods[];
	/** 平台商品 SKU 列表 */
	skus: Sku[];
	/** 全部报价单，用于判断是否已产生报价 */
	quotes: Quote[];
	/** 全部供应商 */
	suppliers: Supplier[];
}

interface CompareProps {
	/** 全部询价明细 */
	items: InquiryItem[];
	/** 全部报价单 */
	quotes: Quote[];
	/** 全部报价明细 */
	quoteItems: QuoteItem[];
	/** 全部供应商 */
	suppliers: Supplier[];
}

export type { CompareProps, InquiryProps, WriteProps };
