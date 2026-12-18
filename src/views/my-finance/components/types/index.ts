/** 供应商财务对账页面数据 */
interface MyFinanceProps {
	/** 当前供应商的应付账款 */
	payables: Payable[];
	/** 当前供应商的付款单（回款记录） */
	payments: Payment[];
	/** 当前供应商付款单的核销明细 */
	paymentItems: PaymentLine[];
}

/** 应付单详情弹窗数据 */
interface MyFinanceDetailProps {
	/** 当前供应商付款单的核销明细 */
	paymentItems: PaymentLine[];
	/** 当前供应商的付款单 */
	payments: Payment[];
}

export type { MyFinanceDetailProps, MyFinanceProps };
