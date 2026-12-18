# 客户管理 规格文档

> 模块：销售管理 → 客户管理
> 目录：`src/views/customer`（MPA 入口 `customer`）

## 1. 目标

维护销售往来方（客户）主档案，作为销售订单、销售出库单、应收账款的统一客户来源。支持客户档案的新增 / 编辑、启用停用，以及按结算方式推导应收账期。

## 2. 数据模型

### 2.1 `customers` 客户表（新建）

```ts
interface Customer extends BaseModel {
	code: string; // 客户编码，唯一，格式 KH{unix}{序号}
	name: string; // 客户名称，唯一
	contact: string; // 联系人
	phone: string; // 联系电话
	address: string; // 收货地址
	taxNo: string; // 税号
	bankName: string; // 开户行
	bankAccount: string; // 银行账号
	invoiceType: InvoiceType; // 发票类型
	settleType: SettleType; // 结算方式，用于推导应收账期
	// BaseModel 提供：id、status（启用/停用）、createdAt、updatedAt
}
```

索引：`++id, &code, &name`（`&` 前缀为唯一索引，编码 / 名称重复由数据库兜底拦截）。

### 2.2 枚举与口径

- `CUSTOMER_BIZ_TYPE = "客户管理"`（操作日志业务类型）；
- `CUSTOMER_OPERATE_TYPE = { CREATE: "新增客户", UPDATE: "编辑客户" }`；
- 账期由结算方式经 `SETTLE_TERM` 映射：现结 0 / 日结 1 / 周结 7 / 月结 30，下游应收账期取客户结算方式；
- `status`：`true` 启用、`false` 停用。

## 3. 页面 `src/views/customer`

| 文件 | 职责 |
| --- | --- |
| `index.html` / `main.ts` | MPA 入口 |
| `components/App.vue` | 通过 `liveQuery` 订阅 `customers` 表，数据增删改自动同步视图 |
| `components/List.vue` | 汇总卡片 + 客户列表（检索、状态筛选、新增 / 编辑入口） |
| `components/Write.vue` | 新增 / 编辑客户弹窗（联系人、结算方式、账期展示、启用状态） |
| `components/helpers/index.ts` | 列配置、初始值、编码生成、查询、新增、编辑 |
| `components/types/index.ts` | 组件 Props 类型 |

### 3.1 客户列表

- 汇总卡片：客户总数、启用客户数；
- 列：客户编码、客户名称、联系人、联系电话、收货地址、发票类型、结算方式、状态、创建时间、操作；
- 关键字检索：编码 / 名称 / 联系人；筛选：状态（全部 / 启用 / 停用）。

### 3.2 新增 / 编辑客户

- 客户编码：新增时留空自动生成 `KH{unix}{序号}`，也可手填；编辑时必填；
- 客户名称必填，且全局唯一（编辑排除自身），防止同名客户串户；
- 结算方式下拉取自字典 `DICT_DATA.SETTLE`，选中后联动展示对应账期天数；
- 状态开关：停用客户不可被新建销售订单引用（销售订单侧校验）。

## 4. 校验与边界

| 场景 | 规则 |
| --- | --- |
| 新增 | 客户名称必填且唯一；编码留空自动生成，手填编码需唯一；`&code` / `&name` 唯一索引兜底 |
| 编辑 | 名称、编码必填且唯一（排除自身）；允许切换启用 / 停用状态 |
| 一致性 | 名称 / 编码唯一性在写库前查重，数据库唯一索引作为最后防线 |
| 下游约束 | 停用客户（`status = false`）禁止在销售订单建单时被选中 |

## 5. 菜单、权限与日志

- 菜单：销售管理目录下「客户管理」，`MENU_KEY.CUSTOMER = "customer"`；
- 权限：`customer`（查看）、`customer:add`（新增）、`customer:edit`（编辑）；
- 日志 bizType「客户管理」，operateType：新增客户 / 编辑客户（编辑通过 `diffRecord` 记录实际变化字段）。

## 6. 种子数据

4 条京东生态 B 端渠道客户（`initCustomer`）：

| 客户 | 结算方式 | 用途 |
| --- | --- | --- |
| 京东自营旗舰店 | 月结 30 | 首条，与出库种子 `target` 对齐，作为销售订单与应收的客户主档 |
| 天猫超市 | 周结 7 | 待审核 / 已驳回订单的客户 |
| 苏宁易购 | 日结 1 | 覆盖不同账期演示 |
| 国美在线 | 月结 30 | 覆盖不同账期演示 |

## 7. 验收

1. 重置库后「客户管理」可见 4 条客户，首条为「京东自营旗舰店」；
2. 新增客户：留空编码自动生成 `KH…`，名称重复被拦截；
3. 编辑客户：可改结算方式并联动展示账期，可停用；
4. 销售订单建单时，停用客户不出现在可选客户列表中（或选中后被拦截）；
5. 客户名称 / 编码重复写入被唯一索引兜底拒绝，不产生脏数据。
