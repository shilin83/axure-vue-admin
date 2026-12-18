# 询价 / 报价闭环 规格文档

> 模块：平台采购管理 → 询价管理；供应商门户 → 我的报价
> 目录：`src/views/inquiry`、`src/views/my-quotes`

## 1. 背景与目标

采购方需要向多家合作供应商发起询价（RFQ），供应商在门户内报价，采购方横向比价后采纳一家完成定标，形成「询价 → 报价 → 比价 → 定标」的完整闭环。

本期范围为原型可演示闭环：不生成采购订单，不涉及合同签署与结算。

## 2. 角色与流程

- **采购员（平台员工）**：创建询价单、维护商品行、查看报价、比价定标、取消询价。
- **供应商（供应商门户账号）**：查看被邀约的询价单、提交/修改报价、查看中标结果。

```text
采购员：新建询价单（邀约合作供应商 + 商品行 + 截止时间） → 待报价
供应商：我的报价 → 填写单价/供货周期 → 提交报价
采购员：询价管理 → 比价（多家报价横向对比） → 采纳一家 → 已定标
采购员：已定标 → 生成采购申请（锁定中标供应商与中标单价） → 待审核
供应商：我的报价 → 中标 / 未中标
```

## 3. 数据模型

沿用 Dexie `db.version(1)`，新增四张表；表结构变更后需「重置数据库」重新初始化。

### 3.1 `inquiries` 询价单

```ts
type InquiryState = "待报价" | "已定标" | "已取消";

interface Inquiry extends BaseModel {
	code: string; // 询价单编码，XJ{unix}
	title: string; // 询价标题
	supplierIds: number[]; // 邀约供应商主键（仅「合作」状态）
	deadline: Date; // 报价截止时间
	state: InquiryState; // 状态
	awardSupplierId?: number; // 中标供应商
	awardAmount?: number; // 中标总额（元）
	cancelReason?: string; // 取消原因：人工取消 / 报价截止自动关闭
	closedAt?: Date; // 关闭时间
	remark: string; // 备注
}
```

索引：`++id, &code, state, *supplierIds`

### 3.2 `inquiryItems` 询价明细

```ts
interface InquiryItem extends BaseModel {
	inquiryId: number;
	goodsId: number; // 平台商品 SPU
	skuId: number; // 平台商品 SKU
	name: string; // 商品名称快照
	spec: string; // 规格快照
	unit: UnitName; // 单位快照
	quantity: number; // 询价数量
	expectDate: Date | null; // 期望到货日
}
```

索引：`++id, inquiryId`

### 3.3 `quotes` 报价单

```ts
interface Quote extends BaseModel {
	inquiryId: number;
	supplierId: number;
	totalAmount: number; // 报价总额 = Σ(单价 × 询价数量)
	quotedAt: Date; // 首次报价时间
}
```

索引：`++id, inquiryId, supplierId, &[inquiryId+supplierId]`

### 3.4 `quoteItems` 报价明细

```ts
interface QuoteItem extends BaseModel {
	quoteId: number;
	inquiryItemId: number;
	unitPrice: number; // 含税单价（元）
	leadTime: number; // 供货周期（天）
	remark: string;
}
```

索引：`++id, quoteId, inquiryItemId`

### 3.5 状态机

```text
新建 → 待报价 ──平台采纳某家报价──→ 已定标
        ├──────平台取消──────────→ 已取消
        └──报价截止自动关单──────→ 已取消
```

- 待报价且尚未收到任何报价：可编辑、可取消、未过截止时间可定标；
- 待报价且已有报价：锁定商品行，仅可取消或定标；
- 待报价且已过 `deadline`：进入列表页时由 `closeExpiredInquiries` 自动置为已取消，并写 `cancelReason = "报价截止自动关闭"`、`closedAt`；列表状态列额外展示「已过期」Tag；
- 已定标 / 已取消：终态，只读。

供应商侧状态由数据推导，不额外存储：

```text
询价单已取消                          → 已取消
已定标 且 awardSupplierId = 自己       → 中标
已定标 且 awardSupplierId ≠ 自己       → 未中标
存在本供应商 quote                    → 已报价
其余                                  → 待报价
```

## 4. 平台侧「询价管理」`src/views/inquiry`

菜单：采购管理 → 询价管理（`MENU_KEY.INQUIRY = "inquiry"`），入口 `index.html` + `main.ts`，页面使用 `Layout :active="MENU_KEY.INQUIRY"`。

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | `liveQuery` 订阅 `inquiries`、`inquiryItems`、`quotes`、`quoteItems`、`suppliers` |
| `components/List.vue` | 询价单列表、关键字筛选、操作列 |
| `components/Write.vue` | 新增/编辑询价单（基础信息 + 商品行） |
| `components/Compare.vue` | 询价详情 / 比价 / 定标弹窗 |
| `components/helpers/index.ts` | 列配置、初始值、CRUD、取消、定标、比价汇总、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 4.1 列表

列：序号、编码、标题、邀约供应商（名称以「、」拼接）、报价进度（`已报 n / 邀约 m`）、报价截止时间、状态（Tag 着色，自动关闭单追加「已过期」Tag）、备注。

操作列按状态动态渲染：

| 状态 | 操作 |
| --- | --- |
| 待报价 + 已有报价 | 「比价」、「编辑」置灰、「取消」 |
| 待报价 + 无报价 | 「详情」、「编辑」、「取消」 |
| 已定标 | 「详情」、「生成采购申请」 |
| 已取消 | 「详情」只读 |

### 4.2 新增 / 编辑

基础字段：

- 标题：必填；
- 报价截止时间：`ElDatePicker`，必填且不得早于当前时间；
- 邀约供应商：多选，选项仅「合作」状态供应商，必选至少 1 家；
- 备注：选填。

商品行可编辑表格：

- 选择平台商品（SPU 下拉）→ 规格下拉联动该商品的 SKU → 自动带出单位；
- 手填询价数量（正整数）、期望到货日（选填）；
- 行可增删，至少保留 1 行；同一 SKU 不允许重复；
- 保存时主表与明细在同一事务内写入，编码自动生成 `XJ{unix}`，冲突时追加序号；
- 已产生报价后禁止编辑（提交时二次校验并提示）。

### 4.3 比价与定标

- 上方：询价基础信息 + 商品明细表（名称/规格/单位/数量/期望到货日）；
- 中部：报价汇总表，每家一行：供应商、报价总额、报价时间、「采纳」按钮；
- 下方：比价明细矩阵，行 = 询价明细，列 = 各供应商「单价 / 交期 / 小计」；
- 采纳：确认框二次确认 → 写入 `awardSupplierId`、`awardAmount`、`state = 已定标`；
- 定标前校验 `deadline` 未过期，过期询价即使仍为「待报价」（如页面停留过久未触发自动关单）也直接拒绝；比价弹窗对过期单不再展示采纳按钮，改为「已截止」标记；
- 详情头部展示取消原因与关闭时间（自动关闭与人工取消均可追溯）；
- 定标前校验中标供应商在 `supplierIds` 邀约范围内，未受邀供应商即使存在报价也不能定标（防止构造数据绕过比价）；
- 已定标：高亮中标供应商与中标总额，全部只读；
- 无报价：提示「暂无报价，等待供应商提交」。

### 4.4 生成采购申请

已定标询价单可将中标结果直接下推为采购申请，确保「定标」具备执行约束：

- 确认框提示中标供应商，明确「生成后供应商、商品与单价不可修改」；
- 申请行取中标报价明细：`supplierId = awardSupplierId`、`price = quoteItem.unitPrice`、`quantity = 询价数量`，并写入 `inquiryId`、`inquiryCode`、`quoteId`；
- 申请标题沿用询价标题，期望到货日取询价明细首个非空期望到货日，备注记录来源询价与中标供应商；
- 申请状态固定为「待审核」，仍需走审核 → 生成采购订单流程；
- 同一询价单只允许生成一次（按 `requisitionItems.inquiryId` 计数校验），重复生成直接拒绝；
- 生成成功后跳转采购申请页，便于继续审核。

### 4.5 取消与自动关单

- 仅待报价可取消；已有报价时确认框提示「已收到 n 家报价，取消后供应商将无法继续报价」；
- 人工取消写 `cancelReason = "人工取消"`、`closedAt`，状态为已取消，不再允许报价与定标；
- 进入列表页时执行 `closeExpiredInquiries()`：扫描 `state = 待报价` 且 `deadline < now` 的询价单，批量置为已取消并写 `cancelReason = "报价截止自动关闭"`、`closedAt`，逐条写「自动关闭询价」日志；关闭数量 > 0 时提示「已自动关闭 n 条超过报价截止时间的询价单」。

## 5. 供应商侧「我的报价」`src/views/my-quotes`

菜单：`SUPPLIER_MENU` 追加「我的报价」（`MENU_KEY.MY_QUOTES = "my-quotes"`），入口 `index.html` + `main.ts`，页面使用 `Layout :active="MENU_KEY.MY_QUOTES"`。

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 读取 `auth.supplierId`，订阅被邀约询价单、本供应商报价与明细；非供应商账号跳回登录页 |
| `components/List.vue` | 我的报价列表与操作入口 |
| `components/Write.vue` | 报价弹窗 |
| `components/helpers/index.ts` | 状态推导、报价查询、保存报价、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

### 5.1 列表

数据范围：`inquiries` 中 `supplierIds` 包含当前 `supplierId` 的记录。

列：询价编码、标题、报价截止时间、我的报价总额、状态（待报价/已报价/中标/未中标/已取消）、操作（报价 / 修改报价 / 查看）。

### 5.2 报价弹窗

- 只读展示询价商品行：名称、规格、单位、询价数量；
- 每行填写：含税单价（>0）、供货周期（>0，天）、备注（选填）；
- 底部实时汇总报价总额；
- 提交校验：所有行必填且数值合法；
- 保存规则：不存在报价时新增，存在时覆盖式更新（更新 `totalAmount`、`quotedAt`，删除旧明细后写入新明细，同一事务）；
- 拒绝条件：已过截止时间、已定标、已取消、非被邀约供应商；
- 超时/终态时按钮禁用并提示原因。

## 6. 菜单、权限与常量

`src/constants/index.ts`：

- `MENU_KEY`：新增 `INQUIRY = "inquiry"`、`MY_QUOTES = "my-quotes"`；
- `MENU_PATH`：新增「询价管理」「我的报价」；
- `SUPPLIER_MENU`：追加「我的报价」菜单项（icon `mdi:file-document-edit-outline`）；
- `INQUIRY_INFO`：`STATE = ["待报价", "已定标", "已取消"]`；
- `BUTTON_ATTR`：新增 `AWARD`（定标，`mdi:gavel`）；
- `PERMISSION_CODE`：新增 `INQUIRY`、`INQUIRY_ADD`（`inquiry:add`）、`INQUIRY_AWARD`（`inquiry:award`）。

菜单种子 `src/models/menu/index.ts`：采购管理（id 8）下新增「询价管理」，icon `flagpack:gb`。

权限种子 `src/models/permission/index.ts`：

| 权限 | parentId | 名称 |
| --- | --- | --- |
| `inquiry` | 0 | 询价管理 |
| `inquiry:add` | 询价管理主键 | 新增询价 |
| `inquiry:award` | 询价管理主键 | 定标询价 |

页面按钮权限：新增/编辑使用 `v-perm="PERMISSION_CODE.INQUIRY_ADD"`，比价定标/取消使用 `v-perm="PERMISSION_CODE.INQUIRY_AWARD"`。

## 7. 种子数据

`initDexie()` 在供应商事务后新增询价事务（邀约范围取全部「合作」状态供应商，当前为苹果、海尔、联想 3 家）：

- 询价单 1：待报价，标题「iPhone 系列补货询价」，邀约 3 家合作供应商，截止时间 = 当前 +3 天，2 行明细（平台商品 iPhone 16 的两个 SKU），数量 200 / 100，含期望到货日；
- 询价单 2：已定标，标题「iPhone 深青色季度补货询价」，邀约 3 家供应商，截止时间 = 当前 -2 天，1 行明细（平台商品 iPhone 16 的第二个 SKU）；3 家各生成 1 份报价与报价明细（首家中标、单价等于中标单价，其余两家单价与交期递增），`awardSupplierId = 首个合作供应商`、`awardAmount` 与中标报价总额一致，用于演示横向比价与中标/未中标；
- 询价单 3：已取消，邀约首家供应商，1 行明细，截止时间已过，覆盖「已取消」终态；
- 询价单 4：待报价且截止时间已过（当前 -1 天），邀约首家供应商，1 行明细，无报价；进入询价页时由自动关单逻辑关闭并打「已过期」标记，用于演示报价截止边界。

## 8. 校验与边界

| 场景 | 规则 |
| --- | --- |
| 询价单创建 | 标题必填、截止时间不早于当前、邀约至少 1 家合作供应商、至少 1 行商品 |
| 商品行 | 商品与 SKU 必选、同一 SKU 不重复、数量为正整数 |
| 编辑 | 仅待报价且无报价时可编辑 |
| 取消 | 仅待报价可取消，写取消原因与关闭时间 |
| 定标 | 仅待报价且未过报价截止时间、至少有 1 份报价，中标供应商必须在报价列表中，且必须在该询价单邀约的供应商范围内 |
| 自动关单 | 仅处理 `state = 待报价` 且 `deadline < now` 的单据，写固定原因「报价截止自动关闭」；已定标/已取消不受影响 |
| 生成采购申请 | 仅已定标询价单，且该询价单未生成过申请；中标报价必须覆盖全部询价明细 |
| 供应商报价 | 状态待报价、未过截止时间、当前供应商被邀约、所有行填写合法单价与交期 |
| 数据隔离 | 供应商只能读取/操作自己被邀约的询价单与本供应商报价 |

## 9. 操作日志

| 操作 | bizType | operateType | bizId |
| --- | --- | --- | --- |
| 新增询价 | 询价管理 | 新增询价 | 询价单主键 |
| 编辑询价 | 询价管理 | 编辑询价 | 询价单主键 |
| 取消询价 | 询价管理 | 取消询价 | 询价单主键 |
| 自动关单 | 询价管理 | 自动关闭询价 | 询价单主键 |
| 定标 | 询价管理 | 定标 | 询价单主键 |
| 生成采购申请 | 询价管理 | 生成采购申请 | 询价单主键 |
| 提交 / 修改报价 | 供应商报价 | 提交报价 / 修改报价 | 报价单主键 |

日志写入失败仅打印错误，不影响主流程。

## 10. 文件清单

新增：

- `src/models/inquiry/index.ts`（类型 + 种子）
- `src/models/quote/index.ts`（类型）
- `src/views/inquiry/{index.html,main.ts,components/{App,List,Write,Compare}.vue,components/helpers/index.ts,components/types/index.ts}`
- `src/views/my-quotes/{index.html,main.ts,components/{App,List,Write}.vue,components/helpers/index.ts,components/types/index.ts}`

修改：

- `src/models/index.ts`（表、索引、初始化）
- `src/models/menu/index.ts`（询价管理菜单）
- `src/models/permission/index.ts`（询价权限）
- `src/constants/index.ts`（菜单键、路径、供应商菜单、状态、按钮、权限码）
- `README.md`（模块表、数据表、流程、种子数据）

## 11. 验收标准

1. 重置数据库后，供应商 `supplier_1 / 123456` 登录可在「我的报价」看到 2 条被邀约询价单；
2. 对待报价询价单填写报价并提交，列表状态变为「已报价」，总额与明细一致；
3. 截止前可修改报价且覆盖旧明细；
4. 平台 `admin / 123456` 在「询价管理」可比价查看报价矩阵，采纳一家后状态变为「已定标」并记录中标供应商与总额；
5. 供应商侧对应询价单显示「中标」，其余供应商显示「未中标」；
6. 超时、已定标、已取消场景报价按钮禁用；
7. 已定标询价单可生成采购申请，申请行为中标供应商与中标单价且记录来源询价，重复生成被拒绝；
8. `vue-tsc --noEmit` 通过，操作日志可见对应记录。
