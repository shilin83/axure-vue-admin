# 盘点管理 规格文档

> 模块：仓储物流 → 盘点管理
> 目录：`src/views/stocktake`（MPA 入口 `stocktake`）

## 1. 目标

按货架生成库位级盘点单：账面快照 → 录入实盘数 → 提交审核 → 审核通过后按实盘数回写库位与库存，差异必须填写原因。

## 2. 数据模型

### 2.1 `stocktakes` 盘点单（新建）

```ts
interface Stocktake extends BaseModel {
	code: string; // 盘点单号 PD{unix}{序号}
	shelfId: number;
	shelfCode: string; // 货架编码快照
	shelfName: string; // 货架名称快照
	state: StocktakeState; // 待盘点 | 待审核 | 已审核
	lineCount: number; // 盘点库位数
	diffCount: number; // 差异库位数
	diffQuantity: number; // 差异数量合计（实盘 - 账面，可为负）
	operatorId: number;
	operatorName: string;
	auditedAt?: Date;
	auditorId?: number;
	auditorName?: string;
	remark: string;
}
```

索引：`++id, &code, shelfId, state`

### 2.2 `stocktakeItems` 盘点明细（新建）

```ts
interface StocktakeItem extends BaseModel {
	stocktakeId: number;
	shelfId: number;
	shelfCode: string;
	slotId: number;
	slotCode: string;
	slotLayer: number;
	slotColumn: number;
	goodsId?: number;
	skuId?: number;
	name?: string;
	spec?: string;
	unit?: UnitName;
	bookQuantity: number; // 账面数量（库位当前数量）
	actualQuantity: number; // 实盘数量
	diff: number; // 实盘 - 账面
	reason: string; // 差异原因
}
```

索引：`++id, stocktakeId, slotId, skuId`

### 2.3 枚举

`STOCKTAKE_STATE = ["待盘点", "待审核", "已审核"]`

## 3. 页面 `src/views/stocktake`

| 文件 | 职责 |
| --- | --- |
| `index.html` / `main.ts` | MPA 入口 |
| `components/App.vue` | 订阅盘点单、盘点明细、货架、库位、库存 |
| `components/List.vue` | 汇总卡片 + 盘点单列表 |
| `components/Write.vue` | 新建盘点（选货架生成快照） |
| `components/Check.vue` | 录入实盘（表格内编辑实盘数与差异原因）+ 提交审核 |
| `components/Detail.vue` | 盘点单详情（账面 / 实盘 / 差异） |
| `components/helpers/index.ts` | 列配置、初始值、单号生成、建单/保存/提交/审核、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 3.1 汇总卡片

盘点单总数、待盘点/待审核单数、差异库位数、差异数量合计。

### 3.2 盘点单列表

列：盘点单号、货架、状态、盘点库位数、差异库位数、差异数量、制单人、审核人、审核时间、创建时间、操作。

- 关键字检索：单号 / 货架编码 / 货架名称；
- 筛选：状态；
- 操作：详情、录入盘点（待盘点，`stocktake:add`）、提交审核（待盘点，`stocktake:add`）、审核通过（待审核，`stocktake:audit`）。

### 3.3 新建盘点

- 选择货架（仅启用货架），展示该货架全部已占用库位数量；
- 生成快照：该货架所有 `quantity > 0` 的库位生成明细，`bookQuantity = slot.quantity`，`actualQuantity = bookQuantity`；
- 无已占用库位时提示「该货架暂无在库商品，无需盘点」；
- 同一货架存在未完成（待盘点 / 待审核）盘点单时拦截，避免重复盘点。

### 3.4 录入实盘

- 表格逐行编辑实盘数量（非负整数）与差异原因；
- 实盘数量默认等于账面数量；输入不同即产生差异，差异行原因必填；
- 保存：重算 `diff = actual - book`、`diffCount`、`diffQuantity`，状态保持「待盘点」；
- 提交审核：先保存校验，再置为「待审核」；
- 「待审核」状态下可退回重盘（状态回到待盘点，`stocktake:audit` 权限）：同一事务内按货架**当前**`quantity > 0` 的库位重建明细快照（`bookQuantity = actualQuantity = slot.quantity`、`diff = 0`、原因清空），否则账面数量停留在旧值会让审核时「`slot.quantity` 等于 `bookQuantity`」永远不成立，盘点单与该货架一起卡死；货架已无在库商品时无可盘内容，单据直接置「已审核」结案以释放货架。

### 3.5 审核通过

在同一事务内：

1. 校验单据为「待审核」且无未填原因的差异；
2. 逐行校验账面快照仍然成立：库位存在且启用、`slot.skuId` 与明细一致、`slot.quantity` 等于 `bookQuantity`，否则提示「盘点期间库存已变动，请退回重盘」；
3. 逐行按实盘数量覆盖库位：`actualQuantity > 0` 时写入数量（库位 SKU 快照保持），`actualQuantity = 0` 时清空库位 SKU 与数量；
4. 按 SKU 汇总差异调整 `inventories.quantity`（同一 SKU 多库位差异累加），盘盈累加 `totalInbound`、盘亏累加 `totalOutbound`，库存不得为负，为负时拦截；
5. 生成差异凭证：盘亏行（`diff < 0`）生成 1 张「已出库」的报损出库单（`CK{unix}{序号}`，对象「盘点盘亏 · 盘点单号」）；盘盈行（`diff > 0`）生成 1 张「已入库」的其他入库单（`RK{unix}{序号}`，备注「盘点单 {单号} 审核自动生成」），两者均按行写入库位级明细（`outboundItems` / `stockIns`，携带 `slotId`、`slotCode` 与差异绝对值）；
6. 单据置为「已审核」，写入审核人与审核时间；
7. 写操作日志（bizType「盘点管理」，operateType「审核通过」），差异明细以 `diffRecord` 记录。

## 4. 校验与边界

| 场景 | 规则 |
| --- | --- |
| 新建盘点 | 货架必选且启用；货架存在未完成盘点单时拦截；无占用量提示 |
| 录入 | 实盘数量为非负整数；差异行必须填原因 |
| 审核 | 仅「待审核」；差异原因齐全；调整后库存不得为负 |
| 已审核 | 只读，不可再次审核或修改 |
| 一致性 | 审核调整在同一事务内更新库位、库存、盘点单据与自动生成的入库/出库单 |
| 单据闭环 | 盘亏必生成报损出库单、盘盈必生成其他入库单，保证「累计入库 = 已入库入库单合计」「累计出库 = 已出库出库单合计」 |

## 5. 菜单、权限与日志

- 菜单：仓储物流（id 11）下「盘点管理」，`MENU_KEY.STOCKTAKE = "stocktake"`；
- 权限：`stocktake`（页面）、`stocktake:add`（新建/录入/提交）、`stocktake:audit`（审核/退回）；
- 日志 bizType「盘点管理」，operateType：新增盘点单 / 录入盘点 / 提交审核 / 审核通过 / 退回重盘。

## 6. 种子数据

- 1 张待审核盘点单：货架 A，明细 A-1-1 账面 25 / 实盘 25、A-1-2 账面 20 / 实盘 18（盘亏 2，原因「搬运破损」）；
- 审核后预期：A-1-2 变为 18，库存 45 → 43，货架占用与库存管理「所在库位」同步。

## 7. 验收

1. 重置库后「盘点管理」可见 1 张待审核盘点单，差异数量 -2；
2. 新建盘点选货架 A 时，因存在未完成单据被拦截；选其他货架时提示暂无在库商品；
3. 录入实盘修改数量后差异与原因校验生效；
4. 审核通过后库位 A-1-2 数量变 18、库存变 43，操作日志出现「审核通过」，并自动生成 1 张「已出库」的报损出库单（盘亏 2）；
5. 将某行实盘改为大于账面（盘盈）后提交审核：自动生成 1 张「已入库」的其他入库单，入库明细带库位与盘盈数量，库存 `quantity`、`totalInbound` 同步增加，`quantity = totalInbound − totalOutbound` 成立；
6. 已审核单据只读。
