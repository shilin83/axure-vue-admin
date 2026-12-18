# 销售订单 规格文档

> 模块：销售管理 → 销售订单
> 目录：`src/views/sales-order`（MPA 入口 `sales-order`）

## 1. 目标

本项目模拟客户下单向平台供货：**客户提交订单即视为平台已承诺出货**，因此不设置人工审核环节，下单直接进入「已确认」并即时预占库存，打通「客户下单（预占库存）→ 生成出库单 → 出库确认（释放预占、扣减库存）→ 订单完成 / 挂应收」的销售侧闭环。

## 2. 数据模型

### 2.1 `salesOrders` 销售订单（新建）

```ts
interface SalesOrder extends BaseModel {
	code: string; // 销售订单号，格式 XS{unix}{序号}
	customerId: number; // 客户主键
	customerName: string; // 客户名称快照
	state: SalesOrderState; // 订单状态（见状态机）
	totalAmount: number; // 订单总额（元）= ∑明细金额，roundAmount 取整
	orderAt: Date; // 下单日期
	expectDate: Date; // 期望发货日
	auditorId?: number; // 历史保留：旧流程审核人，当前流程不再写入
	auditorName?: string; // 历史保留：旧流程审核人姓名快照
	auditAt?: Date; // 历史保留：旧流程审核时间
	rejectReason: string; // 驳回/备注原因（当前流程恒为空字符串）
	outboundId?: number; // 关联出库单主键（生成出库单后回写）
	outboundCode?: string; // 关联出库单号快照
	remark: string; // 备注
	operatorId: number; // 制单人主键
	operatorName: string; // 制单人姓名快照
}
```

索引：`++id, &code, customerId, state, [customerId+state]`（复合索引支持按客户 + 状态查询）。

### 2.2 `salesOrderItems` 销售订单明细（新建）

```ts
interface SalesOrderItem extends BaseModel {
	orderId: number; // 所属订单主键
	goodsId: number; // 平台商品 SPU 主键
	skuId: number; // 平台商品 SKU 主键
	name: string; // 商品名称快照
	spec: string; // 规格快照
	unit: UnitName; // 单位快照
	quantity: number; // 销售数量
	price: number; // 销售单价（元），取自 SKU.salePrice 快照，可改
	amount: number; // 小计金额 = roundAmount(数量 × 单价)
}
```

索引：`++id, orderId, skuId`。

### 2.3 状态机

`SALES_ORDER_INFO.STATE = ["待审核", "已驳回", "已确认", "已出库", "已完成", "已取消", "已生成出库"]`

> 索引即语义，全站按 `STATE[i]` 引用，**禁止删除或调整顺序**。索引 0「待审核」、索引 1「已驳回」、索引 3「已出库」为历史保留位：当前流程不再产生（客户下单直接进入 `STATE[2]`），保留仅为不破坏既有引用与旧数据。

```text
客户下单 ──▶ 已确认（预占库存） ──生成出库单──▶ 已生成出库 ──出库确认──▶ 已完成
                 │                                   │
                 └──取消（释放预占）──▶ 已取消        └──释放预占 + 扣减库存
```

- 主流程：已确认 → 已生成出库 → 已完成；
- 下单即「已确认」：创建订单与库存预占在同一事务内完成，可用库存立即扣除，避免多张订单重复承诺同一批货；
- 「已生成出库」表示出库单已生成但尚未确认，库存未扣减、预占仍占用；确认出库才扣减库存并释放预占；
- 已取消为终态，取消时同事务释放预占；已生成出库单的订单禁止取消 / 删除（避免悬空出库单）；
- 状态标签配色由 `SALES_ORDER_STATE_TAG` 统一维护：已确认 primary / 已生成出库 primary / 已完成 success / 已取消 info（历史状态标签保留）。

## 3. 页面 `src/views/sales-order`

| 文件 | 职责 |
| --- | --- |
| `index.html` / `main.ts` | MPA 入口 |
| `components/App.vue` | 订阅 `salesOrders`、`salesOrderItems`、`customers`、`skus`、`goods`；聚合 `skuOptions`（SKU 关联商品名 + 销售价，按商品名排序） |
| `components/List.vue` | 汇总卡片 + 订单列表（检索、状态筛选、按状态动态显示操作按钮） |
| `components/Write.vue` | 新增 / 编辑订单：选客户 + SKU 行（带出售价自动算额） |
| `components/Detail.vue` | 详情：订单信息 + 商品明细 + 关联出库单 + 关联应收单 |
| `components/helpers/index.ts` | 列配置、初始值、查询、建单（含预占）、编辑（预占重算）、生成出库单、取消 / 删除（释放预占）、金额计算 |
| `components/types/index.ts` | 组件 Props 类型（含 `SkuOption`） |

### 3.1 汇总卡片与列表

- 汇总卡片：订单总数、待生成出库数（已确认）、进行中（已生成出库/已完成）数、有效订单金额（排除已取消）；
- 列表列：销售订单号、客户、状态、订单金额、下单日期、期望发货日、关联出库单、制单人、创建时间、操作；
- 关键字检索：订单号 / 客户；筛选：状态（仅列出当前流程会产生的状态，历史保留位不进下拉）；
- 操作按钮按状态动态显示：
  - 已确认：详情 / 编辑 / 生成出库单 / 取消 / 删除（删除需 `sales-order:delete`）；
  - 已生成出库：详情（并提示「已生成出库单，待确认出库」）；
  - 已完成 / 已取消：详情；
- 详情弹窗：展示订单信息（含制单人、确认时间即订单创建时间）、商品明细、关联出库单与关联应收单。

> ⚠️ `Table` 组件将 `formatter` 透传给 Element Plus，其签名为 `(row, column, cellValue, index)`，第二参数是 column 而非字段值；本模块列表日期列统一用单参数 `(row) => row.xxx` 取值，避免出现 `Invalid Date`。

### 3.2 新增 / 编辑订单

- 选客户：仅列出启用客户，选中后带出客户名称快照；
- 明细行：选 SKU（从 `skuOptions`），自动带出商品名称 / 规格 / 单位 / 销售单价（`salePrice` 快照，可改），输入数量后金额 = 数量 × 单价，主单总额 = ∑明细金额（均 `roundAmount` 取整）；
- 明细校验：至少 1 行、同 SKU 不重复、数量为正整数、单价必须 > 0；
- 编辑：仅「已确认」且未生成出库单的订单可编辑；明细采用覆盖式重建（先删旧再插新），并同步重算预占（先释放旧预占，再按新明细重新预占）；
- 单价取 SKU `salePrice` 快照写入明细，避免后续改价影响历史单据；
- 客户未变更时编辑不校验客户停用状态（客户停用不阻塞存量订单修改），改选客户时才校验新客户存在且启用。

### 3.3 下单即确认与库存预占

客户下单不再经过人工审核，改为「提交即承诺」：

- 新增订单在同一事务（`[db.salesOrders, db.salesOrderItems, db.inventories, db.salesOrderReservations]`）内完成三件事：写入订单（状态直接为「已确认」）、写入明细、按 SKU 汇总需求预占库存；
- 预占前校验 `可用库存 = quantity − frozenQuantity − reservedQuantity`，任一 SKU 不足即整单回滚并提示「可用库存仅 X 台（冻结 Y、预占 Z），无法承诺该订单」，避免超卖；
- 预占写入两处：`inventories.reservedQuantity += 需求`，并向 `salesOrderReservations` 追加占用台账（`订单号 / SKU / 数量 / 状态=预占中`），保证占用可追溯；
- 预占释放时机：
  - 取消订单 / 删除订单：同事务释放，台账置「已释放」，`reservedQuantity` 回滚；
  - 确认出库：按实际出库量释放并置「已消耗」，同时扣减 `quantity` 与 `totalOutbound`（见 3.5）；
  - 编辑明细：先释放旧预占再按新明细重新预占，避免旧数量重复占用。

### 3.4 生成出库单

- 仅「已确认」且未生成过出库单的订单可操作（二次确认提示）；
- 库存硬校验前置：生成前调用共享函数 `allocateOutboundSlots(skuId, need)` 逐行只读查询可用库位，任一 SKU 可用库位总量不足即整体拦截并提示「商品库存不足」，避免生成无法确认的废单；
- 校验口径补偿本单预占：可用量已扣除本单占用的数量，比较时按「`可用库存 + 本单预占` ≥ 需求」判断，否则订单会被自己的预占挡住；
- 同事务（`[db.salesOrders, db.salesOrderItems, db.salesOrderReservations, db.outbounds, db.outboundItems, db.shelfSlots, db.inventories]`）内：重读订单与明细并复核状态，按最新库位数据分配库位，创建「销售出库」出库单与明细（同 SKU 跨库位拆成多行），回写订单 `outboundId / outboundCode`，订单状态置「已生成出库」（`STATE[6]`）；库位分配必须在事务内完成，避免多张订单并发生成时重复占用同一库位的同一批数量；
- 生成出库单时库存尚未扣减，因此不能标记为「已出库」；真正扣减发生在出库确认，订单届时才进入「已完成」；
- 出库单客户 `target` 取订单 `customerName`，并回写 `salesOrderId / salesOrderCode` 便于出库列表追溯来源订单；
- 生成后订单锁定，不可再编辑 / 取消 / 删除 / 重复生成。

### 3.5 出库确认回写（出库模块联动）

- 出库模块 `confirmOutbound` 确认出库时，若出库单带 `salesOrderId`，同事务回写对应订单为「已完成」（`SALES_ORDER_INFO.STATE[4]`），保证「出库成功即订单闭环」，异常一并回滚；
- 同事务释放来源订单的预占：按 SKU 取「预占量」与「实际出库量」的较小值回滚 `reservedQuantity`，台账置「已消耗」（部分出库时置「已释放」），避免库存已扣而预占仍挂、同一批货被扣两次；
- 销售出库确认后同事务生成应收账款（复用财务 `buildReceivableByOutbound`），客户取订单关联客户而非出库单自由文本，形成「销售订单 → 出库 → 应收」闭环；
- 应收生成幂等：同一出库单只生成一张应收。

### 3.6 取消 / 删除

- 取消：仅「已确认」且未生成出库单的订单可取消，同事务释放预占并置「已取消」（终态）；
- 删除：仅「已确认」且无关联出库单的订单可删除，同事务释放预占、删除订单、明细与占用台账；
- 出库单删除回滚：在出库管理删除由订单生成的「待出库」出库单时，出库模块同事务把本订单回滚为「已确认」并清空 `outboundId / outboundCode`，订单可重新生成出库单；此时预占仍为「预占中」，与订单状态保持一致。

## 4. 校验与边界

| 场景 | 规则 |
| --- | --- |
| 新增 / 编辑 | 客户必须存在且启用；明细 ≥ 1 行、同 SKU 不重复、数量正整数、单价 > 0；可用库存（`quantity − frozen − reserved`）足够预占；编辑仅限已确认且未生成出库单 |
| 库存预占 | 下单即预占，同事务写 `reservedQuantity` 与占用台账；任一 SKU 不足整单回滚 |
| 生成出库单 | 仅已确认；未生成过出库单；所有 SKU 可用库位总量充足且「可用 + 本单预占」≥ 需求（不足整体拦截） |
| 出库确认回写 | 出库确认同事务回写订单为已完成、释放预占并生成应收，任一失败整体回滚 |
| 取消 | 仅已确认；已生成出库单禁止取消；同事务释放预占 |
| 删除 | 仅已确认；已生成出库单禁止删除；同事务释放预占并删除明细与占用台账 |
| 金额口径 | 明细先行取整，主单总额按明细合计再取整，保证总额与明细合计一致 |

## 5. 菜单、权限与日志

- 菜单：销售管理目录（`MENU_KEY.SALES = "sales"`）下「销售订单」，`MENU_KEY.SALES_ORDER = "sales-order"`；
- 权限：`sales-order`（查看）、`sales-order:add`（新增）、`sales-order:edit`（编辑）、`sales-order:outbound`（生成出库单）、`sales-order:cancel`（取消）、`sales-order:delete`（删除）；`sales-order:review` 为历史保留权限码，页面已不再使用；
- 日志 bizType「销售订单」（`SALES_ORDER_BIZ_TYPE`），operateType（`SALES_ORDER_OPERATE_TYPE`）：新增 / 编辑 / 生成出库单 / 取消订单 / 删除销售订单；生成出库单时另写出库侧日志（bizType「出库管理」，标注来源订单号）。

## 6. 共享函数

`src/models/sales-order/index.ts` 导出：

- `buildSalesOrderCode()`：生成未占用的销售订单号 `XS{unix}{序号}`；
- `allocateOutboundSlots(skuId, need)`：按 SKU 分配出库库位，依次消耗该 SKU 数量 > 0 的库位，跨库位拆行；可用总量不足返回空数组，由调用方拦截。**种子初始化与运行时生成出库单共用本函数**，保证库位分配口径一致；
- `RESERVATION_STATE`：预占状态枚举（预占中 / 已消耗 / 已释放）；
- `SalesOrderReservation`：库存预占台账结构（`orderId / orderCode / skuId / quantity / state / closedAt`）；
- `initSalesOrder(createdAt, status)`：销售订单种子初始化（含种子订单的预占写入）。

## 7. 种子数据

5 条订单覆盖四种业务状态（`initSalesOrder`，在事务 `[salesOrders, salesOrderItems, salesOrderReservations, outbounds, outboundItems, customers, inventories, shelfSlots]` 内执行）：

| 订单 | 状态 | 客户 | 说明 |
| --- | --- | --- | --- |
| C | 已确认 | 天猫超市 | 1 台，¥5999，已预占 1 台，可演示生成出库单 / 取消（释放预占） |
| D | 已取消 | 天猫超市 | 2 台，¥11998，下单后撤单，演示「取消不占用可用库存」 |
| E | 已确认 | 苏宁易购 | 2 台，¥11998，已预占 2 台，可直接演示「生成出库单」 |
| B | 已生成出库 | 京东自营旗舰店 | 1 台，¥5999，已生成一张待出库销售单（库位自动分配）且预占 1 台，可演示出库确认 → 释放预占 → 订单完成 → 生成应收 |
| A | 已完成 | 京东自营旗舰店 | 关联 `initOutbound` 生成的已出库销售单，回写 `salesOrderId / salesOrderCode`，已对应一张应收单，演示完整闭环 |

> 种子预占合计 4 台（C 1 + E 2 + B 1），故重置库后库存台账显示「当前库存 45 / 可用 41 / 预占 4」。

> ⚠️ Dexie 事务范围铁律：`initSalesOrder` 事务内访问了 `customers`、`inventories`、`shelfSlots`、`salesOrderReservations`，这些表**必须**声明在事务表范围数组中，否则会抛 `objectStore not found` 导致整个事务回滚、订单表为空。后续在该事务内新增表访问时，必须同步把表加入声明数组。

## 8. 验收

1. 重置库后「销售订单」可见 5 条种子订单，覆盖已确认 / 已取消 / 已确认 / 已生成出库 / 已完成，库存台账显示预占 4 台、可用 41 台；
2. 新建订单：只能选启用客户，选 SKU 自动带出售价并算额，同 SKU 重复 / 数量非正整数 / 单价 ≤ 0 被拦截；
3. 下单预占：新建订单后订单直接为「已确认」，库存页「预占数量」增加、可用库存减少；需求超过可用库存时整单被拦截并提示冻结量与预占量；
4. 取消 / 删除：已确认订单取消或删除后预占释放，库存页预占数量回落，可用库存恢复；
5. 生成出库单：已确认订单可生成，库存不足时整体拦截（自身预占不会挡住自己）；生成后订单变「已生成出库」，出库列表「来源订单」列展示订单号，订单不可再编辑 / 取消；
6. 出库确认：确认带 `salesOrderId` 的出库单后，订单回写为「已完成」，预占转「已消耗」并回滚 `reservedQuantity`，同时自动生成一张应收单（金额 = 订单总额，客户 = 订单客户）；
7. 详情弹窗：展示订单信息、商品明细、关联出库单（单号 + 状态）、关联应收单（应收金额 / 已核销 / 状态）；
8. 已生成出库 / 已完成 / 已取消订单仅可查看详情；已生成出库单的订单取消 / 删除被拦截；
9. 列表支持按当前筛选结果导出 Excel（订单号 / 客户 / 金额 / 日期 / 状态 / 出库单号）。
