/** 应收账款：由销售出库自动生成或财务手工补录 */
interface Receivable extends BaseModel {
	/** 应收单号，格式 YS{unix}{序号} */
	code: string;
	/** 客户名称，自动生成时取出库单出库对象 */
	customerName: string;
	/** 往来客户主键：取来源销售订单/出库单的客户，手工录入按名称匹配客户档案 */
	customerId?: number;
	/** 应收来源 */
	source: ReceivableSource;
	/** 来源销售出库单主键，手工录入为空 */
	outboundId?: number;
	/** 来源销售出库单号快照 */
	outboundCode?: string;
	/** 应收金额（元） */
	amount: number;
	/** 累计实收金额（元） */
	receivedAmount: number;
	/** 应收状态 */
	state: ReceivableState;
	/** 应收发生日 */
	billDate: Date;
	/** 账期天数 */
	termDays: number;
	/** 到期日 = 发生日 + 账期天数 */
	dueDate: Date;
	/** 发票类型 */
	invoiceType: InvoiceType;
	/** 备注 */
	remark: string;
	/** 结清时间 */
	closedAt?: Date;
	/** 经办人主键 */
	operatorId: number;
	/** 经办人姓名快照 */
	operatorName: string;
}

/** 应付账款：由采购订单履约完成自动生成或财务手工补录 */
interface Payable extends BaseModel {
	/** 应付单号，格式 YF{unix}{序号} */
	code: string;
	/** 供应商主键 */
	supplierId: number;
	/** 供应商名称快照 */
	supplierName: string;
	/** 应付来源 */
	source: PayableSource;
	/** 来源采购订单主键，手工录入为空 */
	orderId?: number;
	/** 来源采购订单号快照 */
	orderCode?: string;
	/** 应付金额 = ∑(实收数量 × 采购单价) */
	amount: number;
	/** 累计实付金额（元） */
	paidAmount: number;
	/** 应付状态 */
	state: PayableState;
	/** 应付发生日 */
	billDate: Date;
	/** 账期天数 */
	termDays: number;
	/** 到期日 = 发生日 + 账期天数 */
	dueDate: Date;
	/** 发票类型 */
	invoiceType: InvoiceType;
	/** 供应商开户行 */
	bankName: string;
	/** 供应商银行账号 */
	bankAccount: string;
	/** 备注 */
	remark: string;
	/** 结清时间 */
	closedAt?: Date;
	/** 经办人主键 */
	operatorId: number;
	/** 经办人姓名快照 */
	operatorName: string;
}

/** 收款单（实收）：单头总额恒等于核销明细之和 */
interface Receipt extends BaseModel {
	/** 收款单号，格式 SK{unix}{序号} */
	code: string;
	/** 客户名称 */
	customerName: string;
	/** 往来客户主键：按收款客户名称匹配客户档案 */
	customerId?: number;
	/** 收款总额（元） */
	amount: number;
	/** 收款方式 */
	method: PaymentMethod;
	/** 收款账户 */
	account: string;
	/** 收款时间 */
	receivedAt: Date;
	/** 经办人主键 */
	operatorId: number;
	/** 经办人姓名快照 */
	operatorName: string;
	/** 备注 */
	remark: string;
	/** 单据状态：作废只打标记，原单与红冲单均保留以便追溯 */
	state: (typeof FINANCE_INFO.DOC_STATE)[number];
	/** 作废原因，仅已作废的原单有值 */
	voidReason?: string;
	/** 作废时间 */
	voidedAt?: Date;
	/** 作废操作人姓名快照 */
	voidedByName?: string;
	/** 被红冲的原单主键，仅红冲单有值 */
	reversalOfId?: number;
	/** 被红冲的原单号快照，仅红冲单有值 */
	reversalOfCode?: string;
}

/** 收款核销明细：一次核销一行，保留核销后余额快照供对账追溯 */
interface ReceiptItem extends BaseModel {
	/** 所属收款单主键 */
	receiptId: number;
	/** 核销的应收单主键 */
	receivableId: number;
	/** 应收单号快照 */
	receivableCode: string;
	/** 本次核销金额（元） */
	amount: number;
	/** 核销后应收余额（元） */
	remainingAfter: number;
}

/** 付款单（实付）：字段与收款单对称 */
interface Payment extends BaseModel {
	/** 付款单号，格式 FK{unix}{序号} */
	code: string;
	/** 供应商主键 */
	supplierId: number;
	/** 供应商名称快照 */
	supplierName: string;
	/** 付款总额（元） */
	amount: number;
	/** 付款方式 */
	method: PaymentMethod;
	/** 付款账户 */
	account: string;
	/** 付款时间 */
	paidAt: Date;
	/** 经办人主键 */
	operatorId: number;
	/** 经办人姓名快照 */
	operatorName: string;
	/** 备注 */
	remark: string;
	/** 单据状态：作废只打标记，原单与红冲单均保留以便追溯 */
	state: (typeof FINANCE_INFO.DOC_STATE)[number];
	/** 作废原因，仅已作废的原单有值 */
	voidReason?: string;
	/** 作废时间 */
	voidedAt?: Date;
	/** 作废操作人姓名快照 */
	voidedByName?: string;
	/** 被红冲的原单主键，仅红冲单有值 */
	reversalOfId?: number;
	/** 被红冲的原单号快照，仅红冲单有值 */
	reversalOfCode?: string;
}

/** 付款核销明细 */
interface PaymentLine extends BaseModel {
	/** 所属付款单主键 */
	paymentId: number;
	/** 核销的应付单主键 */
	payableId: number;
	/** 应付单号快照 */
	payableCode: string;
	/** 本次核销金额（元） */
	amount: number;
	/** 核销后应付余额（元） */
	remainingAfter: number;
}

/** 财务域操作日志业务类型 */
const FINANCE_BIZ_TYPE = FINANCE_INFO.BIZ_TYPE;

/** 财务域操作日志类型 */
const FINANCE_OPERATE_TYPE = {
	/** 销售出库确认自动生成应收 */
	RECEIVABLE_GENERATE: "生成应收账款",
	/** 采购订单完成自动生成应付 */
	PAYABLE_GENERATE: "生成应付账款",
	/** 手工补录应收 */
	RECEIVABLE_CREATE: "新增应收（手工）",
	/** 手工补录应付 */
	PAYABLE_CREATE: "新增应付（手工）",
	/** 登记收款单 */
	RECEIPT_CREATE: "登记收款",
	/** 收款核销回写应收 */
	RECEIVABLE_SETTLE: "应收核销",
	/** 登记付款单 */
	PAYMENT_CREATE: "登记付款",
	/** 付款核销回写应付 */
	PAYABLE_SETTLE: "应付核销",
	/** 采购退货确认后红字冲销应付 */
	PAYABLE_OFFSET: "应付红字冲销",
	/** 销售退货确认后红字冲销应收 */
	RECEIVABLE_OFFSET: "应收红字冲销",
	/** 作废收款单并回滚应收核销 */
	RECEIPT_VOID: "作废收款",
	/** 作废付款单并回滚应付核销 */
	PAYMENT_VOID: "作废付款",
	/** 作废收款单后生成红冲单 */
	RECEIPT_REVERSAL: "收款红冲",
	/** 作废付款单后生成红冲单 */
	PAYMENT_REVERSAL: "付款红冲",
} as const;

/** 手工补录应收的入参 */
interface ReceivableInput {
	/** 客户名称 */
	customerName: string;
	/** 应收金额（元） */
	amount: number;
	/** 账期天数 */
	termDays: number;
	/** 发生日期 */
	billDate: Date;
	/** 发票类型 */
	invoiceType: InvoiceType;
	/** 备注 */
	remark: string;
}

/** 手工补录应付的入参 */
interface PayableInput {
	/** 供应商主键 */
	supplierId: number;
	/** 应付金额（元） */
	amount: number;
	/** 账期天数 */
	termDays: number;
	/** 发生日期 */
	billDate: Date;
	/** 备注 */
	remark: string;
}

/** 一条核销明细入参 */
interface SettleInput {
	/** 往来账主键（应收或应付） */
	id: number;
	/** 本次核销金额（元） */
	amount: number;
}

/** 财务入参校验异常：用于区分「用户填错」与「数据库异常」，前者返回 400、后者返回 500 */
class FinanceValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "FinanceValidationError";
	}
}

/**
 * 校验并规整金额入参
 *
 * 必须先判断有限数再比较大小：`Infinity`/`NaN` 能绕过 `value > 0` 判断并直接落库，
 * 一旦落库会让台账、汇总与核销余额全部失真。
 *
 * @param value 原始金额（元）
 * @param label 字段名称，用于拼装提示语
 *
 * @returns 保留两位小数的金额
 *
 * @throws FinanceValidationError 金额非有限数或不大于 0 时抛出
 */
function assertAmount(value: number, label: string): number {
	if (!Number.isFinite(value)) throw new FinanceValidationError(`${label}必须为有效数字！`);

	const amount = roundAmount(value);

	if (!(amount > 0)) throw new FinanceValidationError(`${label}必须大于 0！`);

	return amount;
}

/**
 * 校验并规整账期天数
 *
 * 上限取 365 天：`Math.trunc(NaN)` 仍是 `NaN`，会生成 Invalid Date 的到期日并污染逾期判断。
 *
 * @param value 原始账期天数
 *
 * @returns 取整后的账期天数
 *
 * @throws FinanceValidationError 非有限数、小于 0 或超过 365 时抛出
 */
function assertTermDays(value: number): number {
	if (!Number.isFinite(value)) throw new FinanceValidationError("账期天数必须为有效数字！");

	const termDays = Math.trunc(value);

	if (termDays < 0) throw new FinanceValidationError("账期天数不能小于 0！");
	if (termDays > 365) throw new FinanceValidationError("账期天数不能超过 365 天！");

	return termDays;
}

/**
 * 校验日期入参
 *
 * 表单清空或非法输入会得到 Invalid Date，若不拦截会写入 IndexedDB 并导致到期日、逾期与对账筛选异常。
 *
 * @param value 原始日期
 * @param label 字段名称，用于拼装提示语
 *
 * @returns 合法日期对象
 *
 * @throws FinanceValidationError 日期无效时抛出
 */
function assertDate(value: Date, label: string): Date {
	const date = dayjs(value);

	if (!date.isValid()) throw new FinanceValidationError(`${label}不是有效日期！`);

	return date.toDate();
}

/**
 * 追写财务操作日志
 *
 * 日志属于旁路记录：写入失败不应让已成功的业务操作返回失败，
 * 否则用户会重试并产生重复单据/重复核销，因此这里只吞掉异常并留痕到控制台。
 *
 * @param bizId 业务主键
 * @param operateType 操作类型
 * @param operateContent 变更前后内容
 *
 * @returns 无内容
 */
async function writeFinanceLog(
	bizId: number,
	operateType: string,
	operateContent?: Log["operateContent"],
): Promise<void> {
	try {
		await writeLog(bizId, FINANCE_BIZ_TYPE, operateType, operateContent);
	} catch (e) {
		console.error(e);
	}
}

/**
 * 生成财务单据号
 *
 * 财务单据按「前缀 + 秒级时间戳 + 序号」编号，序号以现有单据数为起点并逐个查重，
 * 避免种子数据与人工录入落在同一秒时产生重号（code 上有唯一索引）。
 *
 * @param prefix 单据前缀：YS 应收 / YF 应付 / SK 收款 / FK 付款
 * @param codes 该表已有单号
 *
 * @returns 未被占用的单据号
 */
function buildFinanceCode(prefix: string, codes: string[]): string {
	const base = `${prefix}${dayjs().unix()}`;
	let sequence = codes.length + 1;
	let code = `${base}${sequence}`;

	while (codes.includes(code)) {
		code = `${base}${++sequence}`;
	}

	return code;
}

/**
 * 依据销售出库单生成应收账款（需在事务内调用）
 *
 * 领用/报损属于内部消耗不形成客户债权，因此仅「销售出库」生成；
 * 金额取出库单总额（建单时已按 ∑数量×单价 汇总）；
 * 客户优先取来源销售订单的客户快照，账期按客户档案的结算方式推导。
 *
 * @param outbound 已确认出库的出库单
 * @param now 确认出库时间
 *
 * @returns 新增的应收单，未生成（非销售出库/金额为 0/已生成过）时返回 undefined
 */
async function buildReceivableByOutbound(outbound: Outbound, now: Date): Promise<Receivable | undefined> {
	if (outbound.type !== OUTBOUND_INFO.TYPE[0]) return undefined;

	const amount = roundAmount(outbound.totalAmount ?? 0);

	if (amount <= 0) return undefined;
	// 幂等：重复确认（或事务重试）不得产生第二张应收
	if ((await db.receivables.where("outboundId").equals(outbound.id).count()) > 0) return undefined;

	const auth = getAuth();
	const codes = (await db.receivables.orderBy("code").keys()).map(String);
	const billDate = outbound.outboundAt ?? now;

	// 客户优先取来源销售订单的客户快照：出库对象是可编辑自由文本，
	// 直接取出库对象会导致应收客户与订单客户不一致
	const order = outbound.salesOrderId === undefined ? undefined : await db.salesOrders.get(outbound.salesOrderId);
	const customerName = order?.customerName ?? outbound.target;

	// 账期按客户档案的结算方式推导（现结 0 / 日结 1 / 周结 7 / 月结 30），
	// 客户缺失或结算方式未匹配时回退月结 30 天
	const customer = await db.customers.where("name").equals(customerName).first();
	const termDays = SETTLE_TERM[customer?.settleType ?? ""] ?? SETTLE_TERM["月结"] ?? 30;

	const payload = {
		code: buildFinanceCode("YS", codes),
		customerName,
		// 客户主档外键：优先订单、其次出库单，最后按名称回退匹配，避免只留文本导致主档断链
		customerId: order?.customerId ?? outbound.customerId ?? customer?.id,
		source: FINANCE_INFO.RECEIVABLE.SOURCE[0],
		outboundId: outbound.id,
		outboundCode: outbound.code,
		amount,
		receivedAmount: 0,
		state: FINANCE_INFO.RECEIVABLE.STATE[0],
		billDate,
		termDays,
		dueDate: dayjs(billDate).add(termDays, "day").toDate(),
		invoiceType: DICT_DATA.INVOICE[0],
		remark: `销售出库 ${outbound.code} 自动生成`,
		operatorId: auth.employeeId,
		operatorName: auth.name,
		status: true,
		createdAt: now,
	} satisfies Omit<Receivable, "id">;
	const id = await db.receivables.add(payload);

	return { ...payload, id };
}

/**
 * 依据采购订单生成应付账款（需在事务内调用）
 *
 * 按「净实收数量 × 采购单价」入账：短收部分不计入应付，与短收差异退货单口径一致；
 * 已确认的到货退回同样从实收中扣除，保证「先退货、后完成订单」时不会多挂账
 * （「先完成、后退货」由 offsetPayableByReturn 红字冲销）。账期由供应商结算方式映射，
 * 发票与银行账户取供应商档案快照。
 *
 * @param order 履约完成的采购订单
 * @param items 该订单明细
 * @param now 完成时间
 *
 * @returns 新增的应付单，未生成（金额为 0/已生成过）时返回 undefined
 */
async function buildPayableByOrder(
	order: PurchaseOrder,
	items: PurchaseOrderItem[],
	now: Date,
): Promise<Payable | undefined> {
	// 只扣除「到货退回且已确认」的退货量：短收差异货物从未入库，本就不在实收口径内
	const returned = (
		await db.returnOrders.where("orderId").equals(order.id).toArray()
	).filter((row) => row.source === RETURN_INFO.SOURCE[1] && row.state === RETURN_INFO.STATE[1]);
	const returnedMap = new Map<number, number>();

	returned.forEach((row) => returnedMap.set(row.skuId, (returnedMap.get(row.skuId) ?? 0) + row.quantity));

	const amount = roundAmount(
		items.reduce((sum, item) => {
			// 退货量可能大于实收（历史数据异常），下限兜底 0，避免出现负挂账
			const net = Math.max(0, item.receivedQuantity - (returnedMap.get(item.skuId) ?? 0));

			return sum + roundAmount(net * item.price);
		}, 0),
	);

	if (amount <= 0) return undefined;
	// 幂等：一张订单只允许生成一张应付
	if ((await db.payables.where("orderId").equals(order.id).count()) > 0) return undefined;

	const supplier = await db.suppliers.get(order.supplierId);
	const termDays = SETTLE_TERM[supplier?.settleType ?? ""] ?? 30;
	const auth = getAuth();
	const codes = (await db.payables.orderBy("code").keys()).map(String);
	const billDate = order.completedAt ?? now;
	const payload = {
		code: buildFinanceCode("YF", codes),
		supplierId: order.supplierId,
		supplierName: order.supplierName,
		source: FINANCE_INFO.PAYABLE.SOURCE[0],
		orderId: order.id,
		orderCode: order.code,
		amount,
		paidAmount: 0,
		state: FINANCE_INFO.PAYABLE.STATE[0],
		billDate,
		termDays,
		dueDate: dayjs(billDate).add(termDays, "day").toDate(),
		invoiceType: supplier?.invoiceType ?? DICT_DATA.INVOICE[0],
		bankName: supplier?.bankName ?? "",
		bankAccount: supplier?.bankAccount ?? "",
		remark: `采购订单 ${order.code} 履约完成自动生成`,
		operatorId: auth.employeeId,
		operatorName: auth.name,
		status: true,
		createdAt: now,
	} satisfies Omit<Payable, "id">;
	const id = await db.payables.add(payload);

	return { ...payload, id };
}

/**
 * 应付红字冲销结果：供退货模块回写退货单并追写财务日志
 */
interface PayableOffsetResult {
	/** 被冲销的应付单主键 */
	id: number;
	/** 应付单号 */
	code: string;
	/** 冲销前应付金额（元） */
	before: number;
	/** 冲销后应付金额（元） */
	after: number;
	/** 冲销前未付余额（元） */
	balanceBefore: number;
	/** 冲销后未付余额（元） */
	balanceAfter: number;
	/** 冲销后应付状态 */
	state: PayableState;
}

/**
 * 采购退货红字冲销应付（需在事务内调用，事务须包含 payables）
 *
 * 采用「直接冲减原应付单金额」口径：应付记录唯一，余额、逾期、核销与供应商门户口径
 * 全部沿用 `amount - paidAmount`，不会产生负数台账。冲销额不得超过未付余额——
 * 已付出去的部分无法通过冲减抹除，必须由财务线下退款或抵扣后续采购，因此要求先调整付款。
 *
 * @param returnOrder 已确认的到货退回退货单（需带 orderId 与 code）
 * @param offsetAmount 本次冲销金额（元）= 退货数量 × 采购单价
 * @param now 冲销时间
 *
 * @returns 冲销结果；无应付单（订单未完成挂账）或冲销额不大于 0 时返回 undefined
 *
 * @throws FinanceValidationError 冲销额超过未付余额时抛出，由调用方事务回滚
 */
async function offsetPayableByReturn(
	returnOrder: ReturnOrder,
	offsetAmount: number,
	now: Date,
): Promise<PayableOffsetResult | undefined> {
	const offset = roundAmount(offsetAmount);

	if (!(offset > 0)) return undefined;

	const payable = await db.payables.where("orderId").equals(returnOrder.orderId).first();

	// 订单尚未完成挂账时没有应付单可冲，订单完成时会按净入库数量挂账
	if (payable === undefined) return undefined;

	const before = roundAmount(payable.amount);
	const balanceBefore = roundAmount(before - payable.paidAmount);

	if (offset > balanceBefore) {
		throw new FinanceValidationError(
			`应付单 ${payable.code} 未付余额仅 ${balanceBefore} 元，不足以冲销 ${offset} 元，请先调整付款或线下退款！`,
		);
	}

	const after = roundAmount(before - offset);
	const balanceAfter = roundAmount(after - payable.paidAmount);
	// 冲销后余额归零即结清；仍有已付款则部分付款；否则回到待付款
	const state =
		balanceAfter === 0
			? FINANCE_INFO.PAYABLE.STATE[2]
			: payable.paidAmount > 0
				? FINANCE_INFO.PAYABLE.STATE[1]
				: FINANCE_INFO.PAYABLE.STATE[0];
	const summary = `退货单 ${returnOrder.code} 红字冲销 ${offset.toFixed(2)} 元`;

	await db.payables.update(payable.id, {
		amount: after,
		state,
		closedAt: balanceAfter === 0 ? now : undefined,
		// 追加而非覆盖备注，保留原挂账来源说明便于对账追溯
		remark: payable.remark === "" ? summary : `${payable.remark}；${summary}`,
		updatedAt: now,
	});

	return { id: payable.id, code: payable.code, before, after, balanceBefore, balanceAfter, state };
}

/**
 * 手工补录应收账款
 *
 * @param input 手工录入的应收信息
 *
 * @returns 操作结果响应
 */
async function createReceivable(input: ReceivableInput): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const customerName = input.customerName.trim();

		if (customerName === "") throw new FinanceValidationError("请填写客户名称！");

		const amount = assertAmount(input.amount, "应收金额");
		const termDays = assertTermDays(input.termDays);
		const billDate = dayjs(assertDate(input.billDate, "应收发生日")).startOf("day").toDate();
		const auth = getAuth();
		// 手工补录无客户主键入参，按名称匹配客户档案后写入外键，保证应收能回查客户主档
		const customer = await db.customers.where("name").equals(customerName).first();

		// 单号与落库放在同一事务：并发补录时由 code 唯一索引兜底，避免事务外预生成的单号被抢占
		const id = await db.transaction("rw", db.receivables, async () => {
			const codes = (await db.receivables.orderBy("code").keys()).map(String);

			return db.receivables.add({
				code: buildFinanceCode("YS", codes),
				customerName,
				customerId: customer?.id,
				source: FINANCE_INFO.RECEIVABLE.SOURCE[1],
				amount,
				receivedAmount: 0,
				state: FINANCE_INFO.RECEIVABLE.STATE[0],
				billDate,
				termDays,
				dueDate: dayjs(billDate).add(termDays, "day").toDate(),
				invoiceType: input.invoiceType,
				remark: input.remark,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				status: true,
				createdAt: now,
			});
		});

		await writeFinanceLog(id, FINANCE_OPERATE_TYPE.RECEIVABLE_CREATE);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch (e) {
		const known = e instanceof FinanceValidationError;

		result.code = known ? HTTP_CODE.BAD_REQUEST : HTTP_CODE.SERVER_ERROR;
		result.message = known ? e.message : RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 手工补录应付账款
 *
 * @param input 手工录入的应付信息
 *
 * @returns 操作结果响应
 */
async function createPayable(input: PayableInput): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const supplier = await db.suppliers.get(input.supplierId);

		if (supplier === undefined) throw new FinanceValidationError("请选择供应商！");

		const amount = assertAmount(input.amount, "应付金额");
		const termDays = assertTermDays(input.termDays);
		const billDate = dayjs(assertDate(input.billDate, "应付发生日")).startOf("day").toDate();
		const auth = getAuth();

		// 单号与落库放在同一事务：并发补录时由 code 唯一索引兜底，避免事务外预生成的单号被抢占
		const id = await db.transaction("rw", db.payables, async () => {
			const codes = (await db.payables.orderBy("code").keys()).map(String);

			return db.payables.add({
				code: buildFinanceCode("YF", codes),
				supplierId: supplier.id,
				supplierName: supplier.name,
				source: FINANCE_INFO.PAYABLE.SOURCE[1],
				amount,
				paidAmount: 0,
				state: FINANCE_INFO.PAYABLE.STATE[0],
				billDate,
				termDays,
				dueDate: dayjs(billDate).add(termDays, "day").toDate(),
				invoiceType: supplier.invoiceType,
				bankName: supplier.bankName,
				bankAccount: supplier.bankAccount,
				remark: input.remark,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				status: true,
				createdAt: now,
			});
		});

		await writeFinanceLog(id, FINANCE_OPERATE_TYPE.PAYABLE_CREATE);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch (e) {
		const known = e instanceof FinanceValidationError;

		result.code = known ? HTTP_CODE.BAD_REQUEST : HTTP_CODE.SERVER_ERROR;
		result.message = known ? e.message : RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 登记收款并核销应收
 *
 * 单头金额一律以「Σ 核销金额」回算落库，保证单头与明细恒等；
 * 同一客户才可放在一张收款单内，避免对账串户；核销金额不得超过未收余额。
 *
 * @param header 收款单头（金额由核销明细回算，入参可以不填）
 * @param items 核销明细
 *
 * @returns 操作结果响应，成功时 message 带收款单号
 */
async function createReceipt(
	header: Omit<
		Receipt,
		"id" | "code" | "amount" | "state" | "operatorId" | "operatorName" | "status" | "createdAt"
	>,
	items: SettleInput[],
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const customerName = header.customerName.trim();

		if (customerName === "") throw new FinanceValidationError("请选择客户！");
		if (items.length === 0) throw new FinanceValidationError("请至少添加一行核销明细！");
		if (new Set(items.map((item) => item.id)).size !== items.length) {
			throw new FinanceValidationError("同一张应收单不可重复核销！");
		}

		const total = roundAmount(items.reduce((sum, item) => sum + assertAmount(item.amount, "核销金额"), 0));
		const receivedAt = assertDate(header.receivedAt, "收款时间");
		const auth = getAuth();
		// 按收款客户名称匹配客户档案写入外键；未匹配（客户已删除/改名）时保留文本名称
		const customer = await db.customers.where("name").equals(customerName).first();
		const settled: { id: number; code: string; amount: number; remainingAfter: number }[] = [];
		let code = "";

		await db.transaction("rw", [db.receipts, db.receiptItems, db.receivables], async () => {
			// 单号在事务内生成：并发登记时由 code 唯一索引兜底，避免事务外预生成的单号被抢占后整单失败
			code = buildFinanceCode("SK", (await db.receipts.orderBy("code").keys()).map(String));

			const receiptId = await db.receipts.add({
				code,
				customerName,
				customerId: customer?.id,
				amount: total,
				method: header.method,
				account: header.account,
				receivedAt,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: header.remark,
				state: FINANCE_INFO.DOC_STATE[0],
				status: true,
				createdAt: now,
			});

			for (const item of items) {
				const receivable = await db.receivables.get(item.id);

				if (receivable === undefined) throw new FinanceValidationError("应收单不存在！");
				// 事务内二次复核客户与余额，避免列表数据过期导致超收或串户
				if (receivable.customerName !== customerName) {
					throw new FinanceValidationError("核销的应收单不属于所选客户！");
				}

				const balance = roundAmount(receivable.amount - receivable.receivedAmount);
				const amount = roundAmount(item.amount);

				if (!(amount > 0)) throw new FinanceValidationError("核销金额必须大于 0！");
				if (amount > balance) {
					throw new FinanceValidationError(`应收单 ${receivable.code} 未收余额仅 ${balance} 元！`);
				}

				const remainingAfter = roundAmount(balance - amount);
				const receivedAmount = roundAmount(receivable.receivedAmount + amount);

				await db.receiptItems.add({
					receiptId,
					receivableId: receivable.id,
					receivableCode: receivable.code,
					amount,
					remainingAfter,
					status: true,
					createdAt: now,
				});

				await db.receivables.update(receivable.id, {
					receivedAmount,
					state: remainingAfter === 0 ? FINANCE_INFO.RECEIVABLE.STATE[2] : FINANCE_INFO.RECEIVABLE.STATE[1],
					closedAt: remainingAfter === 0 ? now : undefined,
					updatedAt: now,
				});

				settled.push({ id: receivable.id, code: receivable.code, amount, remainingAfter });
			}
		});

		await writeFinanceLog(
			(await db.receipts.where("code").equals(code).first())?.id ?? 0,
			FINANCE_OPERATE_TYPE.RECEIPT_CREATE,
		);

		for (const row of settled) {
			await writeFinanceLog(row.id, FINANCE_OPERATE_TYPE.RECEIVABLE_SETTLE, {
				before: { remaining: roundAmount(row.remainingAfter + row.amount) },
				after: { remaining: row.remainingAfter },
			});
		}

		result.code = HTTP_CODE.CREATED;
		result.message = `收款单 ${code} 已登记，核销 ${settled.length} 张应收！`;
	} catch (e) {
		const known = e instanceof FinanceValidationError;

		result.code = known ? HTTP_CODE.BAD_REQUEST : HTTP_CODE.SERVER_ERROR;
		result.message = known ? e.message : RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 登记付款并核销应付（与收款核销对称）
 *
 * @param header 付款单头
 * @param items 核销明细
 *
 * @returns 操作结果响应，成功时 message 带付款单号
 */
async function createPayment(
	header: Omit<
		Payment,
		"id" | "code" | "amount" | "state" | "operatorId" | "operatorName" | "status" | "createdAt"
	>,
	items: SettleInput[],
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		if (!(header.supplierId > 0)) throw new FinanceValidationError("请选择供应商！");
		if (items.length === 0) throw new FinanceValidationError("请至少添加一行核销明细！");
		if (new Set(items.map((item) => item.id)).size !== items.length) {
			throw new FinanceValidationError("同一张应付单不可重复核销！");
		}

		const total = roundAmount(items.reduce((sum, item) => sum + assertAmount(item.amount, "核销金额"), 0));
		const paidAt = assertDate(header.paidAt, "付款时间");
		const auth = getAuth();
		const settled: { id: number; code: string; amount: number; remainingAfter: number }[] = [];
		let code = "";

		await db.transaction("rw", [db.payments, db.paymentItems, db.payables], async () => {
			// 单号在事务内生成：并发登记时由 code 唯一索引兜底，避免事务外预生成的单号被抢占后整单失败
			code = buildFinanceCode("FK", (await db.payments.orderBy("code").keys()).map(String));

			const paymentId = await db.payments.add({
				code,
				supplierId: header.supplierId,
				supplierName: header.supplierName,
				amount: total,
				method: header.method,
				account: header.account,
				paidAt,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: header.remark,
				state: FINANCE_INFO.DOC_STATE[0],
				status: true,
				createdAt: now,
			});

			for (const item of items) {
				const payable = await db.payables.get(item.id);

				if (payable === undefined) throw new FinanceValidationError("应付单不存在！");
				if (payable.supplierId !== header.supplierId) {
					throw new FinanceValidationError("核销的应付单不属于所选供应商！");
				}

				const balance = roundAmount(payable.amount - payable.paidAmount);
				const amount = roundAmount(item.amount);

				if (!(amount > 0)) throw new FinanceValidationError("核销金额必须大于 0！");
				if (amount > balance) {
					throw new FinanceValidationError(`应付单 ${payable.code} 未付余额仅 ${balance} 元！`);
				}

				const remainingAfter = roundAmount(balance - amount);
				const paidAmount = roundAmount(payable.paidAmount + amount);

				await db.paymentItems.add({
					paymentId,
					payableId: payable.id,
					payableCode: payable.code,
					amount,
					remainingAfter,
					status: true,
					createdAt: now,
				});

				await db.payables.update(payable.id, {
					paidAmount,
					state: remainingAfter === 0 ? FINANCE_INFO.PAYABLE.STATE[2] : FINANCE_INFO.PAYABLE.STATE[1],
					closedAt: remainingAfter === 0 ? now : undefined,
					updatedAt: now,
				});

				settled.push({ id: payable.id, code: payable.code, amount, remainingAfter });
			}
		});

		await writeFinanceLog(
			(await db.payments.where("code").equals(code).first())?.id ?? 0,
			FINANCE_OPERATE_TYPE.PAYMENT_CREATE,
		);

		for (const row of settled) {
			await writeFinanceLog(row.id, FINANCE_OPERATE_TYPE.PAYABLE_SETTLE, {
				before: { remaining: roundAmount(row.remainingAfter + row.amount) },
				after: { remaining: row.remainingAfter },
			});
		}

		result.code = HTTP_CODE.CREATED;
		result.message = `付款单 ${code} 已登记，核销 ${settled.length} 张应付！`;
	} catch (e) {
		const known = e instanceof FinanceValidationError;

		result.code = known ? HTTP_CODE.BAD_REQUEST : HTTP_CODE.SERVER_ERROR;
		result.message = known ? e.message : RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 作废收款单：标记原单为已作废，生成红冲单并回滚应收已收金额与状态
 *
 * 采用「标记 + 红冲」而非物理删除：原单、原核销明细与红冲单同时保留，
 * 对账明细与应收详情可通过一正一负两行完整还原「收款 → 作废」的轨迹。
 *
 * @param id 收款单主键
 * @param reason 作废原因（必填，不超过 200 字）
 *
 * @returns 作废结果响应，成功时 message 带红冲单号
 */
async function voidReceipt(id: number, reason: string): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const voidReason = reason.trim();

		if (voidReason === "") throw new FinanceValidationError("请填写作废原因！");
		if (voidReason.length > 200) throw new FinanceValidationError("作废原因不能超过 200 字！");

		const existing = await db.receipts.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 红冲单本身即冲销凭证，再作废会让金额二次翻转，因此只允许作废原始单据
		if (existing.reversalOfId !== undefined) throw new FinanceValidationError("红冲单不可作废！");
		if (existing.state === FINANCE_INFO.DOC_STATE[1]) {
			throw new FinanceValidationError(`收款单 ${existing.code} 已作废，请勿重复操作！`);
		}

		const auth = getAuth();
		let reversalId = 0;
		let reversalCode = "";

		await db.transaction("rw", [db.receipts, db.receiptItems, db.receivables], async () => {
			// 事务内重读原单状态：两个页签同时作废时只有第一个事务能通过校验，避免生成两张红冲单
			const current = await db.receipts.get(id);

			if (current === undefined) throw new FinanceValidationError("收款单不存在！");
			if (current.state === FINANCE_INFO.DOC_STATE[1]) {
				throw new FinanceValidationError(`收款单 ${current.code} 已作废，请勿重复操作！`);
			}

			const items = await db.receiptItems.where("receiptId").equals(id).toArray();

			reversalCode = buildFinanceCode("SK", (await db.receipts.orderBy("code").keys()).map(String));
			reversalId = await db.receipts.add({
				code: reversalCode,
				customerName: current.customerName,
				customerId: current.customerId,
				amount: roundAmount(-current.amount),
				method: current.method,
				account: current.account,
				receivedAt: now,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: `红冲收款单 ${current.code}：${voidReason}`,
				state: FINANCE_INFO.DOC_STATE[0],
				reversalOfId: current.id,
				reversalOfCode: current.code,
				status: true,
				createdAt: now,
			});

			for (const item of items) {
				const receivable = await db.receivables.get(item.receivableId);

				// 回滚已收金额并重算状态；若应收在收款后被退货冲减，
				// 回滚后已收可能大于应收，此时保持「已结清」而不产生负余额
				const receivedAmount =
					receivable === undefined ? 0 : roundAmount(Math.max(0, receivable.receivedAmount - item.amount));

				// 负向核销行：对账明细按金额自然抵消，应收详情的核销记录一正一负成对留痕
				await db.receiptItems.add({
					receiptId: reversalId,
					receivableId: item.receivableId,
					receivableCode: item.receivableCode,
					amount: roundAmount(-item.amount),
					remainingAfter: receivedAmount,
					status: true,
					createdAt: now,
				});

				if (receivable === undefined) continue;

				const balance = roundAmount(receivable.amount - receivedAmount);
				const state =
					balance <= 0
						? FINANCE_INFO.RECEIVABLE.STATE[2]
						: receivedAmount > 0
							? FINANCE_INFO.RECEIVABLE.STATE[1]
							: FINANCE_INFO.RECEIVABLE.STATE[0];

				await db.receivables.update(receivable.id, {
					receivedAmount,
					state,
					closedAt: balance <= 0 ? (receivable.closedAt ?? now) : undefined,
					updatedAt: now,
				});
			}

			await db.receipts.update(id, {
				state: FINANCE_INFO.DOC_STATE[1],
				voidReason,
				voidedAt: now,
				voidedByName: auth.name,
				updatedAt: now,
			});
		});

		await writeFinanceLog(id, FINANCE_OPERATE_TYPE.RECEIPT_VOID, {
			before: { state: FINANCE_INFO.DOC_STATE[0] },
			after: { state: FINANCE_INFO.DOC_STATE[1], reason: voidReason, reversalCode },
		});
		await writeFinanceLog(reversalId, FINANCE_OPERATE_TYPE.RECEIPT_REVERSAL, {
			before: { amount: existing.amount },
			after: { amount: roundAmount(-existing.amount) },
		});

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `收款单 ${existing.code} 已作废，红冲单 ${reversalCode} 已生成，应收已恢复！`;
	} catch (e) {
		const known = e instanceof FinanceValidationError;

		result.code = known ? HTTP_CODE.BAD_REQUEST : HTTP_CODE.SERVER_ERROR;
		result.message = known ? e.message : RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 作废付款单：标记原单为已作废，生成红冲单并回滚应付已付金额与状态（与收款对称）
 *
 * @param id 付款单主键
 * @param reason 作废原因（必填，不超过 200 字）
 *
 * @returns 作废结果响应，成功时 message 带红冲单号
 */
async function voidPayment(id: number, reason: string): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const voidReason = reason.trim();

		if (voidReason === "") throw new FinanceValidationError("请填写作废原因！");
		if (voidReason.length > 200) throw new FinanceValidationError("作废原因不能超过 200 字！");

		const existing = await db.payments.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.reversalOfId !== undefined) throw new FinanceValidationError("红冲单不可作废！");
		if (existing.state === FINANCE_INFO.DOC_STATE[1]) {
			throw new FinanceValidationError(`付款单 ${existing.code} 已作废，请勿重复操作！`);
		}

		const auth = getAuth();
		let reversalId = 0;
		let reversalCode = "";

		await db.transaction("rw", [db.payments, db.paymentItems, db.payables], async () => {
			const current = await db.payments.get(id);

			if (current === undefined) throw new FinanceValidationError("付款单不存在！");
			if (current.state === FINANCE_INFO.DOC_STATE[1]) {
				throw new FinanceValidationError(`付款单 ${current.code} 已作废，请勿重复操作！`);
			}

			const items = await db.paymentItems.where("paymentId").equals(id).toArray();

			reversalCode = buildFinanceCode("FK", (await db.payments.orderBy("code").keys()).map(String));
			reversalId = await db.payments.add({
				code: reversalCode,
				supplierId: current.supplierId,
				supplierName: current.supplierName,
				amount: roundAmount(-current.amount),
				method: current.method,
				account: current.account,
				paidAt: now,
				operatorId: auth.employeeId,
				operatorName: auth.name,
				remark: `红冲付款单 ${current.code}：${voidReason}`,
				state: FINANCE_INFO.DOC_STATE[0],
				reversalOfId: current.id,
				reversalOfCode: current.code,
				status: true,
				createdAt: now,
			});

			for (const item of items) {
				const payable = await db.payables.get(item.payableId);

				const paidAmount = payable === undefined ? 0 : roundAmount(Math.max(0, payable.paidAmount - item.amount));

				// 负向核销行与正向行成对留痕，红冲后余额即回滚后的应付余额
				await db.paymentItems.add({
					paymentId: reversalId,
					payableId: item.payableId,
					payableCode: item.payableCode,
					amount: roundAmount(-item.amount),
					remainingAfter: paidAmount,
					status: true,
					createdAt: now,
				});

				if (payable === undefined) continue;

				const balance = roundAmount(payable.amount - paidAmount);
				const state =
					balance <= 0
						? FINANCE_INFO.PAYABLE.STATE[2]
						: paidAmount > 0
							? FINANCE_INFO.PAYABLE.STATE[1]
							: FINANCE_INFO.PAYABLE.STATE[0];

				await db.payables.update(payable.id, {
					paidAmount,
					state,
					closedAt: balance <= 0 ? (payable.closedAt ?? now) : undefined,
					updatedAt: now,
				});
			}

			await db.payments.update(id, {
				state: FINANCE_INFO.DOC_STATE[1],
				voidReason,
				voidedAt: now,
				voidedByName: auth.name,
				updatedAt: now,
			});
		});

		await writeFinanceLog(id, FINANCE_OPERATE_TYPE.PAYMENT_VOID, {
			before: { state: FINANCE_INFO.DOC_STATE[0] },
			after: { state: FINANCE_INFO.DOC_STATE[1], reason: voidReason, reversalCode },
		});
		await writeFinanceLog(reversalId, FINANCE_OPERATE_TYPE.PAYMENT_REVERSAL, {
			before: { amount: existing.amount },
			after: { amount: roundAmount(-existing.amount) },
		});

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `付款单 ${existing.code} 已作废，红冲单 ${reversalCode} 已生成，应付已恢复！`;
	} catch (e) {
		const known = e instanceof FinanceValidationError;

		result.code = known ? HTTP_CODE.BAD_REQUEST : HTTP_CODE.SERVER_ERROR;
		result.message = known ? e.message : RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 初始化财务种子数据：3 张应收、3 张应付、4 张收款单、4 张付款单
 *
 * 种子必须与出库/订单种子联动：应收 1 关联已出库销售单，应付 1 关联已完成采购订单，
 * 保证「出库→应收→收款核销」「订单→应付→付款核销」两条链路打开即可演示；
 * 应收 3 与应付 3 初始即为「已结清」，用于演示结清状态与收付款单作废回滚；
 * 收付款各追加一组「已作废原单 + 红冲单」，净额为 0、不改往来账余额，用于演示作废留痕。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 无内容
 */
async function initFinance(createdAt: Date, status: boolean): Promise<void> {
	const now = createdAt;
	const unix = dayjs(now).unix();
	const operatorId = 1;
	const operatorName = "超管";

	// 客户名称 → 主键映射：种子应收/收款同步写入 customerId，
	// 避免演示数据本身就只靠名称文本关联、客户改名后账期与核销全部失配
	const customerIdByName = new Map((await db.customers.toArray()).map((row) => [row.name, row.id]));

	const outbound = (await db.outbounds.toArray()).find(
		(row) => row.type === OUTBOUND_INFO.TYPE[0] && row.state === OUTBOUND_INFO.STATE[1],
	);
	const receivableIds: number[] = [];

	// 应收 1：销售出库自动生成，已收 10000 元，状态「部分收款」
	if (outbound !== undefined) {
		const billDate = outbound.outboundAt ?? now;
		const amount = roundAmount(outbound.totalAmount ?? 0);

		if (amount > 0) {
			const receivedAmount = Math.min(10000, roundAmount(amount - 1));
			const id = await db.receivables.add({
				code: `YS${unix}1`,
				customerName: outbound.target,
				customerId: outbound.customerId ?? customerIdByName.get(outbound.target),
				source: FINANCE_INFO.RECEIVABLE.SOURCE[0],
				outboundId: outbound.id,
				outboundCode: outbound.code,
				amount,
				receivedAmount,
				state: FINANCE_INFO.RECEIVABLE.STATE[1],
				billDate,
				termDays: 30,
				dueDate: dayjs(billDate).add(30, "day").toDate(),
				invoiceType: DICT_DATA.INVOICE[0],
				remark: `销售出库 ${outbound.code} 自动生成，客户已预付部分货款`,
				operatorId,
				operatorName,
				status,
				createdAt: billDate,
			});

			receivableIds.push(id);
		}
	}

	// 应收 2：手工录入且已超期，用于演示逾期标签与逾期金额统计
	const overdueBillDate = dayjs(now).subtract(45, "day").startOf("day").toDate();
	const overdueReceivableCode = `YS${unix}2`;

	const overdueReceivableId = await db.receivables.add({
		code: overdueReceivableCode,
		customerName: "天猫超市",
		customerId: customerIdByName.get("天猫超市"),
		source: FINANCE_INFO.RECEIVABLE.SOURCE[1],
		amount: 12800,
		receivedAmount: 0,
		state: FINANCE_INFO.RECEIVABLE.STATE[0],
		billDate: overdueBillDate,
		termDays: 30,
		dueDate: dayjs(overdueBillDate).add(30, "day").toDate(),
		invoiceType: DICT_DATA.INVOICE[1],
		remark: "线下商超渠道赊销，账期已过仍未回款",
		operatorId,
		operatorName,
		status,
		createdAt: overdueBillDate,
	});

	// 应收 3：手工录入且已结清，覆盖「已结清」终态并用于验证收款单作废回滚
	const settledBillDate = dayjs(now).subtract(20, "day").startOf("day").toDate();
	const settledAt = dayjs(now).subtract(5, "day").toDate();
	const settledReceivableCode = `YS${unix}3`;
	const settledReceivableId = await db.receivables.add({
		code: settledReceivableCode,
		customerName: "苏宁易购",
		customerId: customerIdByName.get("苏宁易购"),
		source: FINANCE_INFO.RECEIVABLE.SOURCE[1],
		amount: 6800,
		receivedAmount: 6800,
		state: FINANCE_INFO.RECEIVABLE.STATE[2],
		billDate: settledBillDate,
		termDays: 15,
		dueDate: dayjs(settledBillDate).add(15, "day").toDate(),
		invoiceType: DICT_DATA.INVOICE[0],
		remark: "线下渠道货款，已全额收回",
		closedAt: settledAt,
		operatorId,
		operatorName,
		status,
		createdAt: settledBillDate,
	});

	// 付款/收款种子依赖往来账，需先收集应付主键
	const completion = await db.purchaseOrders.where("state").equals(ORDER_INFO.STATE[4]).first();
	let payable:
		| { id: number; code: string; supplierId: number; supplierName: string; bankName: string; bankAccount: string; amount: number; paidAmount: number }
		| undefined;

	if (completion !== undefined) {
		const items = await db.purchaseOrderItems.where("orderId").equals(completion.id).toArray();
		const supplier = await db.suppliers.get(completion.supplierId);
		const amount = roundAmount(
			items.reduce((sum, item) => sum + roundAmount(item.receivedQuantity * item.price), 0),
		);

		if (amount > 0) {
			const billDate = completion.completedAt ?? now;
			const termDays = SETTLE_TERM[supplier?.settleType ?? ""] ?? 30;
			const paidAmount = roundAmount(amount * 0.3);
			const code = `YF${unix}1`;

			const id = await db.payables.add({
				code,
				supplierId: completion.supplierId,
				supplierName: completion.supplierName,
				source: FINANCE_INFO.PAYABLE.SOURCE[0],
				orderId: completion.id,
				orderCode: completion.code,
				amount,
				paidAmount,
				state: FINANCE_INFO.PAYABLE.STATE[1],
				billDate,
				termDays,
				dueDate: dayjs(billDate).add(termDays, "day").toDate(),
				invoiceType: supplier?.invoiceType ?? DICT_DATA.INVOICE[0],
				bankName: supplier?.bankName ?? "",
				bankAccount: supplier?.bankAccount ?? "",
				remark: `采购订单 ${completion.code} 履约完成自动生成，已预付 30%`,
				operatorId,
				operatorName,
				status,
				createdAt: billDate,
			});

			payable = {
				id,
				code,
				supplierId: completion.supplierId,
				supplierName: completion.supplierName,
				bankName: supplier?.bankName ?? "",
				bankAccount: supplier?.bankAccount ?? "",
				amount,
				paidAmount,
			};
		}
	}

	// 应付 2：手工录入且已超期，供应商取第二家合作供应商
	// suppliers 未建 state 索引，只能取全量后过滤
	const partners = (await db.suppliers.toArray()).filter((row) => row.state === SUPPLIER_INFO.STATE[1]);
	const partner = partners[1] ?? partners[0];
	const payableBillDate = dayjs(now).subtract(60, "day").startOf("day").toDate();
	const overduePayableCode = `YF${unix}2`;
	let overduePayableId = 0;

	// 无合作供应商时直接跳过：宁可少一条演示数据，也不能写入 supplierId 为 0 的悬空应付
	if (partner !== undefined) {
		overduePayableId = await db.payables.add({
			code: overduePayableCode,
			supplierId: partner.id,
			supplierName: partner.name,
			source: FINANCE_INFO.PAYABLE.SOURCE[1],
			amount: 8600,
			paidAmount: 0,
			state: FINANCE_INFO.PAYABLE.STATE[0],
			billDate: payableBillDate,
			termDays: 30,
			dueDate: dayjs(payableBillDate).add(30, "day").toDate(),
			invoiceType: partner.invoiceType,
			bankName: partner.bankName,
			bankAccount: partner.bankAccount,
			remark: "包装耗材零星采购，未走订单流程",
			operatorId,
			operatorName,
			status,
			createdAt: payableBillDate,
		});
	}

	// 应付 3：已结清，覆盖「已结清」终态、并用于验证付款单作废回滚
	// 供应商取第三家合作供应商，避免与应付 1/2 重复
	const settlementSupplier = partners[2] ?? partners[0];

	if (settlementSupplier !== undefined) {
		const settledPayableCode = `YF${unix}3`;
		const paidBillDate = dayjs(now).subtract(25, "day").startOf("day").toDate();
		const settledPaidAt = dayjs(now).subtract(3, "day").toDate();

		const settledPayableId = await db.payables.add({
			code: settledPayableCode,
			supplierId: settlementSupplier.id,
			supplierName: settlementSupplier.name,
			source: FINANCE_INFO.PAYABLE.SOURCE[1],
			amount: 12000,
			paidAmount: 12000,
			state: FINANCE_INFO.PAYABLE.STATE[2],
			billDate: paidBillDate,
			termDays: 30,
			dueDate: dayjs(paidBillDate).add(30, "day").toDate(),
			invoiceType: settlementSupplier.invoiceType,
			bankName: settlementSupplier.bankName,
			bankAccount: settlementSupplier.bankAccount,
			remark: "包装耗材年框采购，已全额付清",
			closedAt: settledPaidAt,
			operatorId,
			operatorName,
			status,
			createdAt: paidBillDate,
		});

		const settledPaymentId = await db.payments.add({
			code: `FK${unix}2`,
			supplierId: settlementSupplier.id,
			supplierName: settlementSupplier.name,
			amount: 12000,
			method: FINANCE_INFO.METHOD[0],
			account: [settlementSupplier.bankName, settlementSupplier.bankAccount].filter((value) => value !== "").join(" · "),
			paidAt: settledPaidAt,
			operatorId,
			operatorName,
			remark: "年框采购尾款结清",
			state: FINANCE_INFO.DOC_STATE[0],
			status,
			createdAt: settledPaidAt,
		});

		await db.paymentItems.add({
			paymentId: settledPaymentId,
			payableId: settledPayableId,
			payableCode: settledPayableCode,
			amount: 12000,
			remainingAfter: 0,
			status,
			createdAt: settledPaidAt,
		});
	}

	// 收款单：核销应收 1 的部分款项，对账明细页初始即有应收核销记录
	const receivableId = receivableIds[0];

	if (receivableId !== undefined) {
		const receipt = await db.receivables.get(receivableId);

		if (receipt !== undefined) {
			const receivedAt = dayjs(now).subtract(10, "day").toDate();
			const receiptCode = `SK${unix}1`;
			const receiptId = await db.receipts.add({
				code: receiptCode,
				customerName: receipt.customerName,
				customerId: receipt.customerId ?? customerIdByName.get(receipt.customerName),
				amount: 10000,
				method: FINANCE_INFO.METHOD[0],
				account: "中国建设银行 · 6217001234567890",
				receivedAt,
				operatorId,
				operatorName,
				remark: "客户首笔回款",
				state: FINANCE_INFO.DOC_STATE[0],
				status,
				createdAt: receivedAt,
			});

			await db.receiptItems.add({
				receiptId,
				receivableId: receipt.id,
				receivableCode: receipt.code,
				amount: 10000,
				remainingAfter: roundAmount(receipt.amount - receipt.receivedAmount),
				status,
				createdAt: receivedAt,
			});
		}
	}

	// 收款单 2：全额核销应收 3，初始即为「已结清」，可作废验证应收金额与状态回滚
	const settledReceiptId = await db.receipts.add({
		code: `SK${unix}2`,
		customerName: "苏宁易购",
		customerId: customerIdByName.get("苏宁易购"),
		amount: 6800,
		method: FINANCE_INFO.METHOD[0],
		account: "中国工商银行 · 6222021234567890123",
		receivedAt: settledAt,
		operatorId,
		operatorName,
		remark: "苏宁易购渠道货款结清",
		state: FINANCE_INFO.DOC_STATE[0],
		status,
		createdAt: settledAt,
	});

	await db.receiptItems.add({
		receiptId: settledReceiptId,
		receivableId: settledReceivableId,
		receivableCode: settledReceivableCode,
		amount: 6800,
		remainingAfter: 0,
		status,
		createdAt: settledAt,
	});

	// 付款单：核销应付 1 的预付部分，对账明细页初始即有应付核销记录
	if (payable !== undefined) {
		const paidAt = dayjs(now).subtract(5, "day").toDate();
		const paymentId = await db.payments.add({
			code: `FK${unix}1`,
			supplierId: payable.supplierId,
			supplierName: payable.supplierName,
			amount: payable.paidAmount,
			method: FINANCE_INFO.METHOD[0],
			account: [payable.bankName, payable.bankAccount].filter((value) => value !== "").join(" · "),
			paidAt,
			operatorId,
			operatorName,
			remark: "验收合格后支付预付款",
			state: FINANCE_INFO.DOC_STATE[0],
			status,
			createdAt: paidAt,
		});

		await db.paymentItems.add({
			paymentId,
			payableId: payable.id,
			payableCode: payable.code,
			amount: payable.paidAmount,
			remainingAfter: roundAmount(payable.amount - payable.paidAmount),
			status,
			createdAt: paidAt,
		});
	}

	// 作废留痕演示：原单保留并标记「已作废」，红冲单金额取负，两张单据净额为 0、不回写往来账余额
	const voidedAt = dayjs(now).subtract(7, "day").toDate();
	const voidedReceiptCode = `SK${unix}3`;
	const voidedReceiptAt = dayjs(now).subtract(9, "day").toDate();
	const voidedReceiptId = await db.receipts.add({
		code: voidedReceiptCode,
		customerName: "天猫超市",
		customerId: customerIdByName.get("天猫超市"),
		amount: 3000,
		method: FINANCE_INFO.METHOD[0],
		account: "中国农业银行 · 6228480012345678",
		receivedAt: voidedReceiptAt,
		operatorId,
		operatorName,
		remark: "线下商超回款（收款账户录错）",
		state: FINANCE_INFO.DOC_STATE[1],
		voidReason: "收款账户录入错误，作废后重新登记",
		voidedAt,
		voidedByName: operatorName,
		status,
		createdAt: voidedReceiptAt,
	});

	// 正向核销行保留在已作废原单下，负向行挂在红冲单下，对账明细一正一负自然抵消
	await db.receiptItems.add({
		receiptId: voidedReceiptId,
		receivableId: overdueReceivableId,
		receivableCode: overdueReceivableCode,
		amount: 3000,
		remainingAfter: 9800,
		status,
		createdAt: voidedReceiptAt,
	});

	const reversalReceiptCode = `SK${unix}4`;
	const reversalReceiptId = await db.receipts.add({
		code: reversalReceiptCode,
		customerName: "天猫超市",
		customerId: customerIdByName.get("天猫超市"),
		amount: -3000,
		method: FINANCE_INFO.METHOD[0],
		account: "中国农业银行 · 6228480012345678",
		receivedAt: voidedAt,
		operatorId,
		operatorName,
		remark: `红冲收款单 ${voidedReceiptCode}：收款账户录入错误，作废后重新登记`,
		state: FINANCE_INFO.DOC_STATE[0],
		reversalOfId: voidedReceiptId,
		reversalOfCode: voidedReceiptCode,
		status,
		createdAt: voidedAt,
	});

	await db.receiptItems.add({
		receiptId: reversalReceiptId,
		receivableId: overdueReceivableId,
		receivableCode: overdueReceivableCode,
		amount: -3000,
		remainingAfter: 12800,
		status,
		createdAt: voidedAt,
	});

	if (partner !== undefined && overduePayableId > 0) {
		const voidedPaymentCode = `FK${unix}3`;
		const voidedPaymentAt = dayjs(now).subtract(20, "day").toDate();
		const paymentAccount = [partner.bankName, partner.bankAccount].filter((value) => value !== "").join(" · ");
		const voidedPaymentId = await db.payments.add({
			code: voidedPaymentCode,
			supplierId: partner.id,
			supplierName: partner.name,
			amount: 2000,
			method: FINANCE_INFO.METHOD[0],
			account: paymentAccount,
			paidAt: voidedPaymentAt,
			operatorId,
			operatorName,
			remark: "零星采购付款（重复付款）",
			state: FINANCE_INFO.DOC_STATE[1],
			voidReason: "重复付款，作废后退回款项",
			voidedAt,
			voidedByName: operatorName,
			status,
			createdAt: voidedPaymentAt,
		});

		await db.paymentItems.add({
			paymentId: voidedPaymentId,
			payableId: overduePayableId,
			payableCode: overduePayableCode,
			amount: 2000,
			remainingAfter: 6600,
			status,
			createdAt: voidedPaymentAt,
		});

		const reversalPaymentCode = `FK${unix}4`;
		const reversalPaymentId = await db.payments.add({
			code: reversalPaymentCode,
			supplierId: partner.id,
			supplierName: partner.name,
			amount: -2000,
			method: FINANCE_INFO.METHOD[0],
			account: paymentAccount,
			paidAt: voidedAt,
			operatorId,
			operatorName,
			remark: `红冲付款单 ${voidedPaymentCode}：重复付款，作废后退回款项`,
			state: FINANCE_INFO.DOC_STATE[0],
			reversalOfId: voidedPaymentId,
			reversalOfCode: voidedPaymentCode,
			status,
			createdAt: voidedAt,
		});

		await db.paymentItems.add({
			paymentId: reversalPaymentId,
			payableId: overduePayableId,
			payableCode: overduePayableCode,
			amount: -2000,
			remainingAfter: 8600,
			status,
			createdAt: voidedAt,
		});
	}
}

export type {
	Payable,
	PayableInput,
	PayableOffsetResult,
	Payment,
	PaymentLine,
	Receipt,
	ReceiptItem,
	Receivable,
	ReceivableInput,
	SettleInput,
};
export {
	FINANCE_BIZ_TYPE,
	FINANCE_OPERATE_TYPE,
	buildFinanceCode,
	buildPayableByOrder,
	buildReceivableByOutbound,
	createPayable,
	createPayment,
	createReceipt,
	createReceivable,
	initFinance,
	offsetPayableByReturn,
	voidPayment,
	voidReceipt,
};
