/** 应付账款页面数据 */
interface PayableProps {
	/** 全部应付账款 */
	data: Payable[];
	/** 全部付款核销明细 */
	paymentItems: PaymentLine[];
	/** 全部付款单 */
	payments: Payment[];
	/** 全部供应商，供手工补录选择 */
	suppliers: Supplier[];
}

/** 应付账款详情弹窗数据 */
interface PayableDetailProps {
	/** 全部付款核销明细 */
	paymentItems: PaymentLine[];
	/** 全部付款单 */
	payments: Payment[];
}

/** 应付账款补录弹窗数据 */
interface PayableWriteProps {
	/** 全部供应商 */
	suppliers: Supplier[];
}

export type { PayableDetailProps, PayableProps, PayableWriteProps };
