# 采购申请 / 采购订单 / 履约交付 规格文档

> 模块：平台采购管理 → 采购申请、采购订单；供应商门户 → 我的订单
> 目录：`src/views/requisition`、`src/views/order`、`src/views/my-orders`

## 1. 背景与目标

采购员基于平台商品创建采购申请，经审核通过后按申请行供应商自动拆分为采购订单；供应商在门户确认订单并发货，平台登记收货、完成履约。履约数据自动计入供应商绩效的交付履约分，形成「申请 → 审核 → 订单 → 确认 → 发货 → 收货 → 完成 → 绩效」闭环。

本期不涉及库存入库、财务结算、退货与合同签署；收货仅记录数量，用于履约状态与绩效计算。

## 2. 角色与流程

- **采购员（平台员工）**：创建/编辑采购申请、审核申请、生成采购订单、登记收货、确认完成。
- **供应商（供应商门户账号）**：查看本供应商订单、确认/拒绝订单、填写物流信息发货。

```text
采购员：采购申请（商品行 + 建议供应商 + 期望到货日） → 待审核
      或：已定标询价单 → 生成采购申请（中标供应商/商品/单价已锁定） → 待审核
审核人：采购申请列表 → 审核 → 已通过 / 已驳回
采购员：已驳回申请 → 修改重提 → 回到待审核
采购员：已通过申请 → 生成采购订单 → 按供应商拆单 → 待确认
供应商：我的订单 → 确认 → 待发货 → 填写物流 → 已发货
采购员：采购订单 → 收货（登记实收数量）→ 已收货 → 完成 → 已完成
系统：绩效考核读取已完成订单，自动计算交付履约分
```

## 3. 状态机

### 3.1 采购申请

```text
待审核 ──通过──→ 已通过 ──生成采购订单──→ 已生成订单
   ├─驳回─→ 已驳回 ──修改重提──→ 待审核
   └─取消─→ 已取消                已通过 ──取消──→ 已取消
```

- 待审核：可编辑、可审核、可取消（撤回）；
- 已通过：只读，可生成采购订单、可取消（未生成订单时）；
- 已驳回：可编辑修改后重新提交审核，重提时清空上次审核痕迹（审核人/审核时间/驳回原因）并回到待审核；
- 已生成订单：只读，不可取消；当该申请下所有订单均取消/拒绝后由系统自动回退为「已通过」，可重新生成采购订单；
- 已取消：终态只读，不再可编辑/审核/生成订单。

### 3.2 采购订单

```text
待确认 ──供应商确认──→ 待发货 ──部分发货──→ 部分发货 ──继续发货/全部发齐──→ 已发货
   ├─平台编辑明细/期望到货日       └─平台取消──→ 已取消
   ├─平台取消──→ 已取消
   └─供应商拒绝──→ 已拒绝

已发货 / 部分发货 / 部分收货 ──平台按已发未收数量收货（未收齐）──→ 部分收货
部分收货 ──继续发货（不覆盖收货进度）/继续收货──→ 部分收货
部分收货 ──全部收齐或短收结案──→ 已收货 ──平台完成──→ 已完成
```

- 待确认：平台可编辑期望到货日、明细数量与单价，也可取消；供应商确认后价格与数量锁定；
- 待发货：平台可取消；已取消为终态只读，不参与后续履约；
- 部分发货：供应商已发但未发齐且平台尚未收货，可继续发货；平台可就已发数量收货；
- 已发货 / 部分发货 / 部分收货：均可登记收货，本批可收上限为「已发 − 已收」，未发数量不得提前入库；
- 部分收货：存在剩余可发数量时供应商可继续发货，发货后仍保持部分收货；全部收齐或勾选「剩余按短收结案」后流转为「已收货」；
- 已拒绝：终态，不参与绩效统计，可重新下单生成新的待确认订单；
- 已完成：记录 `completedAt`，参与绩效交付统计。

## 4. 数据模型

沿用 Dexie `db.version(1)`；表结构、索引或种子变更后必须「重置数据库」重建验证。

### 4.1 `requisitions` 采购申请

```ts
type RequisitionState = "待审核" | "已通过" | "已驳回" | "已生成订单" | "已取消";

interface Requisition extends BaseModel {
	code: string; // SQ{unix}
	title: string;
	applicantId: number;
	applicantName: string;
	expectDate: Date;
	state: RequisitionState;
	estimatedAmount: number; // Σ(数量 × 预估单价)
	remark: string;
	reviewerId?: number;
	reviewerName?: string;
	reviewedAt?: Date;
	rejectReason: string;
	orderCount: number; // 生成的采购订单数量
}
```

索引：`++id, &code, state, applicantId`

### 4.2 `requisitionItems` 采购申请明细

```ts
interface RequisitionItem extends BaseModel {
	requisitionId: number;
	supplierId: number;
	supplierName: string;
	goodsId: number;
	skuId: number;
	name: string; // 商品名称快照
	spec: string; // 规格快照
	unit: UnitName;
	quantity: number;
	price: number; // 预估单价（元）；询价来源行等于中标单价
	amount: number; // 数量 × 单价
	inquiryId?: number; // 来源询价单主键，仅询价定标生成的行有值
	inquiryCode?: string; // 来源询价单编码快照
	quoteId?: number; // 来源报价单主键
}
```

索引：`++id, requisitionId, supplierId, goodsId, skuId`

### 4.3 `purchaseOrders` 采购订单

```ts
type PurchaseOrderState = "待确认" | "待发货" | "已发货" | "已收货" | "已完成" | "已拒绝" | "部分收货" | "已取消" | "部分发货";

interface PurchaseOrder extends BaseModel {
	code: string; // CG{unix}{序号}
	requisitionId: number;
	requisitionCode: string; // 来源申请编码快照
	supplierId: number;
	supplierName: string;
	expectDate: Date;
	totalAmount: number;
	state: PurchaseOrderState;
	carrier: string; // 物流公司
	trackingNo: string; // 运单号
	estimatedArrival: Date | null;
	rejectReason: string;
	confirmedAt?: Date;
	shippedAt?: Date;
	receivedAt?: Date;
	completedAt?: Date;
}
```

索引：`++id, &code, requisitionId, supplierId, state`

### 4.4 `purchaseOrderItems` 采购订单明细

```ts
interface PurchaseOrderItem extends BaseModel {
	orderId: number;
	requisitionItemId: number;
	goodsId: number;
	skuId: number;
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number;
	price: number;
	amount: number;
	receivedQuantity: number; // 累计实收数量，初始 0
	shippedQuantity: number; // 累计已发数量，初始 0；限制发货与收货上限
}
```

索引：`++id, orderId, skuId`

### 4.5 `inventories` 平台库存

```ts
interface Inventory extends BaseModel {
	goodsId: number;
	skuId: number;
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number; // 当前库存
	totalInbound: number; // 累计入库
	totalOutbound: number; // 累计出库：销售/领用/报损/盘亏及到货退回等库存减少统一计入
	totalReturned: number; // 累计退货：仅作业务统计，不重复参与库存恒等式
}
```

索引：`++id, &skuId, goodsId`

### 4.6 `stockIns` 入库明细

```ts
interface StockIn extends BaseModel {
	code: string; // {入库单号}-{行号}
	inboundId: number; // 所属入库单
	orderId?: number;
	orderCode?: string;
	supplierId?: number;
	supplierName?: string;
	goodsId: number;
	skuId: number;
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number; // 该行实收数量
	slotId?: number; // 自动分配的库位
	slotCode?: string;
	receivedAt: Date;
	operatorId: number;
	operatorName: string;
}
```

索引：`++id, &code, orderId, skuId, inboundId`

### 4.7 `returnOrders` 采购退货单

```ts
interface ReturnOrder extends BaseModel {
	code: string; // TH{unix}{序号}
	orderId: number;
	orderCode: string;
	supplierId: number;
	supplierName: string;
	goodsId: number;
	skuId: number;
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number; // 短收差异或到货退回数量
	reason: string; // 差异/退回原因
	carrier?: string; // 到货退回物流公司
	trackingNo?: string; // 到货退货运单号
	outboundCode?: string; // 自动生成的报损出库单号
}
```

索引：`++id, &code, orderId, skuId`

### 4.8 `shipments` / `shipmentItems` 供应商发货批次

```ts
interface Shipment extends BaseModel {
	code: string; // FH{unix}{序号}
	orderId: number;
	orderCode: string;
	supplierId: number;
	supplierName: string;
	carrier: string;
	trackingNo: string;
	estimatedArrival: Date;
	shippedAt: Date;
}

interface ShipmentItem extends BaseModel {
	shipmentId: number;
	orderItemId: number;
	goodsId: number;
	skuId: number;
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number; // 本批该订单明细的发货数量
}
```

索引：`shipments = ++id, &code, orderId, supplierId`；`shipmentItems = ++id, shipmentId, skuId, orderItemId`。每次发货生成一个批次及本批明细，只累计订单明细 `shippedQuantity`，不直接增加平台库存；平台收货仍生成采购入库单并累加库存。

## 5. 采购申请页面 `src/views/requisition`

菜单：采购管理 → 采购申请（`MENU_KEY.REQUISITION = "requisition"`）。

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅申请、申请明细、供应商、商品、SKU |
| `components/List.vue` | 申请列表、状态/关键字筛选、审核、生成采购订单、详情 |
| `components/Write.vue` | 新增/编辑申请：基础信息 + 商品行 |
| `components/Detail.vue` | 申请详情与审核（通过 / 驳回） |
| `components/helpers/index.ts` | 列配置、初始值、编码、CRUD、审核、生成订单、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 5.1 列表

列：序号、申请编码、标题、申请人、期望到货日、商品行数、预估金额、状态、审核人、创建时间、备注。

操作（详情按钮随状态动态切换，与供应商审核一致）：

| 状态 | 操作 |
| --- | --- |
| 待审核 | **审核**（打开详情弹窗的审核模式，标题为「审核采购申请」，底部含通过/驳回）、编辑、**取消** |
| 已通过 | 详情、**生成采购订单**、**取消** |
| 已驳回 | 详情、**修改重提**（打开编辑弹窗，保存后回到待审核） |
| 已生成订单 | 详情 |
| 已取消 | 详情（只读） |

### 5.2 新增 / 编辑

- 标题必填；
- 期望到货日必填，不得早于当前日期；
- 备注选填；
- 商品行：
  - 建议供应商：仅「合作」供应商；
  - 平台商品：仅展示所选供应商经营品类（`supplier.categories`）下的商品；未选供应商时不可选择商品；
  - 切换供应商后，若已选商品不属于新供应商经营品类，自动清空商品、规格、单位与单价；
  - 平台商品 → SKU 联动，自动带出名称、规格、单位；
  - 数量为正整数，预估单价 > 0；
  - 同一 SKU 不允许重复；
  - 至少 1 行；
- 保存时写入 `estimatedAmount`、申请人信息，状态为「待审核」；
- 仅「待审核」与「已驳回」可编辑；已驳回保存后重置为「待审核」并清空 `reviewerId / reviewerName / reviewedAt / rejectReason`，日志记为「修改重提」；
- 申请与明细在同一事务内写入。

### 5.3 询价来源与锁定

询价定标生成的申请需保证「定标结果不可篡改」：

- 来源行判定：申请行存在 `inquiryId` 即为询价来源行；
- 前端锁定：来源行的建议供应商、平台商品、规格、单价禁用编辑，仅可调整申请数量；存在来源行时禁止追加手工行，且来源行不可删除；
- 提示：商品区顶部展示警示「供应商、商品、规格与单价已锁定，仅可调整数量」；
- 后端校验（新增与编辑都执行）：
  - 来源询价单存在且状态为「已定标」；
  - 行供应商等于 `inquiry.awardSupplierId`；
  - `goodsId + skuId` 存在于该询价单明细中；
  - 行 `quoteId` 等于中标供应商在该询价单下的报价单主键；
  - 行单价与对应报价明细 `unitPrice` 相差 ≤ 0.001；
- 任一校验不通过返回 400，并提示具体行号与原因；
- 手工采购（无 `inquiryId`）仍保留原有品类校验，来源列显示「手工采购」；
- 申请详情与编辑弹窗的商品表新增「来源询价」列，展示 `inquiryCode`。

### 5.4 审核

- 详情弹窗展示申请信息与商品行；
- 通过：状态改为「已通过」，记录审核人与审核时间；
- 驳回：输入驳回原因（必填），状态改为「已驳回」；
- 审核日志记录变更前后状态。

### 5.5 生成采购订单

- 仅「已通过」申请可操作；
- 按申请行的 `supplierId` 分组；
- 每个供应商生成一张采购订单，订单明细来自该供应商的申请行；
- 订单编码 `CG{unix}{序号}`，确保唯一；
- 订单状态「待确认」，期望到货日取申请期望到货日；
- 申请状态改为「已生成订单」，写入 `orderCount = 本次生成的订单数`；
- 主表与所有订单/明细在同一事务内写入；
- 若存在供应商为空的申请行，拦截并提示；
- 生成前复核供应商仍处于「合作」状态且未被删除；若该供应商已签合同，则至少一份合同在有效期内，否则拦截并提示先续签（未签合同的供应商放行）；
- 金额统一按 `calcItemAmount`（内部调用 `roundAmount`，保留两位小数）计算行小计，订单总额由行小计累加后再取整，避免浮点尾差；
- 日志：申请单「生成采购订单」，每张订单「生成订单」。

### 5.6 取消采购申请

- 仅「待审核」（撤回）与「已通过」（未生成订单）可取消；「已生成订单」存在下游采购单据、「已驳回」为终态，均不允许取消（后端校验拦截）；
- 列表操作列展示「取消」按钮（`v-perm="REQUISITION_EDIT"`，danger 样式，icon `mdi:cancel`），仅待审核 / 已通过行可见；
- 点击后二次确认（「确定取消采购申请「{code}」吗？取消后不可恢复。」），确认后状态置为「已取消」终态并写入日志；
- 已取消单据只读，操作列仅保留「详情」，状态标签配色为 `info`。

## 6. 采购订单页面 `src/views/order`

菜单：采购管理 → 采购订单（`MENU_KEY.ORDER = "order"`）。

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅采购订单、订单明细、供应商 |
| `components/List.vue` | 订单列表、状态/供应商/关键字筛选、详情、编辑、取消、收货、完成 |
| `components/Detail.vue` | 订单详情、商品明细、物流与状态时间线 |
| `components/Edit.vue` | 待确认订单编辑：期望到货日、明细数量与单价，实时重算总额 |
| `components/Receive.vue` | 收货弹窗，逐行按已发未收数量登记实收 |
| `components/helpers/index.ts` | 列配置、查询、编辑、取消、收货、完成、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 6.1 列表

列：订单编码、来源申请、供应商、商品行数、订单金额、期望到货日、状态、发货时间、收货时间。

操作：

| 状态 | 操作 |
| --- | --- |
| 待确认 | 详情、编辑、取消 |
| 待发货 | 详情、取消 |
| 已发货 / 部分发货 / 部分收货 | 详情、收货 |
| 已收货 | 详情、完成 |
| 已完成 / 已拒绝 / 已取消 | 详情 |

### 6.2 编辑与取消

- 仅「待确认」可编辑，弹窗可修改期望到货日、每行订单数量与采购单价，实时重算行小计和订单总额；数量须为正整数、单价须大于 0、SKU 不可重复；保存时覆盖式重建明细并清零已发/已收数量；
- 仅「待确认 / 待发货」可取消，二次确认后进入「已取消」终态并写日志，列表仅保留详情；
- **取消订单回退来源申请**：取消与回退在同一事务（`purchaseOrders + requisitions`）内完成；
  - 统计同一申请下除本单外「未取消且未拒绝」的有效订单数 `orderCount`；
  - `orderCount > 0` → 申请保持「已生成订单」，仅刷新订单数；
  - `orderCount = 0` → 申请回退为「已通过」，恢复「生成采购订单」操作，需求不会因订单取消而永久挂空；
  - 生成订单的幂等校验只统计「未取消且未拒绝」的订单，否则作废订单会让回退后的申请永久无法重新下单；
  - 供应商在门户拒绝订单时同样回退：事务内重算该申请的有效订单数，降为 0 则申请回到「已通过」并清零 `orderCount`，并写入「订单拒绝回退」日志；
  - 日志：申请单记录「订单取消回退」（变更前后状态与订单数），订单本身记录「取消订单」；
- 编辑与取消使用 `order:edit` 权限，超管自动放行。

### 6.3 收货（支持分批收货）

- 「已发货」「部分发货」与「部分收货」均可收货，支持供应商分批发货、平台按到货批次多次登记；
- 收货弹窗展示订单编码、供应商、最新批次物流公司、运单号、期望到货日与供应商预计到货日；预计到货日晚于期望到货日时提示「交付时效风险」；
- 展示每行：商品、规格、单位、订单数量、已收、本批接收输入框；本批默认等于已发未收（`shippedQuantity − receivedQuantity`），可下调做部分收货，未发数量不得提前收货；
- 本批数量为整数，范围 `0 ~ 已发未收数量`，前端与 helpers 双重校验；
- 当本批收完仍有剩余时，可勾选「剩余按短收结案」：剩余数量生成短收退货单并结案为「已收货」，此时必须填写「差异原因」（≤200 字）；不勾选则保持「部分收货」可再次收货；
- 本批数量全部为 0 且结案时，需二次确认（整单拒收结案）；既无本批收货又不结案属于空操作，直接拦截；
- 提交后在同一事务内：
  - 每行 `receivedQuantity` **累加**（已收 + 本批），避免分批收货覆盖前一批；
  - 订单状态：全部收齐或结案 →「已收货」，否则 →「部分收货」，记录 `receivedAt`；
  - 本批 `> 0` 时生成 **1 张**采购入库单（`inbounds`，已入库，`RK{unix}{序号}`），每个实收行生成一条 `stockIns` 明细（`code = {入库单号}-{行号}`）；
  - 明细自动分配库位：优先同 SKU 已有库位，其次该品类货架的空闲库位，无可用库位时 `slotId` 为空（不阻断入库）；有库位时同步累加库位数量；
  - 按 SKU 累加平台库存的 `quantity` 与 `totalInbound`；
  - 按供应商 + 商品名称/规格匹配 `supplierGoods` 并扣减可供库存（匹配不到时按规格匹配，仍未匹配则跳过，库存不为负）；
  - 仅勾选结案时，剩余未收数量（订单数量 − 已收 − 本批）按差额生成短收退货单（`TH{unix}{序号}`），记录差异原因；短收货物从未入库，不扣减库存；
- 数量差异（结案短收）会影响绩效数量准确率；
- 日志：订单「平台收货」，入库单「收货生成入库单」（bizType「入库管理」），每张退货单「生成退货单」（bizType「采购退货」）。

### 6.4 完成

- 仅「已收货」可完成；
- 状态改为「已完成」，记录 `completedAt`；
- 写入履约完成日志。

### 6.5 订单详情对账统计

订单详情弹窗在「订单信息」与「订单商品」之间展示整单对账汇总卡片，并在商品明细列追加行级对账列：

- 汇总卡片（4 项）：订单总量、已入库合计、已退货合计、剩余未收；
- 明细列（在「实收数量」后追加 4 列）：累计已入库、累计已退、剩余未收、差异率；
- 口径：按 SKU 聚合 `stockIns`（累计已入库 = Σ 入库明细数量）与 `returnOrders`（累计已退 = Σ 退货单数量，含短收差异 + 到货退回）；剩余未收 = 订单数量 − 累计已入库；差异率 = (累计已入库 − 订单数量) / 订单数量 × 100%，正值带 `+`；
- 数据由 `reconciliation`（按 SKU 聚合）与 `summary`（整单汇总）两个 computed 推导，随 `stockIns` / `returnOrders` 的 liveQuery 自动刷新。

### 6.6 库存管理页面 `src/views/inventory`

菜单：采购管理 → 库存管理（`MENU_KEY.INVENTORY = "inventory"`）。

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅平台库存、入库单、退货单 |
| `components/List.vue` | 汇总卡片、关键字检索、库存/入库单/退货单页签 |
| `components/helpers/index.ts` | 三类列配置（同时供日志字段映射复用） |
| `components/types/index.ts` | Props 与页签类型 |

- 页签：平台库存（商品名称、规格、单位、当前库存、累计入库、累计退货、更新时间）、入库单（单号、订单编码、供应商、商品、规格、单位、入库数量、入库时间、操作人）、退货单（单号、订单编码、供应商、商品、规格、单位、退货数量、差异原因、生成时间）；
- 关键字检索：库存按商品名称/规格，入库单按单号/订单编码/供应商/商品，退货单额外匹配差异原因；
- 顶部汇总：在库 SKU 数、当前库存、累计入库、累计退货；
- 页面只读，数据均由收货流程自动生成；
- 库存口径：`当前库存 = 累计入库 − 累计出库`；盘点盘亏审核与库位移出会自动生成「已出库」的报损出库单（出库对象分别是「盘点盘亏 · 盘点单号」「库位移出 · 货架名」），盘点盘盈审核会自动生成「已入库」的其他入库单，保证累计出库/累计入库与对应单据合计一致，不存在无凭证增减。

## 7. 我的订单 `src/views/my-orders`（供应商门户）

菜单：`SUPPLIER_MENU` 追加「我的订单」（`MENU_KEY.MY_ORDERS = "my-orders"`）。

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 按 `auth.supplierId` 订阅本供应商订单与明细；非供应商账号跳回登录页 |
| `components/List.vue` | 订单列表、状态筛选、确认/拒绝/发货入口 |
| `components/Detail.vue` | 订单详情、商品明细、物流信息 |
| `components/Ship.vue` | 分批发货弹窗：逐行展示订单数量/累计已发/本批发货，填写本批物流与预计到货日 |
| `components/helpers/index.ts` | 状态推导、确认、拒绝、发货、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 7.1 列表

数据范围：`purchaseOrders.supplierId = auth.supplierId`。

列：订单编码、来源申请、期望到货日、订单金额、状态、确认时间、发货时间。

操作：

| 状态 | 操作 |
| --- | --- |
| 待确认 | 详情、确认、拒绝 |
| 待发货 / 部分发货 | 详情、发货 |
| 部分收货 | 详情；仍有未发数量时可继续发货 |
| 已发货 / 已收货 / 已完成 / 已拒绝 / 已取消 | 详情 |

### 7.2 确认 / 拒绝

- 确认：二次确认后状态改为「待发货」，记录 `confirmedAt`；
- 拒绝：输入拒绝原因（必填），状态改为「已拒绝」，记录 `rejectReason`；
- 仅「待确认」可操作。

### 7.3 发货

- 「待发货 / 部分发货」以及仍有未发数量的「部分收货」可操作；每行本批数量为 `0 ~ 订单数量 − 累计已发` 的整数，至少一行大于 0；
- 每次提交生成一张 `shipments` 批次及对应 `shipmentItems`，累加订单明细 `shippedQuantity`，本批物流公司、运单号、预计到货日必填；订单主表记录最新一批物流与 `shippedAt`；
- 尚未收货时：全部发齐 →「已发货」，否则 →「部分发货」；已有收货时保持「部分收货」，后续发货不得覆盖平台收货进度；发货只产生批次，不直接增加平台库存。

## 8. 绩效联动

绩效考核的「交付履约」维度改为订单驱动：

```text
统计范围：supplierId 匹配、state = 已完成、receivedAt 落在考核周期
日期口径：统一按天比较

有承诺样本（estimatedArrival 非空）：
交付履约分 = round(50 × 按时收货率 + 20 × 承诺达成率 + 30 × 数量准确率)
无承诺样本：
交付履约分 = round(70 × 按时收货率 + 30 × 数量准确率)

按时收货率 = 按时订单数 / 已完成订单数，按时 = receivedAt ≤ expectDate
承诺达成率 = 承诺达成订单数 / 承诺到货订单数，达成 = receivedAt ≤ estimatedArrival
数量准确率 = min(1, Σ实收数量 / Σ订单数量)
履约异常扣分 = min(30, 5 × (拒单订单数 + 逾期未发货订单数))
```

- 周期内无已完成订单但有履约异常（拒单、超期望到货日未发货）时，交付履约分 = max(0, 80 − 履约异常扣分)；
- 周期内既无已完成订单也无履约异常时，保持人工输入（默认 80）；
- 绩效单新增快照字段：
  - `deliveryTotalCount`：周期内已完成订单数；
  - `deliveryOnTimeCount`：按时收货订单数；
  - `deliveryCommitTotalCount`：有预计到货日承诺的已完成订单数；
  - `deliveryCommitMetCount`：按预计到货日达成的订单数；
  - `deliveryRejectCount`：供应商拒单订单数；
  - `deliveryOverdueCount`：超期望到货日仍未发货的订单数；
  - `deliveryAccuracy`：数量准确率（小数）；
- 无邀约/无报价/无可比报价的客观维度按中性 60 分兜底；周期内完全无业务数据时不允许发起考核；
- 新增/重新考核保存时重新读取订单数据并计算；
- 绩效新增页在自动模式下禁用交付履约输入框，展示订单数、按时数、承诺达成、拒单、逾期未发货、数量准确率与自动得分；
- 绩效详情展示上述履约指标；
- 历史绩效记录没有订单数据时继续展示人工分。

## 9. 菜单、权限与常量

`src/constants/index.ts`：

- `MENU_KEY`：新增 `REQUISITION = "requisition"`、`ORDER = "order"`、`INVENTORY = "inventory"`、`MY_ORDERS = "my-orders"`；
- `MENU_PATH`：新增「采购申请」「采购订单」「库存管理」「我的订单」；
- `SUPPLIER_MENU`：追加「我的订单」（id 3，icon `mdi:clipboard-text-outline`）；
- `REQUISITION_INFO.STATE = ["待审核", "已通过", "已驳回", "已生成订单", "已取消"]`（末尾追加「已取消」，保持既有索引 [0]-[3] 不变）；
- `ORDER_INFO.STATE = ["待确认", "待发货", "已发货", "已收货", "已完成", "已拒绝", "部分收货", "已取消", "部分发货"]`（仅在末尾追加，保持既有索引不变）；
- `BUTTON_ATTR`：新增 `ORDER`（生成采购订单）、`SHIP`（发货）、`RECEIVE`（收货）、`COMPLETE`（完成）；
- `PERMISSION_CODE`：新增 `REQUISITION`、`REQUISITION_ADD`、`REQUISITION_EDIT`、`REQUISITION_REVIEW`、`REQUISITION_ORDER`、`ORDER`、`ORDER_RECEIVE`、`ORDER_EDIT`、`INVENTORY`。

菜单种子 `src/models/menu/index.ts`：

| 菜单 | id | parentId | icon |
| --- | --- | --- | --- |
| 采购申请 | 15 | 8 | `flagpack:ch` |
| 采购订单 | 16 | 8 | `flagpack:jp` |
| 库存管理 | 17 | 8 | `flagpack:de` |

权限种子 `src/models/permission/index.ts`：

| 权限 | parentId | 名称 |
| --- | --- | --- |
| `requisition` | 0 | 采购申请 |
| `requisition:add` | 采购申请主键 | 新增申请 |
| `requisition:edit` | 采购申请主键 | 编辑申请 |
| `requisition:review` | 采购申请主键 | 审核申请 |
| `requisition:order` | 采购申请主键 | 生成采购订单 |
| `order` | 0 | 采购订单 |
| `order:receive` | 采购订单主键 | 订单收货 |
| `order:edit` | 采购订单主键 | 编辑/取消订单 |
| `inventory` | 0 | 库存管理 |

按钮权限：

- 新增/编辑：`requisition:add` / `requisition:edit`；
- 审核：`requisition:review`；
- 生成采购订单：`requisition:order`；
- 收货/完成：`order:receive`；
- 编辑/取消订单：`order:edit`；
- 库存管理为只读台账，仅配置页面权限 `inventory`。

## 10. 种子数据

`initDexie()` 在绩效事务后追加采购事务：

| 数据 | 数量 | 说明 |
| --- | --- | --- |
| 采购申请 | 7 | 1 条待审核、1 条已通过、1 条已驳回、4 条已生成订单（其中 1 条订单被供应商拒绝，用于演示重新下单） |
| 申请明细 | 9 | 待审核 2 行、已通过 2 行、已驳回 1 行、4 条已生成订单各 1 行 |
| 采购订单 | 4 | 待确认、已发货、已完成、已拒绝各 1 张 |
| 订单明细 | 4 | 与订单一一对应；待确认与已拒绝已发 0，其余按种子发货数量初始化 `shippedQuantity` |
| 发货批次 / 批次明细 | 2 / 2 | 已发货与已完成订单各初始化一整单批次及明细 |
| 平台库存 | 1 | 基于已完成订单的实际入库与出库种子生成，遵循「当前库存 = 累计入库 − 累计出库」 |
| 采购入库单 | 1 | 对应已完成订单的入库记录 |
| 采购退货单 | 2 | 已完成订单的短收差异 1 张（待处理，货未入库）与到货退回 1 张（待处理，2 台，确认后生成报损出库并红字冲销应付） |

- 全部归属首个合作供应商（苹果电脑贸易（上海）有限公司）；
- 种子申请均为手工采购（无 `inquiryId`），用于区分手工与询价来源两条路径；
- 已完成订单的 `receivedAt` 落在当前月、按时且数量准确，用于演示绩效自动交付分；
- 已发货订单包含物流公司与运单号；
- 申请与订单使用平台 `goods + skus` 快照。

## 11. 校验与边界

| 场景 | 规则 |
| --- | --- |
| 新增申请 | 标题必填、期望到货日不早于当前、至少 1 行、供应商必选且为合作状态、商品必须属于供应商经营品类、商品/SKU 必选、数量正整数、单价 > 0、SKU 不重复 |
| 供应商品类 | 前端按 `supplier.categories` 过滤商品；保存时后端再次校验，不匹配直接拒绝 |
| 询价来源行 | 必须来自已定标询价、供应商为中标供应商、商品规格在询价明细内、报价属于中标供应商且单价等于中标单价，否则 400 |
| 编辑申请 | 仅待审核、已驳回可编辑；已驳回保存后回到待审核 |
| 审核 | 仅待审核可审核；驳回原因必填 |
| 生成订单 | 仅已通过可生成；申请行供应商不能为空；同供应商拆单 |
| 取消申请 | 仅待审核、已通过可取消；已生成订单（下游单据）与已驳回（终态）不可取消；二次确认后终态只读 |
| 编辑/取消订单 | 仅待确认可编辑，数量正整数、单价 > 0、SKU 不重复；待确认/待发货可取消，已取消终态只读 |
| 供应商确认/拒绝 | 仅待确认可操作；拒绝原因必填 |
| 发货 | 待发货/部分发货及仍有未发数量的部分收货可操作；本批数量不超过剩余可发；物流公司、运单号、预计到货日必填；生成批次与明细并累加已发 |
| 收货 | 已发货/部分发货/部分收货可操作；本批数量 0~已发未收整数；勾选结案且有剩余时差异原因必填且 ≤200 字；本批全 0 且结案需二次确认；实收数量累加不覆盖 |
| 入库 | 本批 > 0 生成入库单并累加库存；供应商可供库存同步扣减且不为负 |
| 退货 | 勾选结案时，剩余未收数量按差额生成短收退货单并记录差异原因；到货退回可在退货管理页登记 |
| 完成 | 仅已收货可操作 |
| 数据隔离 | 供应商只能查看和操作本供应商订单 |

## 12. 操作日志

| 操作 | bizType | operateType | bizId |
| --- | --- | --- | --- |
| 新增申请 | 采购申请 | 新增申请 | 申请主键 |
| 编辑申请 | 采购申请 | 编辑申请 | 申请主键 |
| 修改重提 | 采购申请 | 修改重提 | 申请主键 |
| 审核通过 | 采购申请 | 审核通过 | 申请主键 |
| 审核驳回 | 采购申请 | 审核驳回 | 申请主键 |
| 生成采购订单 | 采购申请 | 生成采购订单 | 申请主键 |
| 取消申请 | 采购申请 | 取消申请 | 申请主键 |
| 生成采购申请（询价来源） | 询价管理 | 生成采购申请 | 询价单主键 |
| 生成订单 | 采购订单 | 生成订单 | 订单主键 |
| 供应商确认 | 采购订单 | 供应商确认 | 订单主键 |
| 供应商拒绝 | 采购订单 | 供应商拒绝 | 订单主键 |
| 编辑订单 | 采购订单 | 编辑订单 | 订单主键 |
| 取消订单 | 采购订单 | 取消订单 | 订单主键 |
| 供应商发货 | 采购订单 | 供应商发货 | 订单主键 |
| 平台收货 | 采购订单 | 平台收货 | 订单主键 |
| 生成入库单 | 采购入库 | 生成入库单 | 入库单主键 |
| 生成退货单 | 采购退货 | 生成退货单 | 退货单主键 |
| 履约完成 | 采购订单 | 履约完成 | 订单主键 |

日志写入失败仅打印错误，不影响主流程。

## 13. 文件清单

新增：

- `src/models/requisition/index.ts`
- `src/models/purchase-order/index.ts`
- `src/models/shipment/index.ts`
- `src/models/inventory/index.ts`
- `src/views/requisition/{index.html,main.ts,components/{App,List,Write,Detail}.vue,components/helpers/index.ts,components/types/index.ts,spec.md}`
- `src/views/order/{index.html,main.ts,components/{App,List,Detail,Edit,Receive}.vue,components/helpers/index.ts,components/types/index.ts}`
- `src/views/inventory/{index.html,main.ts,components/{App,List}.vue,components/helpers/index.ts,components/types/index.ts}`
- `src/views/my-orders/{index.html,main.ts,components/{App,List,Detail,Ship}.vue,components/helpers/index.ts,components/types/index.ts}`

修改：

- `src/models/index.ts`（七张表、索引、初始化事务）
- `src/models/menu/index.ts`（采购申请、采购订单、库存管理菜单）
- `src/models/permission/index.ts`（申请、订单与库存权限）
- `src/constants/index.ts`（菜单键、路径、状态、按钮、权限码、供应商菜单）
- `src/models/performance/index.ts`（履约快照字段）
- `src/views/performance/components/helpers/index.ts`（订单统计与交付分）
- `src/views/performance/components/Write.vue`（自动交付分）
- `src/views/performance/components/Detail.vue`（履约指标）
- `src/views/performance/spec.md`（履约联动说明）
- `src/views/log/components/helpers/index.ts`（申请/订单/入库/退货日志字段映射）
- `README.md`（功能矩阵、表结构、模块说明、流程、权限、种子）

## 14. 验收标准

1. 重置数据库后，「采购申请」列表展示 7 条种子申请，状态覆盖待审核/已通过/已驳回/已生成订单；
2. 新建申请：商品行供应商、商品、SKU 联动，保存后为待审核；
3. 审核通过后状态为已通过；驳回必须填写原因；
4. 已通过申请点「生成采购订单」，按供应商生成 1~N 张订单，申请状态变为已生成订单；
5. 供应商登录「我的订单」可确认/拒绝、发货，平台可收货并完成；
6. 收货数量可小于订单数量，差异原因必填，完成后绩效交付分按按时率与数量准确率自动计算；
7. 收货后「库存管理」可见对应入库单与库存增量，存在差异时可见退货单；
8. 无已完成订单的周期，绩效交付分仍可人工输入；
9. 申请、订单、入库、退货、绩效日志可见；
10. 已定标询价单生成采购申请后，申请行显示来源询价，供应商/商品/规格/单价禁用、仅数量可改；改价或换供应商会被后端拒绝；
11. `vue-tsc --noEmit` 通过；
12. 待审核 / 已通过申请点「取消」→ 二次确认 → 状态变「已取消」，操作列仅余「详情」；已生成订单 / 已驳回行无「取消」按钮；
13. 订单详情展示对账汇总卡片与行级对账列（累计已入库 / 累计已退 / 剩余未收 / 差异率），与入库、退货记录自洽；
14. 待确认订单修改期望到货日、数量与单价后总额正确重算；待确认/待发货取消后进入已取消，操作仅余详情；
15. 供应商分 20 + 40 两批发货时生成独立批次与明细，累计已发 20 → 60；首批后订单为部分发货，已收货后继续发货保持部分收货且发齐后隐藏发货入口；
16. 平台本批收货默认及上限均为已发未收，首批收 20、后续收 40 后订单为已收货，并分别生成入库单与库存增量；
17. 到货退回确认必须填写物流，自动生成已出库的报损出库单及库位级明细；库存减少计入累计出库，`quantity = totalInbound − totalOutbound` 始终成立。
