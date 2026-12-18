interface Quote extends BaseModel {
	/** 所属询价单主键 */
	inquiryId: number;
	/** 报价供应商主键 */
	supplierId: number;
	/** 报价总额（元）= Σ(单价 × 询价数量) */
	totalAmount: number;
	/** 首次报价时间 */
	quotedAt: Date;
}

interface QuoteItem extends BaseModel {
	/** 所属报价单主键 */
	quoteId: number;
	/** 对应询价明细主键 */
	inquiryItemId: number;
	/** 含税单价（元） */
	unitPrice: number;
	/** 供货周期（天） */
	leadTime: number;
	/** 备注 */
	remark: string;
}

export type { Quote, QuoteItem };
