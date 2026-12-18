# 出库管理 规格文档

> 模块：仓储物流 → 出库管理
> 目录：`src/views/outbound`（MPA 入口 `outbound`）

## 1. 目标

新增出库单据：支持销售出库、领用出库、报损出库，明细精确到库位，确认出库后同时扣减库位数量与平台库存。

## 2. 数据模型

### 2.1 `outbounds` 出库单（新建）

```ts
interface Outbound extends BaseModel {
	code: string; // 出库单号 CK{unix}{序号}
	type: OutboundType; // 销售出库 | 领用出库 | 报损出库
	state: OutboundState; // 待出库 | 已出库
	target: string; // 销售出库=客户名称；领用出库=领用部门；报损出库=报损说明
	totalAmount: number; // 出库总金额 = ∑明细金额；销售出库作为应收金额来源，领用/报损为 0
	outboundAt?: Date; // 确认出库时间
	operatorId: number;
	operatorName: string;
	remark: string;
}
```

索引：`++id, &code, state, type`

### 2.2 `outboundItems` 出库明细（新建）

```ts
interface OutboundItem extends BaseModel {
	outboundId: number;
	goodsId: number;
	skuId: number;
	name: string;
	spec: string;
	unit: UnitName;
	quantity: number;
	price: number; // 销售单价（元）：销售出库必填且 > 0，领用/报损为 0
	amount: number; // 明细金额 = roundAmount(quantity × price)
	slotId: number; // 出库库位
	slotCode: string;
}
```

索引：`++id, outboundId, skuId, slotId`

### 2.3 枚举与库存字段

- `OUTBOUND_TYPE = ["销售出库", "领用出库", "报损出库"]`
- `OUTBOUND_STATE = ["待出库", "已出库"]`
- `inventories` 新增 `totalOutbound: number`（累计出库）
- 出库校验按**可用库存** `availableQuantity = quantity - frozenQuantity - reservedQuantity`，冻结与预占部分均不参与出库与报损；来源销售订单的出库在比较时加回本单预占

## 3. 页面 `src/views/outbound`

| 文件 | 职责 |
| --- | --- |
| `index.html` / `main.ts` | MPA 入口 |
| `components/App.vue` | 订阅出库单、出库明细、库存、货架库位、商品、SKU |
| `components/List.vue` | 汇总卡片 + 出库单列表 |
| `components/Write.vue` | 新增/编辑出库单（单头 + 明细） |
| `components/Detail.vue` | 出库单详情 |
| `components/helpers/index.ts` | 列配置、初始值、单号生成、新增/编辑/删除/确认出库、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 3.1 汇总卡片

出库单总数、待出库单数、本月出库数量（已出库明细数量合计）、出库库位数（去重）。

### 3.2 出库单列表

列：出库单号、业务类型、状态、出库对象、商品行数、出库数量、出库金额、经办人、出库时间、创建时间、操作。

- 关键字检索：单号 / 出库对象 / 商品名称；
- 筛选：状态、业务类型；
- 操作：详情、确认出库（`outbound:confirm`）、编辑/删除（仅待出库，`outbound:add`）。

### 3.3 新增 / 编辑出库单

- 单头：业务类型（默认销售出库）、出库对象（必填，按类型提示客户名称 / 领用部门 / 报损说明）、备注；
- 明细：库位、SKU（由库位带出、只读）、可出库数量（只读）、本次出库数量、销售单价、金额（只读，=数量×单价）；
- 销售单价仅「销售出库」可填且必须大于 0（否则确认出库无法生成应收账款），领用/报损显示 `-` 并按 0 落库；
- 明细金额按 `roundAmount(数量 × 单价)` 计算，单头 `totalAmount` = ∑明细金额，实时展示「金额合计」；
- 库位下拉仅列出**有库存的已占用库位**，展示 `库位编码 · 商品 规格 · 可出 ${数量}${单位}`；
- 数量为正整数且不超过该库位当前数量；
- 明细 SKU 必须与库位实际存放的 SKU 一致，不一致时提示重新选择库位（防止扣错库位数量与库存台账）；
- 同一库位不允许重复行；
- 已出库单据不可编辑/删除；由销售订单生成的出库单不可编辑（避免改业务类型或出库对象导致订单完成却不挂应收、或应收客户与订单客户不一致），如需调整请删除后重新生成。

### 3.4 确认出库

在同一事务内：

1. 校验单据为「待出库」，明细非空；
2. 按 SKU 汇总明细数量，校验合计不超过可用库存（`quantity - frozenQuantity - reservedQuantity`，来源销售订单的出库加回本单预占）；
3. 校验明细数量不超过对应库位当前数量；
4. 扣减库位数量，扣到 0 时清空库位 SKU 快照（`skuId/goodsId/name/spec/unit` 置空）；
5. 扣减 `inventories`：`quantity -= 数量`、`totalOutbound += 数量`；来源销售订单同事务按实际出库量释放预占（`reservedQuantity -= min(本单预占, 出库量)`，台账置「已消耗」，部分释放时余量置「已释放」）；
6. 单据 `state` 改为「已出库」并写 `outboundAt`；
7. 「销售出库」按 `totalAmount` 同事务生成应收账款（`YS…`，客户取 `target`，幂等：同一出库单只生成一张），领用/报损不生成；
8. 写操作日志（bizType「出库管理」operateType「确认出库」；生成应收时另写 bizType「财务管理」operateType「生成应收账款」）。

> 事务内重读铁律：库位/台账在事务内重新读取，若库位已被删除或数量不足，直接回滚整单并提示刷新重试，不再静默跳过（静默跳过会造成库存已扣而库位未扣的账实不符）。编辑出库单同样在事务内重读状态与 `salesOrderId`，避免多标签页并发覆盖。

列表支持按当前筛选结果导出 Excel（出库单号 / 类型 / 状态 / 出库对象 / 金额 / 出库时间 / 操作人）。

## 4. 校验与边界

| 场景 | 规则 |
| --- | --- |
| 新增/编辑 | 出库对象必填；至少 1 行明细；数量为正整数且 ≤ 库位数量；同库位不重复；明细 SKU 与库位实际 SKU 一致；销售出库单价必须 > 0 |
| 确认出库 | 仅「待出库」；SKU 合计 ≤ 可用库存（`quantity - frozenQuantity - reservedQuantity`，来源销售订单加回本单预占）；明细数量 ≤ 库位数量；明细 SKU 与库位实际 SKU 一致 |
| 删除 | 仅「待出库」；同时删除明细；若出库单由销售订单生成，同事务把订单回滚为「已确认」并清空 `outboundId / outboundCode`（出库未确认，库位与库存未扣减，预占仍为「预占中」，无需回滚库存） |
| 一致性 | 确认出库在同一事务内更新单据、明细、库位、库存 |

## 5. 菜单、权限与日志

- 菜单：仓储物流（id 11）下「出库管理」，`MENU_KEY.OUTBOUND = "outbound"`；
- 权限：`outbound`、`outbound:add`、`outbound:confirm`；
- 日志 bizType「出库管理」，operateType：新增出库单 / 编辑出库单 / 删除出库单 / 确认出库。

## 6. 种子数据

- 1 张销售出库单（已出库，5 台，单价 5999，金额 29995，库位 A-1-2，生成时已扣减库存与库位：库存 50 → 45，A-1-2 25 → 20）；
- 1 张领用出库单（待出库，2 台，单价 0，库位 A-1-2），用于演示「确认出库」。

## 7. 验收

1. 重置库后「出库管理」可见 1 张已出库、1 张待出库单据；
2. 新增出库单：只能选有库存的库位，数量超过库位数量时被拦截；
3. 确认出库后：单据变已出库，库位与库存同步减少，操作日志出现「确认出库」；
4. 库位扣至 0 时，库存管理「所在库位」与货架网格显示为空闲；
5. 已出库单据无编辑/删除入口；
6. 销售出库确认后自动生成应收账款（金额 = ∑数量×单价，客户 = 出库对象），领用/报损确认后不生成应收；重复确认不会重复生成。
