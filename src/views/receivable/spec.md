# 财务管理 规格文档

> 模块：财务管理 → 应收账款、应付账款、实收管理、实付管理、对账明细
> 目录：`src/views/receivable`、`src/views/payable`、`src/views/receipt`、`src/views/payment`、`src/views/reconciliation`
> 本文档为财务域主规格，其余 4 个目录的 `spec.md` 仅记录该页面的差异点并指向本文档。

## 1. 目标与范围

把「采购付款」与「销售回款」两条资金流接入现有供应链原型，形成
「采购订单 → 已完成 → 应付 → 付款核销」与「销售出库 → 已出库 → 应收 → 收款核销」双闭环，并提供跨模块的对账明细查询。

本期范围：

- 新增顶级菜单「财务管理」，下挂 5 个子模块（应收、应付、实收、实付、对账明细），各自独立 MPA 入口；
- 应收/应付支持「业务单据自动生成」与「财务手工补录」两种来源；
- 实收/实付为独立单据，支持一张收/付款单跨多张往来账批量核销；
- 对账明细为核销结果的聚合查询，不单独落库（保留核销后余额快照）。

本期不做：总账/凭证/科目、开票管理、税务申报、资金计划、预收预付、多币种、客户档案主数据（客户仅以名称字符串记录）。

## 2. 角色与全链路

- **采购员**：完成采购订单（`completedAt`），触发应付生成；
- **仓管/销售**：确认销售出库（录入销售单价），触发应收生成；
- **财务**：查看应收/应付台账、手工补录往来账、登记收款与付款并核销、查对账明细。

```text
采购订单（部分收货/已收货） ──完成──→ 已完成
      └─ 同一事务：按 ∑(实收数量 × 单价) 生成应付账款 YF…（短收自动少付）

销售出库单（type=销售出库） ──确认出库──→ 已出库
      └─ 同一事务：按 ∑(数量 × 销售单价) 生成应收账款 YS…（客户取 target）

应付 ──登记付款单 FK…（多行核销）──→ 已付金额累加 ──→ 已结清
应收 ──登记收款单 SK…（多行核销）──→ 已收金额累加 ──→ 已结清

对账明细：receiptItems / paymentItems 关联单据头与往来账，实时聚合展示
```

## 3. 状态机

### 3.1 应收账款

```text
待收款 ──部分核销──→ 部分收款 ──核销至余额为 0──→ 已结清
待收款 ──核销至余额为 0（一次收清）──────────────→ 已结清
```

### 3.2 应付账款

```text
待付款 ──部分核销──→ 部分付款 ──核销至余额为 0──→ 已结清
```

### 3.3 逾期

「已逾期」不落库为状态值，而是派生标签：

```ts
overdue = state !== "已结清" && dayjs(dueDate).startOf("day").isBefore(dayjs().startOf("day"))
```

派生可避免时间流逝导致的状态漂移（跨天后无需批量刷库）。判断逻辑统一放在 `src/utils/index.ts` 的 `isOverdue(dueDate, state)`，应收、应付、对账三处共用，避免口径分叉。

## 4. 数据模型

沿用 Dexie `db.version(1)`：只新增表与索引，不升版本；表结构或种子变更后必须「重置数据库」重建验证。

### 4.1 `receivables` 应收账款

```ts
type ReceivableState = "待收款" | "部分收款" | "已结清";
type ReceivableSource = "销售出库" | "手工录入";

interface Receivable extends BaseModel {
	code: string; // YS{unix}{序号}
	customerName: string; // 客户名称，自动生成时优先取来源销售订单客户，无订单时取出库对象
	source: ReceivableSource;
	outboundId?: number; // 来源销售出库单主键，手工录入为空
	outboundCode?: string; // 来源出库单号快照
	amount: number; // 应收金额（元，两位小数）
	receivedAmount: number; // 累计实收金额
	state: ReceivableState;
	billDate: Date; // 应收发生日：出库确认时间 / 手工录入时间
	termDays: number; // 账期天数
	dueDate: Date; // 到期日 = billDate + termDays
	invoiceType: InvoiceType; // 发票类型，默认「普票」
	remark: string;
	closedAt?: Date; // 结清时间
	operatorId: number;
	operatorName: string;
}
```

索引：`++id, &code, state, customerName, outboundId`

### 4.2 `payables` 应付账款

```ts
type PayableState = "待付款" | "部分付款" | "已结清";
type PayableSource = "采购入库" | "手工录入";

interface Payable extends BaseModel {
	code: string; // YF{unix}{序号}
	supplierId: number; // 手工录入时选供应商；自动生成取订单供应商
	supplierName: string;
	source: PayableSource;
	orderId?: number; // 来源采购订单主键
	orderCode?: string;
	amount: number; // 应付金额 = ∑(实收数量 × 单价)
	paidAmount: number; // 累计实付金额
	state: PayableState;
	billDate: Date; // 应付发生日 = 订单 completedAt / 手工录入时间
	termDays: number; // 账期天数，自动生成时按供应商 settleType 映射
	dueDate: Date;
	invoiceType: InvoiceType; // 取供应商档案 invoiceType
	bankName: string; // 取供应商开户行
	bankAccount: string; // 取供应商银行账号
	remark: string;
	closedAt?: Date;
	operatorId: number;
	operatorName: string;
}
```

索引：`++id, &code, state, supplierId, orderId`

### 4.3 `receipts` 收款单（实收）

```ts
type PaymentMethod = "银行转账" | "现金" | "承兑汇票" | "其他";

interface Receipt extends BaseModel {
	code: string; // SK{unix}{序号}
	customerName: string;
	amount: number; // 本次收款总额 = 各行核销金额之和；红冲单为负数
	method: PaymentMethod;
	account: string; // 收款账户（开户行 + 账号，选填）
	receivedAt: Date; // 收款时间
	operatorId: number;
	operatorName: string;
	remark: string;
	state: "正常" | "已作废"; // 作废只标记不删除
	voidReason?: string; // 作废原因，仅已作废原单有值
	voidedAt?: Date; // 作废时间
	voidedByName?: string; // 作废操作人快照
	reversalOfId?: number; // 被红冲的原单主键，仅红冲单有值
	reversalOfCode?: string; // 被红冲的原单号快照，仅红冲单有值
}
```

索引：`++id, &code, customerName`

### 4.4 `receiptItems` 收款核销明细

```ts
interface ReceiptItem extends BaseModel {
	receiptId: number;
	receivableId: number;
	receivableCode: string; // 应收单号快照
	amount: number; // 本次核销金额；红冲生成的负向行为负数
	remainingAfter: number; // 核销后应收余额快照，供对账追溯
}
```

索引：`++id, receiptId, receivableId`

### 4.5 `payments` / `paymentItems` 付款单与核销明细

字段与 4.3、4.4 对称：

```ts
interface Payment extends BaseModel {
	code: string; // FK{unix}{序号}
	supplierId: number;
	supplierName: string;
	amount: number; // 红冲单为负数
	method: PaymentMethod;
	account: string;
	paidAt: Date;
	operatorId: number;
	operatorName: string;
	remark: string;
	state: "正常" | "已作废"; // 与 Receipt 对称
	voidReason?: string;
	voidedAt?: Date;
	voidedByName?: string;
	reversalOfId?: number;
	reversalOfCode?: string;
}

// 付款核销明细：避免与浏览器内置的 PaymentItem 接口重名，类型命名为 PaymentLine
interface PaymentLine extends BaseModel {
	paymentId: number;
	payableId: number;
	payableCode: string;
	amount: number; // 红冲生成的负向行为负数
	remainingAfter: number;
}
```

索引：`payments = ++id, &code, supplierId`；`paymentItems = ++id, paymentId, payableId`。

### 4.6 出库单扩展（为应收提供金额来源）

`outbounds` 增加 `totalAmount: number`（应收金额来源，`∑ outboundItems.amount`），`outboundItems` 增加：

```ts
price: number; // 销售单价（元），销售出库必填 > 0，领用/报损为 0
amount: number; // roundAmount(quantity × price)
```

两处均为**非索引字段**，无需修改 `stores` 索引，直接扩展类型与录入 UI 即可，旧库重置后自然生效。

### 4.7 常量

```ts
const FINANCE_INFO = {
	RECEIVABLE: {
		STATE: ["待收款", "部分收款", "已结清"],
		SOURCE: ["销售出库", "手工录入"],
	},
	PAYABLE: {
		STATE: ["待付款", "部分付款", "已结清"],
		SOURCE: ["采购入库", "手工录入"],
	},
	METHOD: ["银行转账", "现金", "承兑汇票", "其他"],
	DOC_STATE: ["正常", "已作废"],
} as const;
```

账期映射（`SETTLE_TERM`）：现结 0、日结 1、周结 7、月结 30；应收自动生成按客户 `settleType` 推导（未匹配到客户时回退 30 天），应付按供应商 `settleType` 推导，手工录入未填时默认 30 天。`supplier.settleDay` 本期不参与计算，记录为假设。

### 4.8 索引注册

`db.version(1).stores({...})` 追加：

```ts
receivables: "++id, &code, state, customerName, outboundId",
payables: "++id, &code, state, supplierId, orderId",
receipts: "++id, &code, customerName",
receiptItems: "++id, receiptId, receivableId",
payments: "++id, &code, supplierId",
paymentItems: "++id, paymentId, payableId",
```

## 5. 闭环生成规则

### 5.1 应收自动生成（`confirmOutbound`）

- 触发：`src/views/outbound/components/helpers/index.ts` 的 `confirmOutbound`，仅当 `type === OUTBOUND_INFO.TYPE[0]`（销售出库）；
- 金额：`outbounds.totalAmount`（建单时由 `∑ roundAmount(quantity × price)` 算出）；
- 客户：`outbound.target`；
- 编码：`YS{unix}{序号}`，序号从 `db.receivables.count() + 1` 起并 `where("code").equals()` 查重，保证同秒不重号；
- 幂等：`db.receivables.where("outboundId").equals(id).count() > 0` 时跳过，重复确认不会产生第二张应收；
- 调用位置：应收生成固定在**明细循环之外**，循环内调用会被幂等校验拦截成 `undefined`，把已生成的应收覆盖掉（表现为「出库成功但提示与日志缺少应收单号」），因此出库单状态回写与挂账都只执行一次；
- 事务：与出库扣库存、库位扣减在同一事务（`db.outbounds, db.outboundItems, db.inventories, db.shelfSlots, db.receivables`）；
- 校验前置：销售出库明细 `price > 0`（建单与确认两处校验），因此不会生成 0 元应收；
- 日志：应收单写「财务管理 / 生成应收账款」。

### 5.2 应付自动生成（`completeOrder`）

- 触发：`src/views/order/components/helpers/index.ts` 的 `completeOrder`（仅「已收货」可完成）；
- 金额：`∑ roundAmount(净实收数量 × item.price)`，其中净实收 = `receivedQuantity − 已确认到货退回数量`（短收未收数量不计入，与短收退货单口径一致；已退货部分同样不挂账，避免「先退货后完成订单」多挂账）；
- 供应商与账期：取 `suppliers` 的 `supplierName / invoiceType / bankName / bankAccount`，`termDays = SETTLE_TERM[settleType]`；
- 发生日：`billDate = completedAt`（本次完成时间）；
- 幂等：`db.payables.where("orderId").equals(id).count() > 0` 跳过；
- 金额为 0（全部未收）时不生成应付；
- 事务：与订单状态更新、日志同事务（追加 `db.payables` 与 `db.returnOrders`，挂账需读取已确认退货数量）；
- 日志：应付单写「财务管理 / 生成应付账款」。

### 5.2.1 应付红字冲销（`offsetPayableByReturn`）

- 触发：`src/views/return` 的 `confirmReturnOrder` 确认「到货退回」时，在同一事务内调用 `offsetPayableByReturn(returnOrder, offsetAmount, now)`；
- 金额：`offsetAmount = roundAmount(退货数量 × 退货单 price 快照)`，`price` 为建单时来源订单明细的采购单价快照；
- 落账方式：直接冲减来源订单应付单的 `amount`（不新增负数红字单），返回冲销前后的 `amount / 余额 / state` 供退货单与日志使用；
- 状态重算：`amount − paidAmount` 为 0 → 已结清并写 `closedAt`；`paidAmount > 0` → 部分付款；否则 → 待付款；
- 额度校验：冲销额 > 未付余额时抛 `FinanceValidationError`，事务回滚、退货单保持「待处理」并在界面提示「未付余额仅 X 元，不足以冲销 Y 元」——已付款部分只能线下退款或抵扣后续采购；
- 备注留痕：在应付单 `remark` 追加「退货单 {code} 红字冲销 {金额} 元」，不覆盖原挂账说明；
- 退货单回写 `payableCode`、`offsetAmount`；日志：应付单写「财务管理 / 应付红字冲销」（前后 `amount` 与余额）；
- 无应付单（订单尚未完成挂账）时跳过冲销，返回 `undefined`，由后续 `buildPayableByOrder` 按净实收挂账衔接。

### 5.3 手工补录

- 应收：客户名称（必填）、应收金额（> 0）、账期天数（默认 30，0–365 天整数）、发生日期（默认今天）、发票类型、备注；
- 应付：供应商（必选合作供应商，自动带出银行账户与发票类型）、金额（> 0）、账期天数（默认取供应商账期，0–365 天整数）、发生日期、备注；
- 校验口径（模型层 `assertAmount / assertTermDays / assertDate`）：金额先判 `Number.isFinite` 再比大小，避免 `Infinity / NaN` 绕过「大于 0」；账期超上限提示「账期天数不能超过 365 天！」；日期用 `dayjs(...).isValid()` 拦截 Invalid Date；单号与落库放在同一事务，由 `&code` 唯一索引兜底；
- 手工录入不关联业务单据，`source = 手工录入`，`outboundId / orderId` 为空。

## 6. 核销规则

### 6.1 登记收款（`createReceipt`）

单头：客户、收款金额、收款方式、收款账户（选填）、收款时间（默认今天）、备注。
核销明细：每行选择一张「未收余额 > 0」的应收单 + 本次核销金额。

校验：

- 至少 1 行核销明细；
- 同一应收单不可重复出现；
- 每行核销金额 > 0（先判有限数）且 ≤ 该应收未收余额（事务内二次复核，防止并发超收）；
- 收款时间必须是合法日期（`dayjs(...).isValid()`），避免 Invalid Date 写入后影响对账筛选与逾期判断；
- `Σ 核销金额 === 收款金额`（前端实时显示「已分配 / 待分配」，保存时强校验）；落库的 `receipts.amount` 一律取 `Σ 核销金额` 回算值，避免单头与明细不一致；
- 客户必须与所核销应收的客户一致（不同客户不允许混在一张收款单，避免对账串户）。

事务（`db.receipts, db.receiptItems, db.receivables`）：

1. 事务内生成单号 `SK{unix}{序号}`（并发登记时由 `&code` 唯一索引兜底），再写入收款单，`amount = Σ 核销金额`；
2. 逐行写 `receiptItems`，`remainingAfter = 未收余额 − 本次核销`；
3. 逐行回写 `receivables.receivedAmount += amount`，`state` 按余额判定：余额为 0 → `已结清` 并写 `closedAt`，否则 `部分收款`；
4. 日志：收款单「财务管理 / 登记收款」，每张应收「财务管理 / 应收核销」。日志属旁路：写入失败只记录控制台，不把已成功的核销返回为失败（否则用户重试会导致重复核销）；
5. 错误码：`FinanceValidationError`（业务校验与事务内复核）→ 400 并展示具体原因；其他异常（数据库错误等）→ 500 统一提示。

### 6.2 登记付款（`createPayment`）

与 6.1 对称：供应商必须一致、核销金额 ≤ 未付余额、`Σ 核销金额 === 付款金额`，付款时间必须是合法日期，单号在事务内生成，回写 `payables.paidAmount` 与 `state`，日志「登记付款 / 应付核销」（日志失败不影响业务结果）。

### 6.3 不可变性与作废

收款单与付款单保存后不可编辑；录错只能走「作废」→ 重新登记，作废不再物理删除；往来账不可删除，余额由收付款与红字冲销调整。

### 6.4 作废与红冲（`voidReceipt` / `voidPayment`）

前置校验（事务外 + 事务内二次复核）：

- 原单必须存在（不存在 → 404）；
- 原单 `state` 必须为「正常」（已作废重复操作 → 400）；
- 红冲单（`reversalOfId` 有值）不可作废，避免金额二次翻转 → 400；
- 作废原因必填且不超过 200 字 → 400。

事务步骤（以收款单为例，付款单完全对称）：

1. 事务内重读原单，防止两个页签并发作废生成两张红冲单；
2. 事务内生成红冲单号 `SK{unix}{序号}`（`&code` 唯一索引兜底）；
3. 生成红冲单：客户 / 方式 / 账户沿用原单，`amount` 取负，`receivedAt` 取作废时间，`reversalOfId / reversalOfCode` 指向原单，`state = 正常`；
4. 逐条原核销明细：重读应收，回滚 `receivedAmount = max(0, 已收 − 本次核销)` 并重算状态（余额为 0 → 已结清并保留 `closedAt`；仍有实收 → 部分收款；否则待收款）；为红冲单写负向核销明细（`amount` 取负，`remainingAfter` = 回滚后余额）；
5. 原单更新为 `state = 已作废`，写入 `voidReason / voidedAt / voidedByName`，不删除任何数据。

事务外日志（旁路，失败不影响业务结果）：

- 原单：「财务管理 / 作废收款」，记录前后状态、作废原因与红冲单号；
- 红冲单：「财务管理 / 收款红冲」，记录冲销前后金额。

作废后口径：原单与红冲单同时保留在收付款列表，金额一正一负；往来账余额回到收款前状态；对账明细新增一条负数记录并与原正向记录抵消。

## 7. 对账明细口径

- 数据源：`receiptItems` + `receipts` + `receivables`、`paymentItems` + `payments` + `payables` 实时聚合，不落新表；
- 每条记录 = 一次核销：方向（应收核销 / 应付核销）、核销时间（收付款单时间）、往来单号、客户/供应商、关联收付款单号、核销金额、核销后余额、经办人、收款/付款方式；
- 红冲产生的负向核销行同样入账：金额为负、标红并追加「红冲」标识，与对应正向行金额抵消；
- 汇总卡：核销笔数（只计正向核销）、核销总金额、应收核销金额、应付核销金额（金额含红冲负数，按净额统计）；
- 筛选：方向（全部/应收/应付）、日期范围（收付款时间）、关键字（往来单号 / 收付款单号 / 客户 / 供应商）；
- 只读，不提供编辑与删除。

## 8. 页面

5 个页面均沿用现有模块结构：`index.html`、`main.ts`、`components/{App,List,Detail,Write,helpers,types}`。

### 8.1 应收账款 `src/views/receivable`

- 汇总卡：应收总额、已收金额、未收金额、逾期金额（含逾期笔数）；
- 列表列：应收单号、客户、来源（销售出库单号 / 手工录入）、应收金额、已收、未收、账期、到期日、状态（逾期附加 `danger` 标签）、发生日期、经办人、备注；
- 筛选：状态、关键字（单号 / 客户 / 来源单号）、「仅看逾期」开关；
- 操作：详情、手工新增（`v-perm="receivable:add"`）；
- 详情：基础信息 + 该应收的核销记录（来自 `receiptItems`）+ 来源单据号（自动生成时显示，手工录入显示「手工录入」）。

### 8.2 应付账款 `src/views/payable`

结构与 8.1 对称，列表额外展示发票类型与收款账户（开户行 + 账号），关键字匹配单号 / 供应商 / 来源订单号。

### 8.3 实收管理 `src/views/receipt`

- 汇总卡：收款净额（含红冲负数）、核销净额（含红冲负数）、收款单笔数（不含已作废）；
- 列表列：收款单号、客户、收款金额、状态（正常 / 已作废 / 红冲）、核销笔数、收款方式、收款时间、经办人、备注；
- 操作：详情、登记收款（`v-perm="receipt:add"`）、作废（`v-perm="receipt:void"`，仅正常且非红冲单）；
- 登记弹窗：
  - 单头：客户下拉（只列「未收余额 > 0」的应收客户，去重）、收款金额、收款方式、收款账户、收款时间、备注；
  - 核销明细表：应收单下拉（只列该客户未收余额 > 0 的单，展示单号 + 到期日 + 未收余额）、本次核销金额；
  - 实时「已分配 / 待分配」提示，差额不为 0 时禁用提交并提示；
- 详情：单头（含状态、作废原因 / 时间 / 人、红冲单的「红冲自」原单号）+ 核销明细（应收单号、核销金额、核销后余额，负向行标红）。

### 8.4 实付管理 `src/views/payment`

结构与 8.3 对称，供应商下拉来源为 `payables`，登记弹窗额外展示应付的收款账户与发票类型辅助财务核对。

### 8.5 对账明细 `src/views/reconciliation`

- 汇总卡 + 只读明细表，列与筛选见第 7 节；
- 方向列用 `ElTag` 区分（应收 `success`、应付 `warning`）；核销金额为负时标红并追加「红冲」。

## 9. 菜单、权限与日志

### 9.1 菜单

`MENU_KEY` 新增：`FINANCE: "finance"`、`RECEIVABLE: "receivable"`、`PAYABLE: "payable"`、`RECEIPT: "receipt"`、`PAYMENT: "payment"`、`RECONCILIATION: "reconciliation"`；`MENU_PATH` 对应中文：财务管理、应收账款、应付账款、实收管理、实付管理、对账明细。

菜单种子（`src/models/menu/index.ts`）追加 id 26–31：26 为目录（`parentId: 0`），27–31 的 `parentId: 26`。

### 9.2 权限

`PERMISSION_CODE` 新增 9 条：`RECEIVABLE / RECEIVABLE_ADD / PAYABLE / PAYABLE_ADD / RECEIPT / RECEIPT_ADD / PAYMENT / PAYMENT_ADD / RECONCILIATION`。

权限种子按现有末尾 id 顺序追加（顶层 5 条 + 4 条按钮权限，按钮 `parentId` 指向对应顶层），超管角色因全量授权自动生效，无需改 `initRole`。

### 9.3 日志

- bizType 统一「财务管理」；
- operateType：生成应收账款、生成应付账款、登记收款、应收核销、登记付款、应付核销、应付红字冲销、新增应收（手工）、新增应付（手工）、作废收款、收款红冲、作废付款、付款红冲；
- 自动生成的应收/应付、核销回写与退货红字冲销均写日志，保证可从操作日志反查资金动作来源。

## 10. 种子数据

初始化为最后一步追加事务 `db.receivables, db.payables, db.receipts, db.receiptItems, db.payments, db.paymentItems`，并在 `src/models/index.ts` 的 `initDexie` 末尾调用 `initFinance(createdAt, status)`。

- 出库种子：已出库销售单补 `price = 5999`、`amount = 29995`、`outbounds.totalAmount = 29995`；
- 应收 3 张：
  - `YS{unix}1`：客户「京东自营旗舰店」，来源销售出库（该已出库单），金额 29995，已收 10000，状态「部分收款」，账期 30 天；
  - `YS{unix}2`：客户「天猫超市」，手工录入，金额 12800，发生日 = 今天 − 45 天，账期 30 天 → 逾期未收；
  - `YS{unix}3`：客户「苏宁易购」，手工录入，金额 6800 且已全额收回，状态「已结清」，账期 15 天，用于演示结清状态与收款单作废回滚；
- 应付 3 张：
  - `YF{unix}1`：来源已完成采购订单，金额 = `∑(实收数量 × 单价)`（按种子数据实算），已付 30%（`roundAmount`），状态「部分付款」；
  - `YF{unix}2`：手工录入，供应商取第二家合作供应商，金额 8600，发生日 = 今天 − 60 天，账期 30 天 → 逾期未付；
  - `YF{unix}3`：手工录入，供应商取第三家合作供应商，金额 12000 且已全额付清，状态「已结清」，用于演示结清状态与付款单作废回滚；
- 收款单 4 张：
  - `SK{unix}1` 客户「京东自营旗舰店」金额 10000，核销 `YS{unix}1`，`remainingAfter = 19995`；
  - `SK{unix}2` 客户「苏宁易购」金额 6800，全额核销 `YS{unix}3`，`remainingAfter = 0`；
  - `SK{unix}3` 客户「天猫超市」金额 3000，`state = 已作废`，带作废原因 / 时间 / 人，正向核销 `YS{unix}2`（`remainingAfter = 9800`）；
  - `SK{unix}4` 为 `SK{unix}3` 的红冲单，金额 −3000，负向核销 `YS{unix}2`（`remainingAfter = 12800`），两张单据净额 0，应收余额不变；
- 付款单 4 张：
  - `FK{unix}1` 供应商同 `YF{unix}1`，金额 = 已付金额，核销后 `remainingAfter = 应付金额 − 已付金额`；
  - `FK{unix}2` 供应商同 `YF{unix}3`，金额 12000，全额核销，`remainingAfter = 0`；
  - `FK{unix}3` 供应商同 `YF{unix}2`，金额 2000，`state = 已作废`，正向核销 `YF{unix}2`（`remainingAfter = 6600`）；
  - `FK{unix}4` 为 `FK{unix}3` 的红冲单，金额 −2000，负向核销 `YF{unix}2`（`remainingAfter = 8600`），净额 0，应付余额不变；
- 对账明细页初始 8 条记录（应收核销 4 条含 1 条红冲负数、应付核销 4 条含 1 条红冲负数）。

## 11. 验收

1. 重置数据库后侧边栏出现「财务管理」目录及 5 个子菜单，页面均可打开且数据非空；
2. 应收：新建一张销售出库（明细填单价 > 0）并确认出库 → 自动生成应收，金额 = ∑数量×单价，客户 = 来源订单客户（无订单时取出库对象），账期按客户结算方式推导；领用/报损出库确认后不生成应收；
3. 应付：对「已收货」订单点完成 → 自动生成应付，金额 = ∑实收×单价；再次完成（或重复调用）不产生第二张应付；
4. 收款：登记一笔收款核销 2 张应收，两张应收的已收/未收/状态同步更新，全部结清时写 `closedAt` 并变「已结清」；
5. 校验：核销金额超过未收余额、`Σ 核销 ≠ 收款金额`、跨客户混核三种情况均被拦截并提示；
6. 对账明细新增对应核销记录，核销后余额与应收/应付台账一致；
7. 逾期：手工/种子超期单据显示「已逾期」标签，汇总卡逾期金额与笔数正确；
8. 操作日志可查到「生成应收账款 / 生成应付账款 / 登记收款 / 应收核销」等记录；
9. 作废留痕：对正常收款单填写作废原因提交后，原单变「已作废」并展示原因 / 时间 / 人，同时生成负向红冲单，应收已收与状态回到核销前，对账明细出现一条红冲负数记录；已作废单与红冲单均不可再次作废；
10. `npx vue-tsc --noEmit` 无错误。

## 12. 边界与假设

- 平台商品无售价主数据，销售单价由出库建单人工录入，销售出库必须填 > 0，领用/报损不填；
- 应付按净实收金额入账：短收部分自然少付；已确认的到货退回通过 `offsetPayableByReturn` 红字冲减原应付单 `amount`（退货单 `payableCode + offsetAmount` 可追溯），冲销额超过未付余额时拒绝确认，不产生负数应付；
- 账期按供应商结算方式固定映射（现结 0 / 日结 1 / 周结 7 / 月结 30），`settleDay` 不参与计算；
- 客户不做主数据表，仅以名称字符串记录，手工录入时手填；
- 收付款单一经保存不可修改，录错只能「作废 + 重新登记」；作废不物理删除，原单标记「已作废」并生成负向红冲单，红冲单不可再次作废；
- 金额统一用 `roundAmount` 保留两位小数，核销与余额计算均按两位小数取整，避免浮点尾差。
