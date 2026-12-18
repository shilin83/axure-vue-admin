/** 实付管理页面数据 */
interface PaymentProps {
	/** 全部付款单 */
	data: Payment[];
	/** 全部付款核销明细 */
	paymentItems: PaymentLine[];
	/** 全部应付账款 */
	payables: Payable[];
}

/** 付款单详情弹窗数据 */
interface PaymentDetailProps {
	/** 全部付款核销明细 */
	paymentItems: PaymentLine[];
}

/** 登记付款弹窗数据 */
interface PaymentWriteProps {
	/** 全部应付账款，仅未付余额大于 0 的可核销 */
	payables: Payable[];
}

export type { PaymentDetailProps, PaymentProps, PaymentWriteProps };
