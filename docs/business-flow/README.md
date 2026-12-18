# 供应链单据状态流转与业务闭环（代码实证版）

> 本目录用于作品集与面试讲解，所有状态、字段、前置条件、副作用均以当前工作区代码为准，不补充代码中不存在的业务规则。
>
> - 代码基线：`82272e7`（2026-12-11）+ 当前未提交改动
> - 枚举唯一来源：`src/constants/index.ts`
> - 实体定义：`src/models/**/index.ts`
> - 行为实现：`src/views/*/components/helpers/index.ts`
> - 标注约定：✅ 已实现；⚠️ 有条件实现；❌ 未实现（代码中无该状态/分支）

---

## 1. 文档索引

| 文件 | 对应模块 | 一句话摘要 |
| --- | --- | --- |
| [01-系统与门户.md](./01-系统与门户.md) | 登录、首页、授权认证、字典、日志 | 9 个页面不参与供应链单据流转，但决定身份、菜单与启停/删除保护。 |
| [02-采购管理.md](./02-采购管理.md) | 商品、询价、采购申请、采购订单、发货 | 从询价定标到申请审核拆单、供应商确认发货、平台收货完成的完整正向状态机。 |
| [03-供应商管理.md](./03-供应商管理.md) | 供应商档案、绩效、评分规则 | 供应商「待审→合作/驳回」的门禁，以及绩效等级回写供应商的闭环。 |
| [04-仓储物流.md](./04-仓储物流.md) | 库存、入库、出库、盘点、货架、退货 | 收货待入库、库存出口统一、盘点差异、批次效期与冻结、采购退货与销售退货回库的凭证/口径。 |
| [05-财务管理.md](./05-财务管理.md) | 应收、应付、实收、实付、对账明细 | 出库/完成自动挂账，收付款批量核销回写状态，采购/销售退货红字冲销，对账为核销明细实时聚合。 |
| [06-供应商门户.md](./06-供应商门户.md) | 工作台、我的商品/报价/订单/履约/绩效/财务 | 供应商侧 7 个页面的可见范围、可执行动作与 `supplierId` 数据隔离。 |
| [07-跨模块闭环.md](./07-跨模块闭环.md) | 跨模块 | 采购主链、销售订单→出库→应收→收款→退货资金链、采购退货/销售退货/盘点逆向链与库存口径。 |
| [08-权限与角色.md](./08-权限与角色.md) | 全局 | 员工/供应商双身份、菜单裁剪、`v-perm` 点击拦截与状态×权限矩阵。 |
| [09-实现缺口.md](./09-实现缺口.md) | 全局 | 19 项缺口清单（12 项已闭环、1 项部分闭环、6 项仍开放）与最小闭环建议，明确原型边界。 |

> 销售管理（客户、销售订单、销售退货）没有独立文档，状态机见第 4.1 节枚举表，库存预占口径见下表「销售预占」与 [04-仓储物流.md](./04-仓储物流.md) 6.1 节，资金链见 [07-跨模块闭环.md](./07-跨模块闭环.md) 第 3 节。

推荐阅读顺序：**本页 → 第 2 节思维导图（先建立全貌）→ 07（全局闭环）→ 02 → 04 → 05 → 03 → 01 → 06 → 08 → 09**。

---

## 2. 一图看懂（思维导图）

同一份结构提供两种形态，内容与各模块文档一一对应，读图顺序为「中心 → 9 条主干 → 主干下的状态机与副作用」：

- XMind 源文件：[供应链业务闭环.xmind](./供应链业务闭环.xmind)，下载后用 XMind 打开即可继续编辑或投屏讲解；
- 下方为同结构的内联版，便于在仓库、网页与面试笔记中直接查看。

```mermaid
mindmap
  root((供应链业务闭环))
    身份与权限
      员工 users 与供应商 supplierUsers 双身份
      登录门禁：密码 status 合作态
      菜单裁剪：超管全量 角色交集 门户固定 7 项
      v-perm 点击拦截而非隐藏
    系统与主数据
      9 个页面：登录 首页 用户 部门 角色 权限 菜单 字典 日志
      启停与删除保护
      首页指标为聚合加演示数据
    供应商管理
      档案：待审 到 合作 或 驳回
      停用 终止需无在途采购单与未结清应付
      绩效五维加权 到 等级
      仅当前月考核回写档案等级
    采购管理
      询价：待报价 已定标 已取消 截止自动关单
      申请：待审核 已通过 已驳回 已生成订单 已取消
      订单：待确认 待发货 已发货 部分发货 部分收货 已收货 已完成
      收货登记生成待入库单 确认入库才写库存
      短收结案生成差异退货单
      完成履约按净实收挂应付
    仓储物流
      入库：待入库 到 已入库 收货登记后待确认
      出库：待出库 到 已出库
      盘点：待盘点 待审核 已审核
      盘盈走其他入库 盘亏走报损出库
      货架库位：上架 下架 调拨 报损移出
      批次效期与冻结 可用等于库存减冻结
      退货：仅短收差异可关闭 到货退回须先确认
      quantity 等于累计入库减累计出库 也等于库位加未上架
    销售管理
      客户主数据
      订单：已确认 已生成出库 已完成 已取消（下单即预占库存）
      生成出库自动分配库位 校验补偿本单预占
      确认出库扣库存 释放预占 回写完成 生成应收
      取消或删除订单同事务释放预占
      退货：待确认 到 已退货 回库并冲减应收
    财务管理
      应收：待收款 部分收款 已结清
      应付：待付款 部分付款 已结清
      核销额度不超过未收未付余额
      作废留痕：原单已作废 红冲单取负 原因留档
      对账明细为核销记录实时聚合 红冲负数自然抵消
      逾期为派生字段不落库
    跨模块闭环
      采购主链
      销售资金链
      四条逆向链
      库存出口统一走报损出库
    实现缺口
      已闭环 12 项：销售订单 客户主档 拒绝回退 短收金额 收付款红冲 停用终止 退货关闭边界 询价过期关单 收货待入库 批次效期冻结 下架调拨 下单预占
      部分闭环 1 项：换货退款单
      仍开放 6 项：对账单 单级审核 规则配置 首页模拟 函数鉴权 日志审计
```

> 导图与下方各节同源：状态枚举以 `src/constants/index.ts` 为准，流转条件以各模块 helper 为准；两者变更时需同时更新本导图与 `.xmind` 源文件。

---

## 3. 整体闭环总图

### 3.1 采购主链（全部已实现）

```mermaid
flowchart LR
  A["询价单<br/>待报价"] -->|"供应商报价"| B["报价单<br/>已报价"]
  B -->|"平台定标"| C["询价单<br/>已定标"]
  C -->|"生成采购申请"| D["采购申请<br/>待审核"]
  D -->|"审核通过"| E["采购申请<br/>已通过"]
  E -->|"按建议供应商拆单"| F["采购订单<br/>待确认"]
  F -->|"供应商确认"| G["采购订单<br/>待发货"]
  G -->|"供应商发货"| H["采购订单<br/>已发货/部分发货"]
  H -->|"平台收货"| I["采购订单<br/>已收货/部分收货"]
  I -->|"自动生成"| J["入库单<br/>待入库"]
  J -->|"确认入库"| J2["入库单<br/>已入库"]
  I -->|"平台完成履约<br/>需入库单全部确认"| K["采购订单<br/>已完成"]
  K -->|"自动挂账"| L["应付账款<br/>待付款"]
  L -->|"登记付款并核销"| M["应付账款<br/>已结清"]
  M -->|"核销明细聚合"| N["对账明细<br/>应付核销"]
```

### 3.2 销售/资金链（已实现「销售订单 → 出库 → 应收 → 收款 → 退货」完整闭环）

```mermaid
flowchart LR
  A0["销售订单<br/>已确认<br/>预占库存"] -->|"生成出库单<br/>自动分配库位"| A1b["销售订单<br/>已生成出库"]
  A1b -->|"同时创建"| A["出库单<br/>待出库"]
  A -->|"确认出库<br/>释放预占 + 扣库存"| A2["销售订单<br/>已完成"]
  A -->|"确认出库"| B["出库单<br/>已出库"]
  B -->|"仅销售出库"| C["应收账款<br/>待收款"]
  C -->|"登记收款并核销"| D["应收账款<br/>部分收款/已结清"]
  D -->|"核销明细聚合"| E["对账明细<br/>应收核销"]
  A2 -->|"新增退货<br/>选回库库位"| R0["销售退货单<br/>待确认"]
  R0 -->|"确认退货<br/>同事务"| R1["销售退货单<br/>已退货"]
  R1 -->|"回库"| R2["库位 + 库存<br/>quantity/totalInbound 回增"]
  R1 -->|"冲减来源应收"| R3["应收账款<br/>amount 扣减并重算状态"]
  R3 -->|"实收 > 净应收"| R4["退货单标记<br/>需线下退款（不生成退款单）"]
```

### 3.3 四条逆向链（全部已实现）

| 逆向链路 | 触发点 | 下游单据 | 状态落点 |
| --- | --- | --- | --- |
| 短收差异 | 平台收货时勾选「剩余按短收结案」 | 退货单（短收差异） | 待处理 → 已确认/已关闭 |
| 到货退回 | 退货管理「新增退货」 | 退货单 + 报损出库单 + 应付红字冲销 | 待处理 → 已确认/已关闭 |
| 销售退货 | 销售退货「新增退货」 | 退货单 + 商品回库 + 应收红字冲销 | 待确认 → 已退货 |
| 盘点差异 | 盘点审核通过 | 盘亏：报损出库单；盘盈：其他入库单 | 盘点单 → 已审核 |

### 3.4 五个最值得在面试中讲的取舍

1. **应付挂账按「净实收」而非订单金额**：短收不计入应付；到货退回在订单完成前扣减实收、完成后红字冲销（`buildPayableByOrder` / `offsetPayableByReturn`）。
2. **收货与入库确认分离**：采购收货只登记到货事实并生成「待入库」单（预分配库位与批次效期），确认入库后才写库位与库存；订单完成前强制校验待入库单已清零，避免「已收货未入账」或「未入账先挂应付」。
3. **库存出口统一**：采购退货、盘亏、库位报损移出都生成「报损出库」凭证，库存减少统一计入 `totalOutbound`，`totalReturned` 只做业务统计，不参与库存恒等式；销售退货是库存回增，计入 `totalInbound`；下架/调拨只改库位分布，不改台账。
4. **状态由业务函数推进，权限只做点击拦截**：状态机校验在 helper 内，`v-perm` 只在点击阶段拦截，不隐藏按钮；因此权限配置错误不会写坏状态，但也不能替代归属校验。
5. **销售退货只冲应收、不生成退款单**：退款口径收敛为「冲减来源应收金额」，实收超过净应收的部分在退货单标记「需线下退款」，避免在原型里虚构退款单与资金核销链路。

---

## 4. 全局枚举与口径

### 4.1 状态枚举总表

| 单据/对象 | 字段 | 枚举常量（定义位置） | 取值（按索引） | 终态 |
| --- | --- | --- | --- | --- |
| 采购申请 | `Requisition.state` | `REQUISITION_INFO.STATE`（`src/constants/index.ts`） | `[0]待审核` `[1]已通过` `[2]已驳回` `[3]已生成订单` `[4]已取消` | 已取消 |
| 采购订单 | `PurchaseOrder.state` | `ORDER_INFO.STATE` | `[0]待确认` `[1]待发货` `[2]已发货` `[3]已收货` `[4]已完成` `[5]已拒绝` `[6]部分收货` `[7]已取消` `[8]部分发货` | 已完成、已拒绝、已取消 |
| 询价单 | `Inquiry.state` | `INQUIRY_INFO.STATE` | `[0]待报价` `[1]已定标` `[2]已取消` | 已定标、已取消 |
| 供应商报价 | 派生值，不落库 | `QUOTE_STATE` | `待报价` `已报价` `中标` `未中标` `已取消` | 中标、未中标、已取消 |
| 采购退货单 | `ReturnOrder.state` | `RETURN_INFO.STATE` | `[0]待处理` `[1]已确认` `[2]已关闭` | 已关闭 |
| 退货来源 | `ReturnOrder.source` | `RETURN_INFO.SOURCE` | `[0]短收差异` `[1]到货退回` | — |
| 销售订单 | `SalesOrder.state` | `SALES_ORDER_INFO.STATE` | `[0]待审核`（历史保留） `[1]已驳回`（历史保留） `[2]已确认` `[3]已出库`（历史保留） `[4]已完成` `[5]已取消` `[6]已生成出库` | 已完成、已取消 |
| 销售退货单 | `SalesReturn.state` | `SALES_RETURN_INFO.STATE` | `[0]待确认` `[1]已退货` | 已退货 |
| 入库单 | `Inbound.state` | `INBOUND_INFO.STATE` | `[0]待入库` `[1]已入库` | 已入库 |
| 入库类型 | `Inbound.type` | `INBOUND_INFO.TYPE` | `[0]采购入库` `[1]其他入库` | — |
| 出库单 | `Outbound.state` | `OUTBOUND_INFO.STATE` | `[0]待出库` `[1]已出库` | 已出库 |
| 出库类型 | `Outbound.type` | `OUTBOUND_INFO.TYPE` | `[0]销售出库` `[1]领用出库` `[2]报损出库` | — |
| 盘点单 | `Stocktake.state` | `STOCKTAKE_INFO.STATE` | `[0]待盘点` `[1]待审核` `[2]已审核` | 已审核 |
| 应收账款 | `Receivable.state` | `FINANCE_INFO.RECEIVABLE.STATE` | `[0]待收款` `[1]部分收款` `[2]已结清` | 已结清 |
| 应收来源 | `Receivable.source` | `FINANCE_INFO.RECEIVABLE.SOURCE` | `[0]销售出库` `[1]手工录入` | — |
| 应付账款 | `Payable.state` | `FINANCE_INFO.PAYABLE.STATE` | `[0]待付款` `[1]部分付款` `[2]已结清` | 已结清 |
| 应付来源 | `Payable.source` | `FINANCE_INFO.PAYABLE.SOURCE` | `[0]采购入库` `[1]手工录入` | — |
| 供应商档案 | `Supplier.state` | `SUPPLIER_INFO.STATE` | `[0]待审` `[1]合作` `[2]驳回` `[3]停用` `[4]终止` | 终止（无入口） |
| 供应商等级 | `Supplier.level` | `SUPPLIER_INFO.LEVEL` | `战略` `重点` `正常` `整改` `淘汰` `未评级` | — |
| 入/出库单、盘点单、角色、菜单、权限、部门、用户、商品、SKU | `status` | `BaseModel.status` + `STATUS_TEXT` | `true 启用` / `false 停用` | — |

> 注意：`ORDER_INFO.STATE` 与 `REQUISITION_INFO.STATE` 都是「末尾追加」而不是重排，代码里大量使用索引引用（如 `STATE[6]` 表示部分收货）。改枚举顺序会直接改坏状态机。

### 4.2 金额、日期、账期口径

| 口径 | 规则 | 代码位置 |
| --- | --- | --- |
| 金额 | 统一 `roundAmount` 保留两位；明细 `amount = quantity × price`，单头金额由明细累加后再取整 | `src/utils/index.ts`、各 helper |
| 账期 | 应付按供应商 `settleType`、应收按客户 `settleType` 推导：现结 0 天、日结 1 天、周结 7 天、月结 30 天；`settleDay` 不参与计算 | `SETTLE_TERM`（`src/constants/index.ts`）、`buildReceivableByOutbound`、`buildPayableByOrder` |
| 到期日 | `dueDate = billDate + termDays` | `buildReceivableByOutbound` / `buildPayableByOrder` / 手工补录 |
| 逾期 | 派生字段，不落库：到期日早于当前日期且状态不是「已结清」 | `isOverdue`（`src/utils/index.ts`） |
| 库存恒等式 | `quantity = totalInbound − totalOutbound`；同时 `quantity = Σ 库位数量 + 未上架数量`；`totalReturned` 仅统计、不参与恒等式；销售退货回库计入 `totalInbound` | `src/models/inventory/index.ts`、`src/models/sales-return/index.ts` |
| 可用库存 | `availableQuantity = quantity − frozenQuantity − reservedQuantity`，出库、生成出库、库位报损移出只消耗可用部分 | `src/utils/index.ts` |
| 销售预占 | 客户下单即「已确认」并预占库存（`reservedQuantity` + `salesOrderReservations` 台账）；取消/删除释放、确认出库释放并转已消耗；订单自身出库校验按「可用 + 本单预占」补偿 | `src/models/sales-order/index.ts`、`src/views/sales-order/components/helpers/index.ts` |
| 批次效期 | 批次号 `P{yyyyMMdd}{三位序号}`；到期日 = 入库日 + 品类保质期；距到期 ≤ 30 天标记「临期」；出库不做 FEFO | `src/utils/index.ts`、`src/models/inbound/index.ts` |
| 单据号 | 前缀 + 秒级时间戳 + 序号：申请 `SQ`、订单 `CG`、发货 `FH`、入库 `RK`、出库 `CK`、盘点 `PD`、采购退货 `TH`、销售退货 `XT`、应收 `YS`、应付 `YF`、收款 `SK`、付款 `FK` | 各 helper / `buildFinanceCode` |
| 操作日志 | 主流程写 `logs`；日志失败不影响业务结果（财务域显式吞异常） | `writeLog`、`writeFinanceLog` |

---

## 5. 代码索引

| 主题 | 文件 | 关键函数/常量 |
| --- | --- | --- |
| 全局枚举 | `src/constants/index.ts` | `REQUISITION_INFO` `ORDER_INFO` `ORDER_STATE_TAG` `INQUIRY_INFO` `QUOTE_STATE` `INBOUND_INFO` `OUTBOUND_INFO` `STOCKTAKE_INFO` `RETURN_INFO` `SUPPLIER_INFO` `FINANCE_INFO` `SETTLE_TERM` `PERMISSION_CODE` `SUPPLIER_MENU` |
| 数据库与种子 | `src/models/index.ts` | `db.version(1).stores`、`initDexie`、`deleteDexie` |
| 申请 | `src/models/requisition/index.ts`、`src/views/requisition/components/helpers/index.ts` | `createRequisition` `updateRequisition` `reviewRequisition` `generatePurchaseOrders` `cancelRequisition` |
| 订单 | `src/models/purchase-order/index.ts`、`src/views/order/components/helpers/index.ts` | `receiveOrder` `completeOrder` `cancelOrder` `reorderRejectedOrder` `updateOrder` |
| 供应商侧订单 | `src/views/my-orders/components/helpers/index.ts` | `confirmOrder` `rejectOrder` `shipOrder` |
| 询价/报价 | `src/views/inquiry/components/helpers/index.ts`、`src/views/my-quotes/components/helpers/index.ts` | `createInquiry` `updateInquiry` `cancelInquiry` `awardInquiry` `generateRequisitionFromInquiry` `deriveQuoteState` `saveQuote` |
| 入库 | `src/models/inbound/index.ts`、`src/views/inbound/components/helpers/index.ts` | `createInbound` `updateInbound` `deleteInbound` `confirmInbound` |
| 出库 | `src/models/outbound/index.ts`、`src/views/outbound/components/helpers/index.ts` | `createOutbound` `updateOutbound` `deleteOutbound` `confirmOutbound` |
| 盘点 | `src/models/stocktake/index.ts`、`src/views/stocktake/components/helpers/index.ts` | `createStocktake` `saveStocktake` `submitStocktake` `auditStocktake` `rejectStocktake` |
| 货架 | `src/models/shelf/index.ts`、`src/views/shelf/components/helpers/index.ts` | `createShelf` `updateShelf` `saveSlot` `unshelveSlot` `transferSlot` `clearSlot` `placedQuantity` |
| 退货 | `src/models/inventory/index.ts`、`src/views/return/components/helpers/index.ts` | `createReturnOrder` `confirmReturnOrder` `closeReturnOrder` |
| 销售订单 | `src/models/sales-order/index.ts`、`src/views/sales-order/components/helpers/index.ts` | `createSalesOrder`（下单即确认 + 预占）、`reserveOrderStock` / `releaseOrderStock`（内部）、`generateOutbound`、`cancelSalesOrder`、`deleteSalesOrder`、`RESERVATION_STATE` |
| 销售退货 | `src/models/sales-return/index.ts`、`src/views/sales-return/components/helpers/index.ts` | `buildReturnableLines` `createSalesReturn` `confirmSalesReturn` |
| 财务 | `src/models/finance/index.ts` | `buildReceivableByOutbound` `buildPayableByOrder` `offsetPayableByReturn` `createReceivable` `createPayable` `createReceipt` `createPayment` |
| 权限 | `src/hooks/useAuth/index.ts`、`src/directives/index.ts`、`src/components/Layout/Layout.vue` | `getAuth` `setAuth` `vPerm` `menuList` |
| 登录 | `src/views/login/components/App.vue` | `loginEmployee` `loginSupplier` |
| 绩效 | `src/views/performance/components/helpers/index.ts` | `fetchObjective` `calcTotal` `getLevel` `savePerformance` |
| 库存 | `src/views/inventory/components/helpers/index.ts` | `isStockWarning` `freezeInventory` `unfreezeInventory` `fetchSkuBatches` `fetchStockFlow` `updateSafetyStock` |
| 对账 | `src/views/reconciliation/components/App.vue`、`helpers/index.ts` | 核销明细聚合与方向筛选 |

---

## 6. 推荐讲解顺序

1. **先讲全貌**：用第 2 节思维导图（或同名 `.xmind`）快速交代 9 条主干，让听众知道每条链路的入口与终点。
2. **再讲主链**：用 3.1 图说明「一张请购如何走到付款」，强调每一步的状态与自动写入。
3. **再讲逆向**：用 [07-跨模块闭环.md](./07-跨模块闭环.md) 的退货图说明「短收为什么不用扣库存」「到货退回为什么要冲应付」「销售退货为什么只冲应收、不生成退款单」。
4. **讲取舍**：3.4 的五点最能体现业务建模能力，尤其是「应付按净实收」「库存出口统一」和「销售退货只冲应收」。
5. **讲缺口**：在 [09-实现缺口.md](./09-实现缺口.md) 任选 2~3 条，说明你知道边界在哪里、下一步怎么补，避免把原型说成生产系统。
6. **讲权限**：在 [08-权限与角色.md](./08-权限与角色.md) 重点讲「点击拦截而非隐藏」和「权限不替代业务校验」。

> 维护约定：状态枚举或流转条件变更时，先改 `src/constants/index.ts` 与对应 helper，再同步第 2 节导图与 `.xmind`、本目录对应模块文件与 `09-实现缺口.md`，避免多处口径不一致。
