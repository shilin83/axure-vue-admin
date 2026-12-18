# Axure Vue Admin · Code Wiki

> 一套基于 **Vue 3 + TypeScript + Element Plus + Dexie** 的 MPA 高保真 Axure 后台原型，面向供应链业务演示，开箱即用、无需后端。

- **项目定位**：快速搭建可交互、可演示的 B 端管理后台原型，覆盖「供应商 → 采购 → 商品 → 库存 → 销售 → 履约 → 售后」链路中的核心单据与状态流转。
- **数据方案**：使用浏览器 IndexedDB（Dexie）模拟真实后端，刷新页面数据不丢失。
- **页面形态**：多页应用（MPA），每个业务模块拥有独立入口，可单独开发、单独构建。
- **默认账号**：员工 `admin` / `123456`，供应商 `supplier_1` / `123456`（首次进入登录页会自动初始化种子数据）。

---

## 目录

1. [项目概览](#1-项目概览)
2. [技术栈](#2-技术栈)
3. [运行与构建](#3-运行与构建)
4. [目录结构](#4-目录结构)
5. [整体架构](#5-整体架构)
6. [数据模型](#6-数据模型)
7. [公共组件](#7-公共组件)
8. [核心工具与 Hooks](#8-核心工具与-hooks)
9. [业务模块详解](#9-业务模块详解)
10. [关键业务流程](#10-关键业务流程)
11. [权限体系](#11-权限体系)
12. [种子数据](#12-种子数据)
13. [开发规范](#13-开发规范)
14. [扩展指南](#14-扩展指南)
15. [注意事项](#15-注意事项)

---

## 1. 项目概览

### 1.1 功能矩阵

| 模块 | 入口 | 主要能力 |
| --- | --- | --- |
| 登录 | `src/views/login` | 账号密码登录、图形验证码、记住登录、重置数据库 |
| 首页 | `src/views/home` | 数据概览指标（今日订单/销售额/库存总量/库存预警 + 应收未收/应付未付/逾期笔数）、销售趋势折线图、商品销量/销售额 TOP5，均由 faker 生成演示数据（按日期固定种子，不关联业务单据） |
| 供应商档案 | `src/views/supplier` | 供应商 CRUD、联系人与合同子表、入驻审核、停用/终止/恢复合作、合作供应商一键生成门户账号、Excel 导入/导出/模板下载 |
| 工作台 | `src/views/my-home` | 供应商门户首页：待报价/待确认/待发货待办聚合、在途与退货提醒、可供库存偏低、本月中标金额与最近订单 |
| 履约与对账 | `src/views/my-deliveries` | 供应商门户：按订单核对实收/差异与按时率、差异退货单、可供库存变动记录 |
| 我的绩效 | `src/views/my-performance` | 供应商门户：最新周期五维得分与等级、履约客观指标、扣分依据与历史考核 |
| 财务对账 | `src/views/my-finance` | 供应商门户：本供应商应付对账单（应付/已回款/未回款/逾期）、平台回款记录与核销明细，只读对接平台财务 |
| 我的商品 | `src/views/my-goods` | 供应商门户：仅展示并维护本供应商的供货商品、供货价、起订量与库存 |
| 我的报价 | `src/views/my-quotes` | 供应商门户：查看被邀约询价单、提交/修改报价、查看中标结果 |
| 商品信息 | `src/views/goods` | 商品（SPU）CRUD、SKU 规格维护、SKU 删除引用校验、详情查看、状态启用/停用 |
| 询价管理 | `src/views/inquiry` | 询价单 CRUD、邀约合作供应商、商品行维护、报价进度、横向比价与定标、报价截止自动关单 |
| 采购申请 | `src/views/requisition` | 采购申请 CRUD、审核通过/驳回、取消申请、按建议供应商一键生成采购订单 |
| 采购订单 | `src/views/order` | 待确认编辑、待确认/待发货取消、订单详情对账、按已发未收分批收货、短收结案、完成履约 |
| 库存管理 | `src/views/inventory` | 平台库存台账：当前库存、可用库存、冻结数量、预占数量、未上架、最近到期与临期预警、累计入库/出库、所在库位、安全库存与库存预警、冻结/解冻、库存明细（库位分布 + 批次明细 + 出入库流水） |
| 入库管理 | `src/views/inbound` | 入库单（采购入库/其他入库）建单、库位级明细、批次号与到期日、确认入库、采购退货单只读台账 |
| 出库管理 | `src/views/outbound` | 出库单（销售/领用/报损）建单、销售单价与金额、按库位扣减、确认出库校验、销售出库自动生成应收、来源销售订单号展示 |
| 客户管理 | `src/views/customer` | 客户档案 CRUD、联系人/结算方式/账期维护、启用停用，作为销售订单与应收的客户主档 |
| 销售订单 | `src/views/sales-order` | 销售订单建单（选客户 + SKU 带出售价自动算额）、**下单即确认并预占库存**、生成出库单（自动分配库位）、取消/删除（同事务释放预占）、按筛选导出 Excel、详情联动出库单与应收单；状态机：已确认→已生成出库→已完成，取消为终态 |
| 销售退货 | `src/views/sales-return` | 基于已完成销售订单登记退货（已出库/已退/可退、逐行选回库库位）、确认退货即回库并冲减来源应收、实收超额标记需线下退款、待确认单可删除释放额度；状态机：待确认→已退货 |
| 盘点管理 | `src/views/stocktake` | 按货架生成库位级盘点、录入实盘、提交审核、审核回写库位与库存 |
| 货架管理 | `src/views/shelf` | A~E 货架绑定商品分类、按层×列生成库位、SKU 上架/调整数量/下架/调拨/报损移出、库存展示所在库位与未上架数量 |
| 退货管理 | `src/views/return` | 退货单检索与状态筛选、到货退回录入、退货物流登记、确认即生成报损出库并扣减库存与库位、按退货金额红字冲销应付、关闭退货单（仅短收差异） |
| 应收账款 | `src/views/receivable` | 应收台账：出库自动生成 + 手工补录、已收/未收/逾期统计、核销记录追溯 |
| 应付账款 | `src/views/payable` | 应付台账：订单完成自动生成 + 手工补录、已付/未付/逾期统计、供应商开票与账户核对 |
| 实收管理 | `src/views/receipt` | 收款单登记、同客户多张应收批量核销、已分配/待分配校验、核销后余额快照、作废标记原单并生成红冲单（同事务回滚核销与应收余额） |
| 实付管理 | `src/views/payment` | 付款单登记、同供应商多张应付批量核销、发票与收款账户核对、作废标记原单并生成红冲单（同事务回滚核销与应付余额） |
| 对账明细 | `src/views/reconciliation` | 应收/应付核销记录实时聚合、方向与日期范围筛选、核销笔数与金额汇总 |
| 我的订单 | `src/views/my-orders` | 供应商门户：查看本供应商订单、确认/拒绝、按明细分批发货、批次物流与累计已发跟踪 |
| 供应商绩效 | `src/views/performance` | 月度绩效考核、五维加权评分、交付履约订单驱动自动计分、等级回写供应商档案、历史考核与重新考核 |
| 打分规则 | `src/views/performance-rules` | 五维权重、计算公式、交付履约专项、等级区间、考核流程与口径边界说明 |
| 用户管理 | `src/views/user` | 用户 CRUD（删除保护：默认超管与当前登录账号不可删）、部门/角色分配、重置密码、头像图标选择 |
| 角色管理 | `src/views/role` | 角色 CRUD（已分配用户的角色不可删）、菜单与权限分配、角色详情 |
| 菜单管理 | `src/views/menu` | 菜单 CRUD（含子菜单不可删，删除时同步清理角色引用）、父子层级、图标选择、停用保护 |
| 权限管理 | `src/views/permission` | 权限 CRUD（含子权限不可删，删除时同步清理角色引用）、父子层级、编码规则校验、停用保护 |
| 部门管理 | `src/views/department` | 部门 CRUD（部门下有用户不可删）、停用保护 |
| 操作日志 | `src/views/log` | 日志检索（分页加载，首屏 500 条）、变更前后差异对比、业务模块字段中文映射、按筛选导出 Excel、清空日志（清空后补写留痕记录） |
| 字典数据 | `src/views/dictionary` | 分类、单位、银行、发票、结算方式等只读字典展示 |

### 1.2 角色定位

项目按照「全链路供应链产品经理 + B 端 UI/UX 设计师 + 前端开发」的思路组织：

- 先梳理角色、单据、状态机与上下游依赖，再设计页面与数据模型；
- 缺失字段时基于供应链常识补全，并在规格文档中记录假设；
- 页面遵循 Element Plus 管理后台规范，强调信息密度与操作效率；
- 原型阶段优先保证业务闭环与可演示性，避免过度抽象。

### 1.3 业务全景（思维导图）

一图交代 9 条主干与各模块的状态机落点：

- 可编辑源文件：[docs/business-flow/供应链业务闭环.xmind](./docs/business-flow/供应链业务闭环.xmind)，用 XMind 打开即可继续编辑或投屏讲解；
- 完整版（逐状态的动作、前置条件与副作用）见 [docs/business-flow/README.md](./docs/business-flow/README.md) 第 2 节与各模块文档；
- 下图为精简版，只保留主干与关键状态，便于快速定位模块。

```mermaid
mindmap
  root((供应链业务闭环))
    身份与权限
      员工 users 与供应商 supplierUsers 双身份
      菜单裁剪：超管全量 角色交集 门户固定 7 项
      v-perm 点击拦截而非隐藏
    系统与主数据
      登录 首页 用户 部门 角色 权限 菜单 字典 日志
      启停与删除保护
      首页指标为聚合加演示数据
    供应商管理
      待审 到 合作 或 驳回
      停用 终止需无在途采购单与未结清应付
      绩效五维加权回写档案等级
    采购管理
      询价：待报价 到 已定标，报价截止自动关单
      申请：待审核 到 已通过 到 已生成订单
      订单：待确认 到 待发货 到 已发货 到 已收货 到 已完成
      收货登记生成待入库单 确认入库才写库存 完成按净实收挂应付
    仓储物流
      入库：待入库 到 已入库
      出库：待出库 到 已出库
      盘点：待盘点 到 待审核 到 已审核
      批次效期与冻结 可用等于库存减冻结
      货架：上架 下架 调拨 报损移出
      库存恒等式 quantity 等于 totalInbound 减 totalOutbound 也等于库位加未上架
    销售管理
      客户主数据与销售订单
      订单：已确认 到 已生成出库 到 已完成，取消为终态
      下单即预占库存 取消或删除释放 确认出库转已消耗
      出库确认回写完成并生成应收
      销售退货回库并冲减应收
    财务管理
      应收：待收款 到 部分收款 到 已结清
      应付：待付款 到 部分付款 到 已结清
      批量核销 对账明细 逾期派生
      作废留痕：原单已作废 红冲单取负 负数抵消
    跨模块闭环
      采购主链与销售资金链
      四条逆向链
      库存出口统一走报损出库
    实现缺口
      已闭环 12 项：销售订单 客户主档 拒绝回退 短收金额 收付款红冲 停用终止 退货关闭边界 询价过期关单 收货待入库 批次效期冻结 下架调拨 下单预占
      部分闭环 1 项：换货退款单
      仍开放 6 项：对账单 单级审核 规则配置 首页模拟 函数鉴权 日志审计
```

> 导图与代码同源：状态枚举以 `src/constants/index.ts` 为准，流转条件以各模块 helper 为准；两者变更时需同步导图与 `.xmind` 源文件。

---

## 2. 技术栈

### 2.1 运行时依赖

| 依赖 | 版本 | 用途 |
| --- | --- | --- |
| `vue` | ^3.5.47 | 视图框架，统一使用 `<script setup lang="ts">` |
| `element-plus` | ^2.14.9 | 基础 UI 组件库 |
| `dexie` | ^4.4.7 | IndexedDB 封装，模拟后端数据库 |
| `rxjs` | ^7.8.2 | 异步数据流 |
| `@vueuse/core` | ^15.1.0 | Vue 组合式工具集 |
| `@vueuse/rxjs` | ^15.1.0 | `from` / `useObservable` 响应式桥接 |
| `echarts` / `vue-echarts` | ^6.1.0 / ^8.3.2 | 首页图表的按需引入与渲染 |
| `es-toolkit` | ^1.53.2 | 通用工具函数（替代 lodash） |
| `dayjs` | ^1.11.23 | 日期处理 |
| `exceljs-community` | ^5.3.0 | 供应商 Excel 导入/导出/模板生成 |
| `unocss` | ^66.14.0 | 原子化 CSS |

### 2.2 开发依赖

| 依赖 | 用途 |
| --- | --- |
| `vite` | 开发服务器与构建（Vite 8 / Rolldown） |
| `typescript` / `vue-tsc` | 类型检查 |
| `@vitejs/plugin-vue` / `@vitejs/plugin-vue-jsx` | SFC 与 JSX 支持 |
| `unplugin-auto-import` | 自动导入 Vue API、Hooks、常量、模型等 |
| `unplugin-vue-components` | 自动注册公共组件与 Element Plus 组件 |
| `@iconify/json` / `@iconify/vue` | 图标数据与图标渲染 |
| `@faker-js/faker` | 首页与种子数据模拟 |
| `oxlint` / `oxfmt` | 代码检查与格式化 |

---

## 3. 运行与构建

### 3.1 环境要求

- Node.js **>= 24.0.0**
- 包管理器：**npm**（仓库同时存在 `bun.lock`，但项目规范以 npm 为准）

### 3.2 本地开发

```bash
npm install
npm run dev
```

默认启动 `login` 入口，浏览器访问：

```text
http://localhost:5173/login/
```

### 3.3 切换业务入口

`vite.config.ts` 通过环境变量 `entry` 选择入口，默认值为 `login`：

```bash
# 开发供应商模块
entry=supplier npm run dev

# 开发商品模块
entry=goods npm run dev

# 开发首页
entry=home npm run dev
```

开发服务器根目录为 `src/views`，因此入口地址为 `/<entry>/`。

### 3.4 构建

```bash
# 默认构建 login 入口
npm run build

# 指定入口构建
entry=supplier npm run build

# 构建 src/views 下全部入口（自动扫描含 main.ts 的目录）
bun run build:all

# 只构建指定的多个入口
bun run build:all department login
```

构建流程：

1. `vue-tsc --noEmit` 执行类型检查；
2. `vite build` 输出到 `dist/`；
3. 产物为 IIFE 格式的单入口文件，例如 `dist/supplier.js`。

> 注意：IIFE 格式不支持多入口产物，因此 `build:all` 由 `scripts/build-all.ts` 串行多次调用 `vite build`（类型检查只执行一次），统一清空一次 `dist` 后逐个输出 `dist/<entry>.js`。

### 3.5 预览

```bash
npm run preview
```

---

## 4. 目录结构

```text
axure-vue-admin/
├─ src/
│  ├─ components/          # 公共组件（自动注册）
│  │  ├─ Button/
│  │  ├─ Description/
│  │  ├─ Dialog/
│  │  ├─ Form/
│  │  ├─ Icon/
│  │  ├─ Input/
│  │  ├─ Layout/
│  │  ├─ Select/
│  │  ├─ Switch/
│  │  ├─ Table/
│  │  ├─ Tabs/
│  │  ├─ Tag/
│  │  ├─ Tree/
│  │  ├─ TreeSelect/
│  │  └─ Upload/
│  ├─ constants/           # 全局常量、字典、菜单与权限编码
│  ├─ hooks/               # 组合式函数（鉴权、反馈、校验）
│  ├─ models/              # Dexie 数据模型、种子数据、日志写入
│  ├─ responses/           # 统一响应结构、HTTP 状态码与提示语
│  ├─ types/               # 全局类型与自动生成声明文件
│  ├─ utils/               # 项目通用工具函数
│  └─ views/               # MPA 业务入口
│     ├─ login/
│     ├─ home/
│     ├─ supplier/
│     ├─ goods/
│     ├─ inquiry/
│     ├─ requisition/
│     ├─ order/
│     ├─ inventory/
│     ├─ inbound/
│     ├─ outbound/
│     ├─ stocktake/
│     ├─ shelf/
│     ├─ performance/
│     ├─ performance-rules/
│     ├─ my-goods/
│     ├─ my-home/
│     ├─ my-deliveries/
│     ├─ my-performance/
│     ├─ my-quotes/
│     ├─ my-orders/
│     ├─ customer/
│     ├─ sales-order/
│     ├─ sales-return/
│     ├─ user/
│     ├─ role/
│     ├─ menu/
│     ├─ permission/
│     ├─ department/
│     ├─ log/
│     └─ dictionary/
├─ docs/                   # 业务单据流转、逻辑闭环文档与思维导图（代码实证版）
├─ vite.config.ts          # MPA 入口、自动导入、别名与构建配置
├─ uno.config.ts           # UnoCSS 配置
├─ tsconfig.json           # TypeScript 配置
├─ oxlint.config.ts        # oxlint 配置
├─ oxfmt.config.ts         # oxfmt 配置
└─ package.json
```

### 4.1 业务模块内部结构

每个 `src/views/<module>` 遵循统一结构：

```text
<module>/
├─ index.html              # 入口 HTML，标题与 main.ts 引用
├─ main.ts                 # createApp(App).mount(createRoot())
└─ components/
   ├─ App.vue              # 页面装配层：Layout + 数据订阅
   ├─ List.vue             # 列表页：表格、筛选、操作按钮
   ├─ Write.vue            # 新增/编辑弹窗
   ├─ Detail.vue           # 详情/审核弹窗（部分模块）
   ├─ helpers/
   │  └─ index.ts          # 列配置、初始值、CRUD 与日志写入
   └─ types/
      └─ index.ts          # 模块 Props 与局部类型
```

---

## 5. 整体架构

### 5.1 MPA 多入口

`vite.config.ts` 的关键逻辑：

```ts
const entryName = process.env["entry"] ?? "login";
const basePath = pathResolve("src/views");
const allEntries = {
  [entryName]: pathResolve(`${basePath}/${entryName}/main.ts`),
};
```

- `appType: "mpa"`，根目录指向 `src/views`；
- 每个模块通过独立 `index.html` 与 `main.ts` 启动；
- `build.rolldownOptions.input` 仅包含当前 `entry`；
- 产物入口文件名为 `${entryName}.js`。

### 5.2 自动导入机制

`AutoImport` 配置了三类能力：

1. **模块自动导入**：`vue`、`dexie` 的 `liveQuery`、`@vueuse/rxjs` 的 `from` / `useObservable`、`Icon` 组件、部分 Element Plus 组件；
2. **目录扫描导入**：`components`、`responses`、`constants`、`models`、`hooks`、`utils` 下的导出自动可用；
3. **类型声明生成**：输出到 `src/types/auto-imports.d.ts`。

`Components` 负责：

- 扫描 `src/components` 自动注册公共组件；
- 通过 `ElementPlusResolver` 按需引入 Element Plus 组件与指令；
- 通过 `v-perm` 自定义指令控制按钮级权限。

### 5.3 数据层架构

Dexie 单例定义在 `src/models/index.ts`：

```ts
const db = new Dexie("axure") as Dexie & {
  logs: EntityTable<Log, PrimaryKey>;
  menus: EntityTable<Omit<Menu, "children">, PrimaryKey>;
  // ...
};
db.version(1).stores({ /* 索引定义 */ });
```

- 数据库名称固定为 `axure`；
- Schema 固定使用 `db.version(1)`，不新增版本号；
- `initDexie()` 仅在数据库不存在时执行，按业务域拆分为六个事务（系统基础、商品、供应商、询价与绩效、采购履约、库存台账）；
- `deleteDexie()` 用于登录页「重置数据库」，删除后刷新页面重新初始化。

### 5.4 响应式数据流

```mermaid
flowchart LR
  A[Dexie 表] -->|liveQuery| B[RxJS Observable]
  B -->|from + useObservable| C[Vue 响应式 data]
  C --> D[App.vue / List.vue]
  D --> E[Table 组件渲染]
  E -->|表单提交| F[helpers CRUD]
  F -->|db.add / update / bulkPut| A
  F -->|writeLog| G[logs 表]
  G -->|liveQuery| A
```

核心约定：

- 列表数据通过 `useObservable(from(liveQuery(...)))` 订阅，底层表变更后自动刷新；
- 写操作统一走 `helpers/index.ts`，返回 `ResponseApi`；
- 成功写入后调用 `writeLog` 记录操作日志；
- 页面只负责展示与交互，不直接拼接业务 SQL 式查询。

### 5.5 模块依赖关系

```mermaid
graph TD
  Main[views/*/main.ts] --> App[components/App.vue]
  App --> Layout[Layout.vue]
  Layout --> Components[公共组件]
  App --> List[List.vue]
  List --> Write[Write.vue]
  List --> Detail[Detail.vue]
  List --> Helpers[helpers/index.ts]
  Helpers --> Models[models/*]
  Helpers --> Responses[responses]
  Helpers --> Constants[constants]
  Helpers --> Utils[utils]
  Helpers --> Logs[models/log]
  Components --> Constants
  Components --> Hooks[hooks/*]
  Components --> Utils
  Models --> Dexie[(IndexedDB)]
```

---

## 6. 数据模型

### 6.1 基础模型

```ts
interface BaseModel {
  id: number;
  status?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
```

所有业务表共享主键、状态与时间字段。

### 6.2 表结构

| 表名 | 接口 | 关键字段 | 索引 |
| --- | --- | --- | --- |
| `logs` | `Log` | `bizId`、`bizType`、`operatorId`、`operatorName`、`operateType`、`operateTime`、`operateContent` | `++id` |
| `menus` | `Menu` | `parentId`、`code`、`name`、`icon`、`children?` | `++id, &code, &name, parentId` |
| `permissions` | `Permission` | `parentId`、`code`、`name`、`children?` | `++id, &code, &name, parentId` |
| `departments` | `Department` | `name` | `++id, &name` |
| `roles` | `Role` | `name`、`menus`、`permissions` | `++id, &name, *permissions, *menus` |
| `users` | `User` | `account`、`password`、`name`、`phone`、`email`、`avatar`、`department`、`roles` | `++id, &account, &email, &phone, department, *roles, [account+password]` |
| `goods` | `Goods` | `category`、`name`、`image`、`brand`、`desc` | `++id, category, &name` |
| `skus` | `Sku` | `goodsId`、`unit`、`spec` | `++id, goodsId, unit` |
| `suppliers` | `Supplier` | `code`、`name`、`address`、`license`、`taxNo`、`taxRate`、`settleType`、`settleDay`、`invoiceType`、`level`、`type`、`state`、`categories`、`reviewId`、`reviewName` | `++id, &code, &name, &address, &taxNo, &bankAccount, *categories` |
| `contacts` | `Contact` | `supplierId`、`name`、`phone`、`remark` | `++id, supplierId, &name, &phone` |
| `contracts` | `Contract` | `supplierId`、`code`、`url`、`remark`、`startDate`、`endDate` | `++id, supplierId, &code` |
| `supplierUsers` | `SupplierUser` | `supplierId`、`account`、`password`、`name`、`phone`、`avatar` | `++id, &supplierId, &account, [account+password]` |
| `supplierGoods` | `SupplierGoods` | `supplierId`、`code`、`goodsId?`、`skuId?`、`name`、`category`、`spec`、`unit`、`supplyPrice`、`taxRate`、`minOrder`、`leadTime`、`stock` | `++id, supplierId, code` |
| `inquiries` | `Inquiry` | `code`、`title`、`supplierIds`、`deadline`、`state`、`awardSupplierId?`、`awardAmount?`、`cancelReason?`、`closedAt?`、`remark` | `++id, &code, state, *supplierIds` |
| `inquiryItems` | `InquiryItem` | `inquiryId`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`expectDate` | `++id, inquiryId, goodsId, skuId` |
| `quotes` | `Quote` | `inquiryId`、`supplierId`、`totalAmount`、`quotedAt` | `++id, inquiryId, supplierId, &[inquiryId+supplierId]` |
| `quoteItems` | `QuoteItem` | `quoteId`、`inquiryItemId`、`unitPrice`、`leadTime`、`remark` | `++id, quoteId, inquiryItemId` |
| `performances` | `SupplierPerformance` | `period`、`supplierId`、`supplierName`、`invitedCount`、`quotedCount`、`awardedCount`、`priceDeviation`、`deliveryTotalCount`、`deliveryOnTimeCount`、`deliveryCommitTotalCount`、`deliveryCommitMetCount`、`deliveryRejectCount`、`deliveryOverdueCount`、`deliveryAccuracy`、`changeReason`、`responseScore`、`awardScore`、`priceScore`、`deliveryScore`、`qualityScore`、`totalScore`、`level`、`evaluatorId`、`evaluatorName`、`evaluatedAt` | `++id, supplierId, period, &[supplierId+period]` |
| `requisitions` | `Requisition` | `code`、`title`、`applicantId`、`applicantName`、`expectDate`、`state`、`estimatedAmount`、`remark`、`reviewerId?`、`reviewerName?`、`reviewedAt?`、`rejectReason`、`orderCount` | `++id, &code, state, applicantId` |
| `requisitionItems` | `RequisitionItem` | `requisitionId`、`supplierId`、`supplierName`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`price`、`amount`、`inquiryId`、`inquiryCode`、`quoteId` | `++id, requisitionId, supplierId, goodsId, skuId` |
| `purchaseOrders` | `PurchaseOrder` | `code`、`requisitionId`、`requisitionCode`、`supplierId`、`supplierName`、`expectDate`、`totalAmount`、`state`、`carrier`、`trackingNo`、`estimatedArrival`、`rejectReason`、`confirmedAt?`、`shippedAt?`、`receivedAt?`、`completedAt?` | `++id, &code, requisitionId, supplierId, state` |
| `purchaseOrderItems` | `PurchaseOrderItem` | `orderId`、`requisitionItemId`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`price`、`amount`、`receivedQuantity`、`shippedQuantity` | `++id, orderId, skuId` |
| `shipments` | `Shipment` | `code`、`orderId`、`orderCode`、`supplierId`、`supplierName`、`carrier`、`trackingNo`、`estimatedArrival`、`shippedAt` | `++id, &code, orderId, supplierId` |
| `shipmentItems` | `ShipmentItem` | `shipmentId`、`orderItemId`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity` | `++id, shipmentId, skuId, orderItemId` |
| `inventories` | `Inventory` | `goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`frozenQuantity`、`reservedQuantity`、`safetyStock`、`totalInbound`、`totalOutbound`、`totalReturned` | `++id, &skuId, goodsId` |
| `salesOrderReservations` | `SalesOrderReservation` | `orderId`、`orderCode`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`state`（预占中/已消耗/已释放）、`closedAt` | `++id, orderId, skuId, state, [orderId+skuId]` |
| `stockIns` | `StockIn` | `code`（入库单号-行号）、`inboundId`、`orderId?`、`orderCode?`、`supplierId?`、`supplierName?`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`slotId?`、`slotCode?`、`receivedAt`、`batchNo`、`productionDate`、`expiryDate`、`operatorId`、`operatorName` | `++id, &code, orderId, skuId, inboundId, supplierId` |
| `returnOrders` | `ReturnOrder` | `code`、`orderId`、`orderCode`、`supplierId`、`supplierName`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`reason`、`source`、`state`、`handledAt?`、`handlerId?`、`handlerName?`、`remark?`、`carrier?`、`trackingNo?`、`outboundCode?` | `++id, &code, orderId, skuId, supplierId, state` |
| `inbounds` | `Inbound` | `code`、`type`、`state`、`supplierId?`、`supplierName?`、`orderId?`、`orderCode?`、`inboundAt?`、`operatorId`、`operatorName`、`remark` | `++id, &code, state, type` |
| `outbounds` | `Outbound` | `code`、`type`、`state`、`target`、`customerId?`、`totalAmount`、`salesOrderId?`、`salesOrderCode?`、`outboundAt?`、`operatorId`、`operatorName`、`remark` | `++id, &code, state, type` |
| `outboundItems` | `OutboundItem` | `outboundId`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`price`、`amount`、`slotId`、`slotCode` | `++id, outboundId, skuId, slotId` |
| `salesReturns` | `SalesReturn` | `code`（XT…）、`orderId`、`orderCode`、`outboundId?`、`outboundCode?`、`customerId`、`customerName`、`amount`、`state`、`reason`、`handledAt?`、`handlerId?`、`handlerName?`、`remark`、`receivableCode?`、`offsetAmount?`、`needOfflineRefund?`、`refundAmount?` | `++id, &code, orderId, outboundId, state, [orderId+state]` |
| `salesReturnItems` | `SalesReturnItem` | `returnId`、`goodsId`、`skuId`、`name`、`spec`、`unit`、`quantity`、`price`、`amount`、`slotId`、`slotCode` | `++id, returnId, skuId, slotId` |
| `stocktakes` | `Stocktake` | `code`、`shelfId`、`shelfCode`、`shelfName`、`state`、`lineCount`、`diffCount`、`diffQuantity`、`operatorId`、`operatorName`、`auditedAt?`、`auditorId?`、`auditorName?`、`remark` | `++id, &code, shelfId, state` |
| `stocktakeItems` | `StocktakeItem` | `stocktakeId`、`shelfId`、`shelfCode`、`slotId`、`slotCode`、`slotLayer`、`slotColumn`、`goodsId?`、`skuId?`、`name?`、`spec?`、`unit?`、`bookQuantity`、`actualQuantity`、`diff`、`reason` | `++id, stocktakeId, slotId, skuId` |
| `shelves` | `Shelf` | `code`、`name`、`category`、`layers`、`columns`、`remark` | `++id, &code, category` |
| `shelfSlots` | `ShelfSlot` | `shelfId`、`shelfCode`、`code`、`layer`、`column`、`skuId?`、`goodsId?`、`name?`、`spec?`、`unit?`、`quantity` | `++id, &code, shelfId, skuId, layer` |
| `receivables` | `Receivable` | `code`（YS…）、`customerName`、`customerId?`、`source`、`outboundId?`、`outboundCode?`、`amount`、`receivedAmount`、`state`、`billDate`、`termDays`、`dueDate`、`invoiceType`、`remark`、`closedAt?`、`operatorId`、`operatorName` | `++id, &code, state, customerName, outboundId` |
| `payables` | `Payable` | `code`（YF…）、`supplierId`、`supplierName`、`source`、`orderId?`、`orderCode?`、`amount`、`paidAmount`、`state`、`billDate`、`termDays`、`dueDate`、`invoiceType`、`bankName`、`bankAccount`、`remark`、`closedAt?`、`operatorId`、`operatorName` | `++id, &code, state, supplierId, orderId` |
| `receipts` | `Receipt` | `code`（SK…）、`customerName`、`customerId?`、`amount`、`method`、`account`、`receivedAt`、`operatorId`、`operatorName`、`remark` | `++id, &code, customerName` |
| `receiptItems` | `ReceiptItem` | `receiptId`、`receivableId`、`receivableCode`、`amount`、`remainingAfter` | `++id, receiptId, receivableId` |
| `payments` | `Payment` | `code`（FK…）、`supplierId`、`supplierName`、`amount`、`method`、`account`、`paidAt`、`operatorId`、`operatorName`、`remark` | `++id, &code, supplierId` |
| `paymentItems` | `PaymentLine` | `paymentId`、`payableId`、`payableCode`、`amount`、`remainingAfter` | `++id, paymentId, payableId` |
| 无独立表 | `Log` | `operateContent` 结构为 `{ before, after }` 字段快照 | — |

### 6.3 枚举与字典

字典定义在 `src/constants/index.ts`：

- `DICT_DATA.CATEGORY`：手机数码、家用电器、电脑办公、服饰鞋帽、食品饮料；
- `DICT_DATA.UNIT`：台、个、件、双、箱；
- `DICT_DATA.BANK`：建设银行、农业银行、工商银行、交通银行、中国银行；
- `DICT_DATA.INVOICE`：普票、专票、无票、免税；
- `DICT_DATA.SETTLE`：现结、日结、周结、月结；
- `SUPPLIER_INFO.LEVEL`：战略、重点、正常、整改、淘汰、未评级；
- `SUPPLIER_INFO.TYPE`：生产商、经销商、代理商、批发商、服务商；
- `SUPPLIER_INFO.STATE`：待审、合作、驳回、停用、终止；
- `INQUIRY_INFO.STATE`：待报价、已定标、已取消；
- `QUOTE_STATE`：待报价、已报价、中标、未中标、已取消（供应商侧由数据推导）；
- `REQUISITION_INFO.STATE`：待审核、已通过、已驳回、已生成订单、已取消（末尾追加，保持既有索引引用不变）；
- `ORDER_INFO.STATE`：待确认、待发货、已发货、已收货、已完成、已拒绝、部分收货、已取消、部分发货（仅在末尾追加，保持既有索引引用不变）；
- `INBOUND_INFO.TYPE`：采购入库、其他入库；`INBOUND_INFO.STATE`：待入库、已入库；
- `OUTBOUND_INFO.TYPE`：销售出库、领用出库、报损出库；`OUTBOUND_INFO.STATE`：待出库、已出库；
- `STOCKTAKE_INFO.STATE`：待盘点、待审核、已审核；
- `FINANCE_INFO.RECEIVABLE.STATE`：待收款、部分收款、已结清；`.SOURCE`：销售出库、手工录入；
- `FINANCE_INFO.PAYABLE.STATE`：待付款、部分付款、已结清；`.SOURCE`：采购入库、手工录入；
- `FINANCE_INFO.METHOD`：银行转账、现金、承兑汇票、其他；
- `SETTLE_TERM`：供应商结算方式 → 账期天数（现结 0 / 日结 1 / 周结 7 / 月结 30），手工补录默认 30 天；
- 绩效打分权重：报价响应 15%、中标表现 15%、价格竞争力 20%、交付履约 25%、质量与服务 25%；
- 绩效等级：`≥90 战略`、`80–89 重点`、`70–79 正常`、`60–69 整改`、`<60 淘汰`。

> 字典数组中包含空字符串占位，`dictOptions()` 会过滤空值后再生成下拉选项。

---

## 7. 公共组件

所有组件位于 `src/components/<Name>/<Name>.vue`，并通过 `unplugin-vue-components` 自动注册。

| 组件 | 关键 Props / Model | 暴露方法 | 说明 |
| --- | --- | --- | --- |
| `Button` | `type`、`label`、`icon`、`loading`、`disabled`、`text`、`color`、`size` | `click` 事件 | 统一按钮样式与图标 |
| `Input` | `modelValue`、`placeholder`、`delay`、`showPassword`、`slots.prefix/suffix`、`on.blur/focus` | — | `delay > 0` 时启用防抖并显示放大镜前缀；默认不防抖 |
| `Select` | `modelValue`、`options`、`multiple`、`clearable`、`placeholder` | — | 单选用 `0` 表示空值；多选自动归一为数组 |
| `Switch` | `modelValue`、`activeText`、`inactiveText`、`beforeChange` | — | 默认启用/停用文案与配色 |
| `Upload` | `modelValue`、`accept`、`mimeTypes`、`maxSize`、`compact`、`listType` | `update:modelValue` | 文件转 Base64，校验类型与大小，并触发表单校验 |
| `Form` | `model`、`schema`、`rules`、`labelWidth`、`rowProps` | `validate`、`resetFields`、`clearValidate` | Schema 驱动表单，支持 `customRender` |
| `Table` | `data`、`schema`、`pagination`、`selectable` | 默认插槽、`operation`、`expand` | 内置分页、排序、筛选、状态开关、日期格式化 |
| `Dialog` | `modelValue`、`title`、`width`、`height`、`fullscreen` | `submit` 事件 | 支持拖拽、全屏、内容滚动区高度计算 |
| `Tree` | `data`、`readonly` | — | 以 `name` / `children` 映射节点，只读时禁用勾选 |
| `TreeSelect` | `modelValue`、`data`、`disabled`、`placeholder` | — | 父子联动多选，父级选中自动包含子孙，子级全部取消后移除父级 |
| `Icon` | `icon`、`picker`、`icons`、`modelValue` | `click` 事件 | `picker` 为 `true` 时渲染带搜索、选中、清空的图标选择器 |
| `Tag` | `content`、`type`、`size`、`round` | — | 状态标签 |
| `Tabs` | `modelValue`、`schema` | — | Schema 驱动标签页，标签与内容均支持渲染函数 |
| `Description` | `data`、`schema`、`column`、`labelWidth` | — | Schema 驱动描述列表，支持 `formatter` |
| `Layout` | `active` | — | 后台整体框架：侧边菜单、面包屑、用户下拉、修改密码、退出登录；供应商账号自动切换为 `SUPPLIER_MENU` 菜单并隐藏修改密码 |

### 7.1 Table Schema

```ts
interface TableSchema {
  field: string;
  label: string;
  type?: "selection" | "index" | "expand";
  sortable?: boolean;
  minWidth?: string | number;
  formatter?: (row: any, column: any, cellValue: any, index: number) => string | VNode;
  filterMethod?: (value: any, row: any) => boolean;
  filters?: { text: string; value: any }[];
}
```

行为说明：

- `pagination` 默认为 `true`，分页与页容量在组件内部管理；
- `sortable` 列点击后按字段值排序，数字按差值、其余按中文本地化比较；
- `filters + filterMethod` 实现前端筛选，筛选变化后回到第一页；
- 未配置 `formatter` 的 `status` 字段自动渲染为只读开关；
- `createdAt` / `updatedAt` 自动格式化为 `YYYY-MM-DD HH:mm:ss`；
- `operation` 插槽透传 `row` 与 `$index`。

### 7.2 Form Schema

```ts
interface FormSchema {
  field: string;
  label?: string;
  component?: Component;
  componentProps?: InputProps | SelectProps | SwitchProps | TreeSelectProps | UploadProps;
  customRender?: () => VNode;
  colProps?: ColProps;
}
```

- `component` 与 `customRender` 二选一；
- `componentProps` 通过 `v-bind` 透传，`model[field]` 通过 `v-model` 绑定；
- `labelWidth` 默认 `auto`。

---

## 8. 核心工具与 Hooks

### 8.1 `src/utils/index.ts`

| 函数 | 说明 |
| --- | --- |
| `createRoot()` | 创建 `#app` 根节点并挂载到 `body` |
| `currentDate()` | 获取当前日期（`dayjs().toDate()`） |
| `formatDate(date, format?)` | 日期格式化，默认 `YYYY-MM-DD HH:mm:ss` |
| `dictOptions(dict)` | 字典数组转下拉选项，过滤空字符串 |
| `filterStatus()` | 生成启用/停用筛选项 |
| `redirectPage(key)` | 模块跳转：开发环境跳转 `/<key>/`，生产环境写入 Axure 页面输入框并派发 `input` 事件 |
| `buildTree(items, idKey?, parentId?, childrenKey?)` | 扁平数组转树，父级缺失的节点作为根节点 |
| `diffRecord(before, after)` | 对比前后对象，仅保留实际变化字段，生成日志快照 |
| `exportExcel({ fileName, sheetName, columns, rows })` | 通用 Excel 导出：统一表头样式、冻结首行、文件名追加时间戳；已接入采购订单、销售订单、入库单、出库单、库存台账、应收、应付、退货管理、盘点管理、客户、操作日志、数据字典 |
| `availableQuantity(inventory)` | 可用库存 = `quantity - frozenQuantity - reservedQuantity`（不为负），出库、生成出库与报损只消耗可用部分 |
| `formatBatchNo(now, seq)` | 生成 `P{yyyyMMdd}{三位序号}` 批次号；当日已用序号由模型层 `currentBatchSeq`（`src/models/inbound`）读取 `stockIns` 计算，避免工具层反向依赖模型层形成循环引用 |
| `buildBatchDates(now, category)` | 按品类保质期推算批次生产日期与到期日 |
| `isExpiringSoon(expiryDate)` | 到期日距今 ≤ 30 天（含已过期）返回 `true` |
| `dayjs` | 统一导出的日期库实例 |

`diffRecord` 的判定规则：

- 忽略 `createdAt`、`updatedAt`、`children`；
- 前后值均为空（`undefined` / `null` / 空字符串）时跳过；
- `Date` 按时间戳比较；
- 数组通过 `isJSONArray + isEqual` 判断内容是否一致；
- 仅将变化字段写入 `{ before, after }`。

### 8.2 Hooks

| Hook | 方法 | 说明 |
| --- | --- | --- |
| `useAuth` | `getAuth()`、`setAuth()`、`removeAuth()` | 基于 `useLocalStorage` 读写 `auth`，保存用户、角色、菜单与权限 |
| `useFeedback` | `useMessage()`、`useNotification()`、`useMessageBox()` | 统一消息、通知、确认框/输入框的文案与时长 |
| `useValidator` | `required()`、`array()`、`chinese()`、`alphanumeric()`、`selected()`、`phone()` | 生成 Element Plus 表单校验规则 |

`useMessageBox().confirm()` 默认文案为「此操作不可恢复，确定删除吗？」；`prompt()` 默认标题为「温馨提示」。

### 8.3 `src/responses/index.ts`

| 导出 | 说明 |
| --- | --- |
| `ResponseApi<T>` | `{ code, data, message }` 统一响应结构 |
| `HTTP_CODE` | 200 / 201 / 204 / 400 / 401 / 403 / 404 / 500 |
| `RESPONSE_MESSAGE` | 创建成功、更新成功、资源不存在、服务器错误 |
| `responseData<T>()` | 创建初始响应对象（`code: 200`、`data: null`） |

### 8.4 `src/constants/index.ts`

| 常量 | 说明 |
| --- | --- |
| `MENU_KEY` | 模块标识（home、supplier、supplier-management、goods、user、role、menu、permission、department、log、dictionary、finance、receivable、payable、receipt、payment、reconciliation 等） |
| `MENU_PATH` | 模块中文名称 |
| `PERMISSION_CODE` | 页面与按钮权限编码，格式为 `模块:add` / `模块:edit` / `模块:review` |
| `DICT_DATA` | 业务字典 |
| `GOODS_SHELF_LIFE` / `SHELF_LIFE_DEFAULT` / `EXPIRY_WARNING_DAYS` | 品类保质期天数（手机数码 730 / 家用电器 1825 / 电脑办公 1095 / 服饰鞋帽 3650 / 食品饮料 180）、默认 365 天、临期阈值 30 天 |
| `SUPPLIER_INFO` | 供应商等级、类型、状态 |
| `TABLE_COLUMN` | 通用表格字段 key、label、width |
| `BUTTON_ATTR` | 按钮文案与图标 |
| `COMPONENT_NAME` | 表单可用的公共组件映射 |
| `COMPONENT_REF` | 组件 ref 名称（`detailRef`、`formRef`、`writeRef`） |
| `DEFAULT_USER` | 默认账号、密码、邮箱后缀 |
| `DEBOUNCE_TIME` / `DELAY_TIME` | 防抖时间 / 提示与跳转延迟 |
| `STATUS_TEXT` | 启用、停用 |

### 8.5 全局类型

`src/types/global.d.ts` 定义了项目通用类型：

- `Nullable<T>`、`Optional<T>`、`Arrayable<T>`、`Recordable<T, K>`；
- `PrimaryKey = "id"`；
- `CommonExpose<T>`：弹窗组件统一的 `open(row?)` 暴露类型；
- `DictOptions`：下拉选项结构。

---

## 9. 业务模块详解

### 9.1 登录模块 `views/login`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 员工/供应商登录页签、登录表单、验证码校验、登录成功写入鉴权信息、重置数据库、记住登录自动跳转 |
| `components/Captcha.vue` | Canvas 绘制验证码，支持点击刷新，`defineExpose({ refresh })` |
| `components/Animated.vue` | 登录页卡通形象动画：眼睛跟随鼠标、输入密码时遮眼、随机眨眼 |
| `components/Eye.vue` / `Pupil.vue` | 眼球与瞳孔组件，基于鼠标位置计算偏移 |
| `components/helpers/index.ts` | 鼠标位置与瞳孔偏移计算 |

关键逻辑：

- 登录表单外层使用 `ElTabs` 切换「员工登录 / 供应商登录」，两个页签共用验证码与记住我，切换页签会清空表单；
- 员工登录使用 `db.users.get({ account, password })`，并汇总角色、菜单、权限；
- 供应商登录使用 `db.supplierUsers.get({ account, password })`，按 `supplierId` 关联 `db.suppliers` 取供应商名称，并把 `supplierId` 写入鉴权信息；供应商暂不参与菜单与权限控制，登录后进入「工作台」；
- 验证码在前端比对，忽略大小写；
- 员工登录成功写入 `useAuth` 的 `auth` 状态并跳转首页，供应商登录跳转工作台；
- 首次进入且无鉴权信息时调用 `initDexie()`；
- 「重置数据库」仅在员工页签展示，删除 IndexedDB 并刷新页面。

### 9.2 首页模块 `views/home`

| 组件 | 职责 |
| --- | --- |
| `Metric.vue` | 八张指标卡：今日销售订单数、今日销售额、库存总量、库存预警 SKU 数 + 应收未收、应付未付、逾期应收笔数、逾期应付笔数 |
| `Sale.vue` | 销售趋势折线图：按所选月份生成波动的「预计」线与「实际」线，实际线在预计值上下浮动（当月只画到今天） |
| `Rank.vue` | 销量 TOP5 柱状图与销售额 TOP5 环形图，按月份生成榜单，月份默认当月（未来月份禁用） |
| `helpers/index.ts` | 按需注册 ECharts 组件，导出 `VChart`；`helpers/business.ts` 生成经营指标，`helpers/finance.ts` 生成资金指标，`helpers/chart.ts` 生成趋势与榜单数据 |

数据特征：

- 首页为演示数据，统一由 `@faker-js/faker` 生成，不读取业务单据：种子单据只有 5 张销售订单、3 张应收、3 张应付，真实聚合会得到「今日 0 单」与单商品榜单，演示效果差；
- 随机种子由日期（指标）或月份（趋势、榜单）决定：同一天/同一月份反复刷新数值不变，切换月份自动换一套数据，便于截图对比；
- 指标内部自洽：今日销售额 = 今日订单数 × 客单价（120~300 元）；榜单销售额 = 销量 × 商品池售价，避免出现「销量低但金额畸高」；
- 榜单商品名取自固定商品池（iPhone 16、小米 15 Pro、海尔冰箱等），只随机销量与金额；趋势的「预计」线用正弦节律 + 小幅噪声生成整月起伏，「实际」线在预计值上下浮动 ±18%，两条线互相穿插而非水平线。

### 9.3 供应商模块 `views/supplier`

| 文件 | 职责 |
| --- | --- |
| `App.vue` | 订阅 `suppliers`、`contacts`、`contracts`、`supplierUsers` 四张表 |
| `List.vue` | 列表、关键字筛选、列筛选、导入/导出/模板下载、操作入口（审核/详情、编辑、生成账号、停用/终止/恢复合作） |
| `Write.vue` | 新增/编辑供应商，内嵌联系人与合同可编辑表格 |
| `Detail.vue` | 详情与审核，按状态展示「通过 / 驳回」及「停用 / 终止 / 恢复合作」 |
| `Level.vue` | 供应商等级星级与积分说明浮层 |
| `helpers/index.ts` | 列配置、初始值、唯一性校验、主子表同步、审核、状态流转、生成账号、日志 |
| `helpers/excle/index.ts` | Excel 导入、导出、模板下载 |

核心规则：

- 唯一字段：编码、名称、地址、税号、银行账号；
- 编码为空时自动生成 `GYS${unix}`，冲突时追加序号；
- 联系人手机号在列表内与数据库内均需唯一；
- 主表与子表在同一事务内保存；
- 审核通过后状态变为「合作」，等级保底为「正常」；
- 驳回必须填写原因，前端与接口层双重校验；
- 状态流转 `changeSupplierState`：合作 → 停用、合作/停用 → 终止、停用 → 恢复合作；终止为终态；待审/驳回不可直接停用或终止；
- 停用/终止前置校验：该供应商无在途采购订单（待确认/待发货/部分发货/已发货/部分收货）且无未结清应付（非已结清且 `amount > paidAmount`），命中时返回 400 并提示具体单号；
- 停用/终止原因必填并写入档案 `reason`（详情以「状态说明」展示），恢复合作清空原因；终止额外二次确认；分别写入「停用供应商 / 终止供应商 / 恢复合作」日志；
- 「合作」状态供应商可一键生成门户账号，账号规则为 `supplier_{id}`、默认密码取 `DEFAULT_USER.PASSWORD`，已生成账号的按钮隐藏以避免重复生成，生成动作写入操作日志；
- 子表操作使用独立业务类型记录日志，避免字段标签冲突。

### 9.4 商品模块 `views/goods`

| 文件 | 职责 |
| --- | --- |
| `App.vue` | 订阅 `goods` 表 |
| `List.vue` | 商品列表、分类/状态筛选、详情/编辑入口 |
| `Write.vue` | 商品基础信息 + SKU 规格表格 |
| `Detail.vue` | 商品详情与 SKU 列表 |
| `helpers/index.ts` | 唯一性校验、SKU 查询、商品与 SKU 增量同步、日志 |

核心规则：

- 商品名称唯一；
- SKU 校验规格必填、单位必选、规格 + 单位组合不重复；
- 已分配给 SKU 的商品不允许停用；
- SKU 写操作采用增量同步：删除被移除项、更新保留项、插入新增项；
- 删除 SKU 前校验引用：若被删 SKU 已被采购订单明细、平台库存、入库明细、采购申请明细、询价明细、发货明细、出库明细、销售订单明细、销售退货明细、采购退货单、货架库位或盘点明细引用，则整体拒绝保存（返回 400），避免产生外键悬空数据；
- 商品与 SKU 日志分开记录，SKU 新增/删除仅记录操作类型，编辑保留变更快照。

### 9.5 用户、角色、菜单、权限、部门

这五个模块结构高度一致，均采用「List + Write（+ Detail）」模式：

| 模块 | 特有规则 |
| --- | --- |
| 用户 | 账号字母数字且不能以数字开头；姓名仅中文；手机号格式校验；默认用户（id=1）不可重置密码；支持头像图标选择 |
| 角色 | 名称仅中文；菜单与权限通过 `TreeSelect` 多选；超级管理员角色（id=1）编辑时禁止修改菜单与权限；已分配用户不允许停用 |
| 菜单 | 标识字母数字；名称仅中文；父级不能选择自身；存在子菜单或已分配角色不允许停用；图标使用 `flagpack` 选择器 |
| 权限 | 编码规则随父级动态变化：顶层仅小写字母，子级必须为 `父编码:动作`；存在子权限或已分配角色不允许停用 |
| 部门 | 名称仅中文；已分配给用户不允许停用 |

### 9.6 操作日志模块 `views/log`

| 文件 | 职责 |
| --- | --- |
| `App.vue` | 倒序订阅 `logs` 表 |
| `List.vue` | 业务类型/操作类型/操作人关键字检索，操作类型彩色标签 |
| `Detail.vue` | 日志详情与变更内容展示 |
| `Content.vue` | 变更前后字段对照表 |
| `helpers/index.ts` | 日志列配置、业务模块列映射、字段中文标签、值格式化 |

核心逻辑：

- `MODULE_COLUMN` 按 `bizType` 选择对应模块的字段标签（财务日志用中性字段表 `COLUMN_FINANCE`，避免应收日志显示「应付金额」）；已覆盖全部会写日志的业务类型（含询价管理、库存管理、供应商商品、供应商报价），新增业务类型时必须同步登记，否则详情会回退显示英文字段名；
- `labelMap()` 将 `KEY / LABEL` 转换为「字段名 → 中文名」；
- `formatValue()` 对状态、图标、数组做特殊渲染，财务金额与未结余额按 `formatMoney` 展示（非数字兜底 `-`）；
- 变更表展示字段中文名、变更前值（红色）、变更后值（绿色）。

### 9.7 字典模块 `views/dictionary`

只读展示 `DICT_DATA` 中的五类字典，通过 `Tabs + Table` 渲染，标签内显示条目数量。

### 9.8 我的商品（供应商门户）`views/my-goods`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 复用平台 `Layout`（左侧菜单、面包屑、退出系统），按 `auth.supplierId` 订阅本供应商商品 |
| `components/List.vue` | 我的商品列表、关键字筛选、类目/状态列筛选、新增/编辑入口、状态开关 |
| `components/Write.vue` | 新增/编辑供货商品弹窗表单，提交前校验货号唯一 |
| `components/helpers/index.ts` | 字段与标签映射、初始值、新增/编辑/状态切换（含货号唯一校验与操作日志） |

关键逻辑：

- 数据按 `supplierId` 隔离，供应商只能看到并维护自己的供货商品；
- 货源与平台 SKU 通过 `goodsId` + `skuId` 主键关联，且每个供应商都有按主营类目匹配的货源：平台收货时按 `skuId` 优先扣减对应供应商的可供库存，到货退回确认时同事务回补；历史无主键数据回退「名称 + 规格」匹配，匹配到后顺带回填主键；
- 左侧菜单来自常量 `SUPPLIER_MENU`，新增供应商页面时在此追加即可，不影响员工菜单；
- 供应商账号不显示「修改密码」（该操作面向员工账号）；
- 货号在同一供应商下唯一，重复时返回「货号已存在」；
- 新增、编辑、启用/停用均写入操作日志（`bizType` 为「供应商商品」）；停用商品保留数据以便随时恢复，不提供物理删除；
- 未使用供应商账号登录时提示并跳回登录页。

### 9.8.1 工作台（供应商门户）`views/my-home`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 供应商登录校验，按 `auth.supplierId` 订阅采购订单、订单明细、询价单、报价单、退货单与供货商品 |
| `components/Dashboard.vue` | 欢迎条、4 张指标卡、报价/订单/履约三组待办、可供库存偏低与最近订单 |
| `components/helpers/index.ts` | 待办聚合纯函数：待报价筛选、订单分组、在途超期、本月退货与中标金额、可供库存偏低筛选 |
| `components/types/index.ts` | 组件 Props 类型 |

待办聚合口径（全部实时计算，不新增数据表）：

| 板块 | 数据来源 | 口径 |
| --- | --- | --- |
| 待报价 | `inquiries` + `quotes` | 状态「待报价」、邀约含本供应商、未提交报价且未过截止时间；截止 48 小时内标记「即将截止」 |
| 待确认 | `purchaseOrders` | 本供应商、状态「待确认」 |
| 待发货 | `purchaseOrders` | 状态「待发货」 |
| 在途 | `purchaseOrders` | 状态「已发货 / 部分发货 / 部分收货」，展示最新批次物流与预计到货日，超期标红 |
| 本月退货 | `returnOrders` | 本供应商、当月创建，展示单数与数量合计，仅作提醒不计入待办 |
| 可供库存偏低 | `supplierGoods` | `stock ≤ minOrder`（含零库存）；口径为供应商自维护的可供量，与平台仓库存无关 |
| 本月新增中标金额 | `quotes` + `inquiries` | 中标询价的 `awardAmount`，按报价时间归属当月 |

关键逻辑：

- 待办总数 = 待报价 + 待确认 + 待发货；退货与可供库存偏低属于「提醒」，不计入待办数；
- 首页不提供任何跳转按钮，处理动作在「我的报价 / 我的订单」完成；
- 左侧菜单来自常量 `SUPPLIER_MENU`，工作台为供应商门户首个菜单，`MENU_KEY.MY_HOME` 同时用于登录后默认跳转。

### 9.8.2 履约与对账（供应商门户）`views/my-deliveries`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 供应商登录校验；按 `supplierId` 订阅采购订单、订单明细，并用 `filter` 订阅本供应商退货单与入库明细 |
| `components/List.vue` | 口径说明、4 张指标卡、订单履约台账、差异退货单与可供库存变动记录 |
| `components/Detail.vue` | 履约详情弹窗：订单信息、行级应收/实收/差异、收货入库记录、差异退货 |
| `components/helpers/index.ts` | 订单数量汇总、按时判断、指标统计、变动流水合并与列配置 |
| `components/types/index.ts` | Props 与台账行、变动行类型 |

关键逻辑：

- 应收 = 订单明细 `quantity` 合计，实收 = 平台收货回写的 `receivedQuantity` 合计，差异 = 应收 - 实收；未收货订单的实收与差异显示 `-`；
- 按时收货 = `receivedAt` 不晚于 `expectDate`（按天比较）；按时率与数量准确率只统计已收货订单；
- 「履约中订单」指标卡统计本供应商状态「待确认 / 待发货 / 已发货 / 部分发货 / 部分收货」的订单，确保分批履约与部分收货订单均可见；
- 差异退货单来自平台收货时的差异退货（`returnOrders`），供供应商查看处理状态，退货数量不重复扣减可供库存；
- 可供库存变动不新增表：合并收货入库（`stockIns`，正数）与差异退货（`returnOrders`，负数）后按时间倒序展示；
- `returnOrders`、`stockIns` 已建 `supplierId` 索引（`returnOrders` 同时建立 `state` 索引），页面使用 `where("supplierId")` 过滤；
- 页面只读，不提供写操作。

### 9.8.3 我的绩效（供应商门户）`views/my-performance`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 供应商登录校验，按 `supplierId` 订阅绩效考核记录 |
| `components/List.vue` | 页头说明、最新周期看板、历史考核记录与详情入口 |
| `components/Score.vue` | 仪表盘总分与等级、五维得分进度（含权重与口径）、履约客观指标、扣分依据 |
| `components/Detail.vue` | 历史周期详情：考核信息、客观指标、五维得分表、扣分依据 |
| `components/helpers/index.ts` | 得分明细、扣分依据、等级规则、得分配色，复用平台绩效的权重与标签配色 |

关键逻辑：

- 只读展示 `performances`，按 `period` 倒序，首条为最新考核；不新增表、不提供写操作；
- 五维权重重用平台打分规则：报价响应 15%、中标表现 15%、价格竞争力 20%、交付履约 25%、质量与服务 25%；
- 扣分依据由考核字段推导：拒单与逾期未发货每单扣 5 分（上限 30 分）、承诺未达成与数量差异按权重折算、中标偏少与报价溢价说明客观得分；
- 等级配色与平台「供应商绩效」一致，无考核记录时展示空状态。

### 9.8.4 财务对账（供应商门户）`views/my-finance`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 按 `auth.supplierId` 订阅本供应商的应付账款、付款单与付款核销明细（`anyOf` 精确查询） |
| `components/List.vue` | 汇总卡、应付对账单（关键字/逾期/状态筛选）、回款记录与核销笔数统计 |
| `components/Detail.vue` | 应付详情：应付信息、发票与收款账户、该应付的回款核销记录 |
| `components/helpers/index.ts` | 列配置、回款状态标签、未回款计算，状态与金额口径复用平台财务 |

关键逻辑：

- 供应商端只读：回款与核销由平台财务在「实付管理」登记，供应商端通过同一批 `payables / payments / paymentItems` 实时联动，不产生新单据；
- 应付金额口径与平台一致（订单完成时 `∑实收数量 × 采购单价`）；未回款 = `amount - paidAmount`；逾期复用 `isOverdue` 派生标签；
- 数据隔离：全部查询以 `supplierId` 为条件，非供应商账号由 `Layout` 拦截跳转登录页；
- 供应商菜单来自 `SUPPLIER_MENU`（id 7），不参与权限控制，无需权限种子。

### 9.9 询价管理（平台采购）`views/inquiry`
| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅询价单、询价明细、报价单、报价明细、供应商、商品与 SKU |
| `components/List.vue` | 询价列表、关键字筛选、按状态动态渲染操作列（比价/详情/编辑/取消/生成采购申请）、进入页面触发过期询价自动关单、状态列「已过期」标记 |
| `components/Write.vue` | 新增/编辑询价单：标题、截止时间、邀约合作供应商、商品行（SPU → SKU → 单位联动） |
| `components/Compare.vue` | 询价详情、报价汇总、比价矩阵、采纳定标、取消原因与关闭时间展示 |
| `components/helpers/index.ts` | 列配置、初始值、编码生成、新增/编辑/取消/自动关单/定标、定标转采购申请、日志 |

关键逻辑：

- 询价单状态机：`待报价 → 已定标 / 已取消`；已定标与已取消为终态；
- 邀约供应商仅可选择「合作」状态供应商；商品行来自平台 `goods + skus`，保存名称/规格/单位快照；
- 已收到报价后禁止编辑商品行（列表按钮置灰 + 接口二次校验）；
- 定标校验中标供应商必须已提交报价，且必须在该询价单的邀约供应商（`supplierIds`）范围内，未受邀供应商不能定标；写入 `awardSupplierId` 与 `awardAmount = 报价总额`；
- 定标额外校验报价未截止（`deadline`），过期即拒绝；比价弹窗对过期单隐藏采纳按钮并展示「已截止」；
- 进入列表页执行 `closeExpiredInquiries()`：把「待报价」且已过截止时间的询价单自动置为已取消，写 `cancelReason = 报价截止自动关闭` 与 `closedAt`，逐条写「自动关闭询价」日志，状态列追加「已过期」Tag；
- 人工取消写 `cancelReason = 人工取消` 与 `closedAt`，详情头部展示取消原因与关闭时间；
- 已定标询价单可一键「生成采购申请」：按中标报价构造申请商品行，写入中标供应商、中标单价、数量与来源询价/报价（`inquiryId`、`inquiryCode`、`quoteId`），申请状态为「待审核」；
- 同一询价单只允许生成一次（申请行 `inquiryId` 计数校验），生成后自动跳转采购申请页；生成后不可改选其他供应商或改价；
- 新增/编辑/取消/自动关单/定标/生成采购申请写入操作日志（`bizType` 为「询价管理」）。

### 9.10 我的报价（供应商门户）`views/my-quotes`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 按 `auth.supplierId` 订阅被邀约询价单、询价明细与本供应商报价 |
| `components/List.vue` | 报价列表、状态筛选、报价/修改报价/查看入口 |
| `components/Write.vue` | 报价弹窗：只读商品行 + 单价/供货周期/备注，实时汇总总额 |
| `components/helpers/index.ts` | 状态推导、报价查询、覆盖式保存、日志 |

关键逻辑：

- 数据范围：`inquiries.supplierIds` 包含当前供应商的记录，其他询价单不可见；
- 供应商状态由数据推导：已取消 → 已取消；已定标 → 中标/未中标；存在报价 → 已报价；否则待报价；
- 保存时同一事务内新增或覆盖报价单并重建明细，更新 `totalAmount` 与 `quotedAt`；
- 超过截止时间、已定标、已取消或未被邀约时弹窗只读并提示原因；
- 报价提交/修改写入操作日志（`bizType` 为「供应商报价」）。

### 9.11 供应商绩效（平台采购）`views/performance`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅绩效考核单与供应商 |
| `components/List.vue` | 考核列表、周期/供应商筛选、详情与重新考核入口 |
| `components/Write.vue` | 新增考核 / 重新考核：客观指标预览、人工评分、综合得分与等级实时计算 |
| `components/Detail.vue` | 只读考核详情、客观指标、五维权重与得分明细 |
| `components/helpers/index.ts` | 列配置、权重、周期统计、算分、保存、等级回写与日志 |

关键逻辑：

- 客观指标按询价单 `createdAt` 归属自然月统计：邀约、报价、中标次数与可比询价平均溢价率；
- 五维权重固定：报价响应 15%、中标表现 15%、价格竞争力 20%、交付履约 25%、质量与服务 25%；
- 交付履约改为订单驱动：统计周期内 `state = 已完成` 且 `receivedAt` 落在当月的采购订单；日期比较统一按天，按时指 `receivedAt ≤ expectDate`，数量准确率 = `min(1, Σ实收 / Σ订单)`；
- 供应商发货时填写的预计到货日纳入履约：有承诺样本时 `交付履约分 = round(50 × 按时收货率 + 20 × 承诺达成率 + 30 × 数量准确率)`，承诺达成指 `receivedAt ≤ estimatedArrival`；无承诺样本时回退 `round(70 × 按时收货率 + 30 × 数量准确率)`；
- 履约异常纳入交付分：周期内拒单数与超期望到货日仍未发货数各按每单 5 分扣减，最多扣 30 分；无已完成订单但有履约异常时以 80 为基线扣分；
- 周期内既无已完成订单也无履约异常时交付履约分仍为人工输入；存在履约数据时新增/重新考核页面禁用该输入框并标注「自动」，同时展示已完成订单、按时收货、承诺到货、承诺达成、拒单、逾期未发货与数量准确率快照；
- 交付履约分展示来源提示：自动计算、重新考核沿用上次人工评分（标注分值）或新增默认 80 分；
- 无邀约、无报价或无可比报价时对应客观分按中性 60 分兜底，避免「未参与」高于「参与未中标」；
- 零业务周期（无询价、无报价、无中标、无订单、无履约异常）不允许发起或保存考核，避免默认分被误评为高等级；
- 考核周期禁止选择未来月份，保存时再次校验；
- 重新考核存在更正窗口：当前月可正常考核，上月仅允许在次月前 5 天补录或更正，更早周期只读；重新考核必须填写不少于 10 个字的更正原因，保存前二次确认；
- 仅当前月考核回写 `suppliers.level`；历史周期更正只更新考核记录，不改供应商当前等级；
- 保存时重新计算客观分与综合得分，并按综合得分回写 `suppliers.level`；
- 同一供应商同一周期唯一，新增重复时提示使用「重新考核」；重新考核仅更新原记录；
- 新增、更新考核写入「供应商绩效」日志，等级变化额外写入「供应商档案 / 绩效评级」日志。

### 9.12 采购申请（平台采购）`views/requisition`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅采购申请、申请明细、供应商、商品与 SKU |
| `components/List.vue` | 申请列表、编码/标题关键字检索、状态筛选、审核（随状态动态切换为审核/详情）、编辑/生成采购订单/取消 |
| `components/Write.vue` | 新增/编辑申请：申请信息 + 商品行（供应商 → 商品 → 规格 → 数量/单价联动），实时汇总预估金额；询价来源行锁定供应商/商品/规格/单价 |
| `components/Detail.vue` | 申请详情与审核：通过 / 驳回（驳回原因必填）；商品行展示来源询价 |
| `components/helpers/index.ts` | 列配置、初始值、编码生成、新增/编辑/审核/拆单生成订单/取消、询价来源校验、日志 |
| `spec.md` | 模块规格：字段、状态机、页面、校验、日志与验收 |

关键逻辑：

- 状态机：`待审核 → 已通过 → 已生成订单`，`待审核 → 已驳回 → 修改重提 → 待审核`，`待审核/已通过 → 已取消`（终态）；待审核可编辑可审核可取消，已通过可生成订单可取消，已驳回可编辑重提（保存后重置为待审核并清空审核痕迹），已生成订单与已取消只读；仅已通过可生成订单；「已生成订单」在该申请下所有订单均取消/拒绝后由系统自动回退为「已通过」，可重新生成；
- 申请编码自动生成 `SQ{unix}`，冲突时追加序号；申请人、状态、预估金额由系统写入；
- 商品行校验：建议供应商仅「合作」供应商，且必须经营所选商品品类（按 `supplier.categories` 过滤商品下拉，切换供应商时自动清空不匹配商品）；商品与规格联动带出名称/规格/单位、数量为正整数、单价 > 0、同一 SKU 不重复、至少 1 行；后端保存时再次校验供应商与商品品类；
- 询价来源行锁定：由询价定标生成的申请行（含 `inquiryId`）在前端禁用供应商/商品/规格/单价，仅可调整数量，且禁止追加手工行与删除来源行；后端保存时二次校验「已定标 + 中标供应商 + 商品在询价明细内 + 报价属于中标供应商 + 单价等于中标单价」，不满足一律 400；
- 申请与明细在同一事务内写入，编辑采用覆盖式重建明细；
- 生成采购订单按申请行 `supplierId` 分组，每个供应商一张订单，订单编码 `CG{unix}{序号}`，订单与明细、申请状态在同一事务内落库；
- 申请与订单分别写入「采购申请」「采购订单」日志；
- 取消申请：仅「待审核」与「已通过」可取消（已生成订单存在下游单据、已驳回为终态均被后端拦截），列表「取消」按钮（`requisition:edit` 权限）二次确认后将状态置为「已取消」终态并写日志，已取消单据操作列仅保留「详情」。

### 9.13 采购订单（平台采购）`views/order`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅采购订单、订单明细、供应商、入库单与退货单 |
| `components/List.vue` | 订单列表、供应商下拉与关键字检索、状态筛选、编辑/取消/收货/完成入口 |
| `components/Detail.vue` | 订单详情、对账汇总卡片、行级对账明细（累计已入库/已退/剩余未收/差异率）、入库/退货记录、物流信息与各节点时间 |
| `components/Edit.vue` | 待确认订单编辑：期望到货日、逐行数量与单价，实时计算小计和订单总额 |
| `components/Receive.vue` | 收货登记（支持分批）：展示最新批次物流与到货承诺；逐行展示已收/本批/订单数量，本批默认等于已发未收；勾选「剩余按短收结案」后按短收差异生成退货单，存在差异时必填差异原因 |
| `components/helpers/index.ts` | 列配置、明细查询、编辑、取消、收货与入库/退货生成、完成、日志 |

关键逻辑：

- 状态机：`待确认 → 待发货 →（部分发货）→ 已发货 →（部分收货）→ 已收货 → 已完成`，`待确认 → 已拒绝`，`待确认/待发货 → 已取消`；「部分收货」可由已发货、部分发货或部分收货订单收货产生，后续发货不覆盖收货进度；
- 待确认编辑与取消：仅待确认可编辑期望到货日、明细数量与单价，数量为正整数、单价大于 0、SKU 不重复，保存后重算总额并覆盖重建明细；待确认/待发货可二次确认取消为终态；按钮使用 `order:edit` 权限；
- 供应商全拒回退：供应商在门户拒绝订单后，同事务按「未取消且未拒绝」重算来源申请的有效订单数，降为 0 时申请回退为「已通过」（`orderCount = 0`）并写入「采购申请 / 订单拒绝回退」日志，使平台可以直接重新生成采购订单；
- 取消回退来源申请：取消订单与申请回退在同一事务（`purchaseOrders + requisitions`）内完成，统计同申请下除本单外「未取消且未拒绝」的有效订单数——仍大于 0 时申请保持「已生成订单」并刷新 `orderCount`，等于 0 时回退为「已通过」允许重新生成采购订单，避免需求因订单取消而永久挂空；申请单同步记录「订单取消回退」日志；生成订单的幂等校验同样只统计「未取消且未拒绝」的订单，保证回退后的申请能真正重新下单；
- 支持分批收货：「已发货」「部分发货」与「部分收货」订单均可登记收货，本批实收数量为 `0 ~ 已发未收` 的整数（已发未收 = `shippedQuantity − receivedQuantity`），未发数量不得提前入库；`receivedQuantity` 在多次收货间逐行累加，收货明细行必须与订单明细逐行一一对应；本批实收全为 0 且短收结案时需二次确认；
- 收货弹窗展示物流公司、运单号、期望到货日与预计到货日，预计到货日晚于期望到货日时提示交付风险；逐行展示「已收 / 本批 / 订单」数量，底部汇总「已收 / 本批 / 订单」；
- 短收结案：当本批收货后仍有剩余未收时，可勾选「剩余按短收结案」，将剩余未收数量按短收差异生成退货单并将订单结案为「已收货」；存在短收差异时差异原因必填（≤200 字）；
- 收货在同一事务内：累加逐行 `receivedQuantity`，收齐或结案则订单改为「已收货」并记录 `receivedAt`，否则订单进入「部分收货」；
- 每行本批实收 `> 0` 生成**待入库**采购入库单 `RK{unix}{序号}` 及库位级明细（预分配库位、批次号与到期日），收货阶段只扣供应商可供库存、不写库位与库存台账，需在入库管理确认入库后才累加；
- 订单完成前校验该订单是否仍有「待入库」入库单（事务内外双重拦截），存在时拒绝完成并提示先确认入库；
- 仅在「短收结案」时按剩余差额生成采购退货单 `TH{unix}{序号}`，记录差异原因，来源标记为「短收差异」；短收货物从未入库，因此只登记差异数量、不扣减库存台账与累计退货；
- 订单详情对账：按 SKU 聚合 `stockIns`（累计已入库）与 `returnOrders`（累计已退，含短收差异 + 到货退回），展示整单汇总卡片（订单总量 / 已入库 / 已退货 / 剩余未收）与行级对账列（累计已入库 / 累计已退 / 剩余未收 / 差异率），数据随 liveQuery 自动刷新；
- 仅「已收货」可完成，完成后写入 `completedAt` 并进入绩效交付统计范围；
- 「已拒绝」订单支持重新下单：弹窗选择「合作」状态供应商后，按原订单明细与单价生成一张新的「待确认」订单，新订单记录 `sourceOrderId` 指回原订单，原订单保留拒绝记录继续参与绩效扣分；同一张被拒订单只允许派生一次（重复操作被拦截），且同事务把来源申请回写为「已生成订单」并刷新有效订单数；
- 收货、完成、重新下单写入「采购订单」日志；入库单与退货单分别写入「采购入库」「采购退货」日志。

### 9.14 我的订单（供应商门户）`views/my-orders`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 按 `auth.supplierId` 订阅本供应商订单，非供应商账号提示并跳回登录页 |
| `components/List.vue` | 订单列表、状态筛选、确认/拒绝/发货入口 |
| `components/Detail.vue` | 订单详情、商品明细、物流与拒绝原因 |
| `components/Ship.vue` | 分批发货弹窗：逐行订单数量/累计已发/本批发货，物流公司、运单号、预计到货日 |
| `components/helpers/index.ts` | 状态标签、确认/拒绝/发货（含供应商归属校验）、日志 |

关键逻辑：

- 数据隔离：仅订阅 `purchaseOrders.supplierId = auth.supplierId` 的订单，接口层再次校验供应商归属，越权返回「无权操作其他供应商的订单」；
- 明细隔离：订单明细按本供应商订单主键 `orderId.anyOf` 查询、询价单按多值索引 `supplierIds.equals(supplierId)` 查询、退货与收货入库按 `supplierId` 索引查询，页面内存中不再出现其他供应商的数据；
- 仅「待确认」可确认/拒绝，拒绝原因必填；确认写入 `confirmedAt`；拒绝在 `purchaseOrders + requisitions` 事务内完成：重读订单复核状态后置为「已拒绝」，并按「未取消且未拒绝」重算来源申请的有效订单数——降为 0 时申请回退为「已通过」（恢复「生成采购订单」入口，避免全拒后需求永久挂空），否则仅刷新 `orderCount`；回退同时写入「采购申请」日志（操作类型「订单拒绝回退」）；
- 「待发货 / 部分发货」以及仍有未发数量的「部分收货」可发货；逐行本批数量不得超过剩余可发，每次生成 `shipments + shipmentItems` 批次与明细并累加 `shippedQuantity`，本批物流与预计到货日必填；发货在同一事务内**重读订单与明细**，重复提交或并发批次会按最新已发数量重新对账后拦截，避免超发与进度覆盖；
- 尚未收货时全部发齐进入「已发货」、未发齐进入「部分发货」；已有收货时保持「部分收货」，全部发齐后发货入口自动隐藏；订单主表记录最新一批 `shippedAt/carrier/trackingNo/estimatedArrival`，发货不直接增加平台库存；
- 确认、拒绝、发货写入「采购订单」日志，操作人为供应商名称。

### 9.15 库存管理（仓储物流）`views/inventory`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅平台库存台账与货架库位 |
| `components/List.vue` | 顶部库存汇总卡片（含可用/冻结/预警）+ 关键字检索 + 预警筛选 + 库存台账表格 |
| `components/Safety.vue` | 设置安全库存弹窗（非负整数，写入操作日志） |
| `components/Freeze.vue` | 冻结/解冻弹窗：数量正整数、原因必填（≤100 字），校验可用量与冻结量 |
| `components/Detail.vue` | 库存明细弹窗：库位分布 + 批次明细（按到期日升序，临期红色标记）+ 出入库流水（按时间倒序） |
| `components/helpers/index.ts` | 库存列配置（同时供日志字段映射复用）、预警判断、冻结/解冻、安全库存更新、库位分布/批次/流水查询 |
| `components/types/index.ts` | 组件 Props 类型、库位分布与流水行类型 |

关键逻辑：

- 库存管理只保留平台库存台账，入库单、退货单的明细已迁移至「入库管理」，避免两处重复维护；
- 平台库存以 SKU 为唯一维度，展示商品、规格、单位、当前库存、可用库存、冻结数量、预占数量、未上架、最近到期（临期红色标签）、安全库存、库存状态、累计入库、累计出库、所在库位与更新时间；
- 累计口径：`当前库存 = 累计入库 - 累计出库`，入库确认、盘盈计入累计入库，销售/领用/报损出库、盘亏、库位报损移出及到货退回等库存减少统一计入累计出库；`totalReturned` 仅作退货统计，不重复参与恒等式；
- 可用口径：`可用库存 = 当前库存 - 冻结数量 - 预占数量`，冻结为人工锁货、预占为客户订单承诺；冻结/解冻在事务内重读台账校验数量，出库、生成出库与库位报损移出只消耗可用部分；权限 `inventory:freeze`，日志「冻结库存 / 解冻库存」；
- 未上架口径：`未上架 = 当前库存 - Σ 库位数量`，下架/调拨只改变库位分布，恒等式 `当前库存 = Σ 库位数量 + 未上架数量` 始终成立；
- 批次口径：入库明细带批次号、生产日期与到期日，批次号 `P{yyyyMMdd}{三位序号}`，到期日 = 入库日 + 品类保质期；库存列表取该 SKU 已入库批次中的最近到期日，距到期 ≤ 30 天标「临期」；
- 单据闭环：盘亏（盘点审核）与库位报损移出会自动生成「已出库」的报损出库单（对象分别为「盘点盘亏 · 盘点单号」「库位移出 · 货架名」），盘盈（盘点审核）会自动生成「已入库」的其他入库单，使「累计出库 = 已出库出库单合计」「累计入库 = 已入库入库单合计」始终可对账，杜绝无凭证增减；盘点自动生成的出库/入库单同时写入 `stocktakeId` + `stocktakeCode` 来源关联（详情页展示「来源盘点单」），可按单据反查盘亏/盘盈明细，不再只依赖备注文本；
- 顶部汇总卡片统计在库 SKU 数、当前库存、可用库存、冻结数量、预占数量、累计入库、累计出库与预警 SKU；
- 库存预警口径：`quantity ≤ safetyStock` 即标记「预警」，安全库存可在行操作中设置（`v-perm` 校验库存管理权限），修改写入操作日志「库存管理 / 设置安全库存」；
- 预警筛选提供「全部库存 / 仅看预警」两种视图；
- 关键字检索按商品名称/规格过滤；
- 「所在库位」汇总该 SKU 在货架中的全部库位编码（如 `A-1-1、A-1-3`），无摆放显示 `-`，库位维护见 9.17；
- 行操作「库存明细」弹窗可下钻查看：库位分布（仅统计 `quantity > 0` 的库位）、批次明细（仅「已入库」批次，按到期日升序）与出入库流水（入库仅取「已入库」入库单、出库仅取「已出库」出库单，按时间倒序，用于账实互校）；待入库/待出库明细不产生流水；
- 库存数量只由入库确认、出库确认、盘点审核、采购/销售退货确认与库位报损移出等业务动作改动，任何动作都在同一事务内同步库位与台账；冻结/解冻与下架/调拨只改可用量或库位分布，不改库存数量。

### 9.16 打分规则（平台采购）`views/performance-rules`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 使用采购管理菜单高亮并承载规则页 |
| `components/Rules.vue` | 规则页布局：权重卡片、规则明细表、交付专项、等级与示例、流程、口径边界 |
| `components/helpers/index.ts` | 规则配置：维度公式、交付子指标、等级动作、流程步骤与边界口径 |

关键逻辑：

- 五维权重直接读取 `views/performance` 的 `PERFORMANCE_WEIGHT`，等级区间读取 `PERFORMANCE_LEVEL`，避免规则页与考核算法不一致；
- 页面完整说明报价响应、中标表现、价格竞争力、交付履约、质量与服务的公式与数据来源；
- 交付履约专项拆解按时收货率、承诺达成率、数量准确率与拒单/逾期扣分，并说明有无承诺样本的两套公式；
- 等级表展示综合得分区间、等级标签与管理动作，并给出示例计算（默认示例综合 83.5 分、重点）；
- 口径与边界覆盖未来周期、零业务、同周期唯一、按天比较、承诺样本、无样本 60 分兜底、自动/人工切换与历史快照。

### 9.17 货架管理（仓储物流）`views/shelf`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅货架、库位、平台库存、商品与 SKU |
| `components/List.vue` | 顶部汇总卡片 + 左侧货架列表（含占用进度）+ 右侧库位网格 + 新增/编辑货架入口 |
| `components/Grid.vue` | 按层×列渲染库位网格，并提供上架 / 调整数量 / 下架 / 调拨 / 报损移出弹窗 |
| `components/Write.vue` | 新增/编辑货架：编码、名称、绑定分类、层数、列数与备注 |
| `components/helpers/index.ts` | 列配置、初始值、库位编码生成、货架与库位写入、日志 |
| `components/types/index.ts` | 组件 Props 与库位弹窗表单类型 |

关键逻辑：

- 一个货架绑定一个商品分类，按 `layers × columns` 生成库位，编码规则 `{货架编码}-{层号}-{列号}`；
- **层号方向从下往上**：第 1 层为最底层，网格渲染时最高层在最上方、第 1 层在最下方；
- 一个库位最多摆放一个 SKU，一个 SKU 可分散摆放在多个库位，库位记录商品名称、规格、单位与数量快照；
- 上架下拉仅展示与货架绑定品类一致且在库（`inventories.quantity > 0`）的 SKU，并标注库存、其他库位已上架数量；
- 保存时校验数量为正整数，且「该 SKU 全部库位数量之和」不超过库存数量，超出时提示剩余可上架数量；上架校验全程在事务内基于最新库位与台账完成，与出库/移出并发时不会把库位数量写到超过台账；
- 已占用库位仅允许调整数量，换货需先「下架」或「报损移出」；空闲库位直接「上架」；
- 已占用库位提供三个位移/减值动作：
  - **下架**：清空库位但不扣库存，货物进入「未上架」，可重新上架到其他库位（日志「库位下架」）；
  - **调拨**：把源库位整批数量移到目标库位，目标须空闲或同 SKU、且同品类货架，库存台账不变（日志「库位调拨」，权限 `shelf:transfer`）；
  - **报损移出**：在同一事务内重读库位与台账后清空库位、扣减 `inventories.quantity` 并生成报损出库单；台账数量或可用库存小于库位数量时拦截并提示先解冻或盘点核对（日志「库位报损移出」）；
- 编辑货架时编码不可修改，层数与列数只能扩大或保持（缩小到已有库位范围以下会被拦截），修改绑定分类前必须先移出原分类商品；
- 库位操作写入操作日志，`bizType` 为「货架管理」，并与库存管理联动展示「所在库位」。

### 9.18 入库管理（仓储物流）`views/inbound`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅入库单、入库明细、采购退货单、货架、库位、商品与 SKU |
| `components/List.vue` | 汇总卡片 + 「入库单 / 退货单」页签 + 关键字与状态筛选 |
| `components/Write.vue` | 新增/编辑其他入库单：备注 + 库位级明细（库位、SKU、数量） |
| `components/Detail.vue` | 入库单详情：单头信息 + 库位明细 + 批次号 / 到期日（临期标签） |
| `components/helpers/index.ts` | 列配置、初始值、单号生成、新增/编辑/删除/确认入库、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

关键逻辑：

- 入库单分「采购入库」与「其他入库」：采购入库由采购订单收货自动生成且不可手工新增，盘点盘盈自动生成「其他入库」并直接落为已入库，其余其他入库支持手工建单；
- 一次收货生成 1 张**待入库**采购入库单，明细按实收行写入，编码为 `{入库单号}-{行号}`，沿用 `stockIns` 表并新增 `inboundId/slotId/slotCode/batchNo/productionDate/expiryDate`；
- 收货阶段只登记到货事实：预分配库位、写入批次与效期、扣供应商可供库存，但**不写库位数量、不改库存台账**；必须在入库管理确认入库后才累加库存与库位，避免「已收货未入账」；
- 订单完成前置校验：该订单存在「待入库」入库单时拒绝完成（事务内外双重拦截），因为完成订单会立即按实收挂应付；
- 批次号 `P{yyyyMMdd}{三位序号}`，到期日 = 入库日 + 品类保质期，距到期 ≤ 30 天标记「临期」；批次仅用于记录与效期管理，出库仍按库位扣减；
- 明细库位下拉仅展示启用货架的启用库位：已占用库位锁定为库位商品，空闲库位按货架绑定品类筛选 SKU；
- 同一库位不允许重复入库，数量必须为正整数；保存时即校验库位是否存在、是否停用、是否已存放其他 SKU，避免待入库单存成确认时必然失败的数据；
- 确认入库在同一事务内写入/累加库位数量、更新 `inventories`（`quantity` 与 `totalInbound`）并置为已入库；事务内先重读单据与明细，重复提交或明细被并发改写时直接拦截，避免库位与台账二次累加；事务内同时复核库位启停与「一址一货」，库位已被其他规格占用时整单回滚，不覆盖对方数量；
- 已入库单据只读，仅待入库可编辑与删除；退货单页签只读展示收货差异产生的采购退货单，处理入口在「退货管理」。

### 9.19 出库管理（仓储物流）`views/outbound`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅出库单、出库明细与货架库位 |
| `components/List.vue` | 汇总卡片 + 出库单表格（状态下拉筛选、业务类型筛选） |
| `components/Write.vue` | 新增/编辑出库单：业务类型、出库对象、备注 + 库位级明细 |
| `components/Detail.vue` | 出库单详情：单头信息 + 库位明细 |
| `components/helpers/index.ts` | 列配置、初始值、单号生成、新增/编辑/删除/确认出库、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

关键逻辑：

- 出库类型覆盖销售出库、领用出库、报损出库；**销售出库的出库对象改为客户主档下拉选择**（写入 `customerId` 并把客户名称快照到 `target`，保证出库单、应收单可按主键追溯到客户），领用/报损仍为自由文本；到货退回确认会自动生成已出库的报损出库单及库位级明细，备注关联退货单号；
- 明细库位下拉仅展示已占用且数量大于 0 的库位，并展示商品与可出数量；数量输入上限即库位当前数量，同一库位不可重复；
- 明细校验包含「库位实际存放的 SKU 必须与明细 SKU 一致」，防止扣错库位数量与库存台账；
- 确认出库在同一事务内校验「SKU 合计 ≤ 可用库存（`quantity - frozenQuantity - reservedQuantity`，来源销售订单的预占在比较时加回）」「明细数量 ≤ 库位数量」，扣减库位数量（扣至 0 清空库位 SKU 快照）与 `inventories`（`quantity` 与 `totalOutbound`），同事务按实际出库量释放来源订单预占（`reservedQuantity` 回减、台账置「已消耗」）；事务内先重读单据与明细，重复提交或明细被并发改写时直接拦截，避免库位与台账二次扣减；
- 销售出库明细新增销售单价与金额（金额 = `roundAmount(数量 × 单价)`），单头 `totalAmount` 为明细金额合计；销售出库单价必须大于 0，领用/报损强制为 0；
- 销售出库确认时在同一事务内按 `totalAmount` 生成应收账款：客户优先取来源销售订单的客户快照（无订单时取出库对象），账期按客户结算方式推导，领用/报损不生成应收，重复确认不会重复挂账；
- 已出库单据只读，仅待出库可编辑与删除；由销售订单生成的出库单不可编辑（避免改业务类型或出库对象导致订单完成却不挂应收、或应收客户与订单客户不一致），如需调整请删除后重新生成；删除由销售订单生成的待出库单时，同事务把来源订单回滚为「已确认」并清空 `outboundId / outboundCode`（预占保持「预占中」，无需回滚库存），避免订单因关联残留而卡死（出库未确认，库位与库存未扣减，无需回滚库存）；
- 汇总卡片统计单据数、待出库数、本月出库数量与本月出库库位数。

### 9.20 盘点管理（仓储物流）`views/stocktake`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅盘点单、盘点明细、货架与库位 |
| `components/List.vue` | 汇总卡片 + 盘点单表格（状态筛选、录入/审核/退回入口） |
| `components/Write.vue` | 新建盘点：选择启用货架并提示将生成的库位数 |
| `components/Check.vue` | 录入实盘：逐行编辑实盘数量与差异原因，保存或提交审核 |
| `components/Detail.vue` | 盘点单详情：账面 / 实盘 / 差异 / 原因 |
| `components/helpers/index.ts` | 列配置、初始值、单号生成、建单/保存/提交/审核/退回、日志 |
| `components/types/index.ts` | 组件 Props 类型 |

关键逻辑：

- 盘点按货架生成库位级快照：仅 `quantity > 0` 的已占用库位入单，`bookQuantity = slot.quantity`，实盘默认等于账面；
- 同一货架存在未完成（待盘点/待审核）盘点单时拦截重复建单，无已占用库位时提示无需盘点；
- 差异行必须填写原因，实盘数量为非负整数；保存只更新差异与汇总，提交审核后进入待审核；
- 待审核可退回重盘（回到待盘点）或审核通过；退回时在同一事务内按货架当前 `quantity > 0` 的库位**重建明细快照**（`bookQuantity = actualQuantity = slot.quantity`、差异清零、原因清空），避免账面数量停留在旧值导致重盘后审核永远不通过；货架已无在库商品时单据直接置「已审核」结案，释放货架；
- 审核前逐行校验库位账面快照仍然成立（`slot.skuId` 与 `slot.quantity` 均未变动），盘点期间发生入库/出库/上架时拦截并要求退回重盘，避免用过期快照覆盖最新库存；
- 保存与提交校验明细行主键与库内该盘点单明细完全一致，防止页面停留期间写入其他盘点单的明细；
- 审核通过在同一事务内按实盘覆盖库位（实盘为 0 时清空库位商品快照），按 SKU 汇总差异调整 `inventories.quantity` 与累计入库/累计出库，调整后为负则拦截；事务内先重读单据状态，重复审核会被拦截，避免盘盈盘亏重复计入；
- 差异自动生成凭证：盘亏行生成 1 张「已出库」的报损出库单、盘盈行生成 1 张「已入库」的其他入库单（均含库位级明细，备注关联盘点单号），使库存增减都可与单据对账；
- 已审核单据只读；建单、保存、提交、审核、退回均写入操作日志。

### 9.21 退货管理（仓储物流）`views/return`

| 文件 | 职责 |
| --- | --- |
| `components/App.vue` | 订阅采购退货单，并订阅采购订单与入库明细（`stockIns`），供到货退回录入计算可退数量 |
| `components/List.vue` | 退货单表格：状态筛选、关键字检索、确认退货/关闭入口、「新增退货」（到货退回录入）入口；展示退货金额与应付冲销结果 |
| `components/Write.vue` | 到货退回录入弹窗：选择已收货/已完成订单 → 按 SKU 展示已入库/已退/可退 → 录入本批退回数量与原因 |
| `components/Confirm.vue` | 确认退货弹窗：展示退货金额；到货退回必填物流公司与运单号并提示将红字冲销应付，短收差异提示不扣库存 |
| `components/helpers/index.ts` | 列配置、状态标签、确认退货与报损出库、应付红字冲销、关闭退货单、到货退回建单、日志 |
| `components/types/index.ts` | 组件 Props 类型（含 `orders`、`stockIns`） |

关键逻辑：

- 退货单来源分两类：`source = 短收差异`（由采购收货短收结案自动生成）与 `source = 到货退回`（手工登记已入库货物的退回），处理状态均为 `待处理 → 已确认 / 已关闭`：短收差异可从待处理直接关闭，到货退回只能确认，已确认为终态；
- 「确认退货」将待处理置为已确认并写入处理人、处理时间；到货退回必须填写物流公司与运单号，在同一事务内生成已出库的报损出库单并扣减库存台账与库位，短收差异不扣；「关闭」仅允许**待处理且来源为短收差异**的单据（到货退回必须先确认，已确认/已关闭不可再关闭，避免覆盖已发生的出库与冲销凭证），需填写关闭说明（如供应商已补发、让步接收），并在事务内重读状态防并发；到货退回确认还会同事务回补供应商货源可供库存（按 `skuId` 优先匹配）；
- 列表操作列对到货退回待处理行不展示「关闭」，仅提示「确认后退回并冲销应付」，从 UI 上杜绝绕过报损出库与应付冲销；
- 短收货物从未入库，确认与关闭只做单据流转与日志留痕，不改动库存台账与库位，避免二次扣减；
- 到货退回录入：仅可选择「已收货」或「已完成」的采购订单；可退数量 = 该订单该 SKU 累计入库（`stockIns` 聚合）− **「到货退回且未关闭」的已退数量**（短收差异从未入库、已关闭单代表本批不退，二者均不计入，否则额度会被永久占满）；本批退回数量须为正整数且 ≤ 可退，超限拦截；退回原因必填；
- 到货退回生成 `source = 到货退回`、`state = 待处理` 的退货单，登记时不立即扣减；建单同时快照来源订单明细的采购单价，写入 `price` 与 `amount = 数量 × 单价`，供列表展示与应付冲销；确认时由 `confirmReturnOrder(id, logistics)` 在 `returnOrders + shelfSlots + inventories + outbounds + outboundItems + payables + supplierGoods` 事务内生成已出库的报损出库单及库位级明细，扣减 `inventories.quantity`、累加 `totalOutbound` 并回写库位；`totalReturned` 同步累加但仅作统计，短收差异只做单据流转；保持「当前库存 = 累计入库 − 累计出库」自洽；
- **应付红字冲销**：到货退回确认时同事务调用 `offsetPayableByReturn`，按退货金额直接冲减来源订单应付单的 `amount`（不新增负数红字单），并按 `amount - paidAmount` 重算状态（余额 0 → 已结清，已付款 → 部分付款，否则待付款），备注追加「退货单 XX 红字冲销 N 元」，退货单回写 `payableCode`、`offsetAmount`；冲销额 > 未付余额时拒绝确认并提示先调整付款或线下退款，避免把已付款项冲成负数应付；订单尚未完成挂账时无应付可冲，订单完成挂账会按净入库数量计算（`buildPayableByOrder` 扣除已确认到货退回数量）；
- 退货单回写 `carrier`、`trackingNo`、`outboundCode`，出库单备注关联退货单号；自动生成的已出库单不得再次调用通用出库确认，避免重复扣减；
- `returnOrders` 包含 `source`、`state`、`handledAt`、`handlerId`、`handlerName`、`remark`、`price`、`amount`、`payableCode`、`offsetAmount` 及退货物流/出库关联字段，并建立 `supplierId`、`state` 索引；
- 供应商在「履约与对账」中可查看同一批退货单及其处理状态。

### 9.22 财务管理（财务管理目录）`views/receivable`、`views/payable`、`views/receipt`、`views/payment`、`views/reconciliation`

| 文件 | 职责 |
| --- | --- |
| `receivable/components/*` | 应收台账：汇总卡、逾期筛选、手工补录、详情含核销记录 |
| `payable/components/*` | 应付台账：结构对称，额外展示发票类型与供应商收款账户 |
| `receipt/components/*` | 收款单登记与同客户多单核销（已分配 / 待分配实时校验）、列表状态与作废入口 |
| `payment/components/*` | 付款单登记与同供应商多单核销（额外展示发票与收款账户）、列表状态与作废入口 |
| `reconciliation/components/*` | 只读对账明细：应收/应付核销记录实时聚合、红冲负数标红抵消、方向与日期筛选 |
| `src/models/finance/index.ts` | 六张财务表模型、单据号生成、自动挂账、手工补录、核销、作废红冲、种子数据 |
| `src/views/receivable/spec.md` | 财务域主规格（其余四个目录的 `spec.md` 仅记录差异并指向该文档） |

关键逻辑：

- **三闭环**：销售出库确认 → 自动生成应收（金额 = `outbound.totalAmount` = ∑数量×单价，客户 = 来源订单客户，无订单时取出库对象）→ 登记收款核销；销售退货确认 → 商品按库位回库并冲减来源应收（实收超额标记需线下退款，不生成退款单）；采购订单完成 → 自动生成应付（金额 = ∑实收数量×采购单价，短收与已确认到货退回不计入）→ 登记付款核销；三条链路均与业务单据同事务写库并做幂等校验（一张出库单/订单只生成一张往来账）；
- **逾期为派生标签**：`isOverdue(dueDate, state)` 按「未结清且到期日早于今天」实时计算，不落库，避免跨天状态漂移；应收、应付、对账共用同一口径；
- **账期口径**：应付按供应商 `settleType`、应收按客户 `settleType` 经 `SETTLE_TERM` 映射（现结 0 / 日结 1 / 周结 7 / 月结 30），未匹配到档案时回退 30 天，手工补录默认 30 天；
- **核销规则**：一张收付款单可核销同一客户/供应商的多张往来账，逐行校验「核销金额 ≤ 未收/未付余额」与「Σ核销 = 单据金额」，事务内二次复核防止超收/串户；落库金额取 Σ核销回算值，单头与明细恒等；
- **状态回写**：核销后回写 `receivedAmount / paidAmount` 与 `state`，余额为 0 时置「已结清」并写 `closedAt`；每行写入 `remainingAfter` 余额快照供对账追溯；
- **对账明细不落表**：由 `receiptItems + receipts` 与 `paymentItems + payments` 实时聚合，展示方向、核销时间、往来单号、收付款单号、金额、核销后余额、方式与经办人；红冲产生的负向行金额为负、标红并标注「红冲」，汇总按净额自然抵消；
- **应付红字冲销**：采购到货退回确认后按退货金额冲减原应付单 `amount` 并重算状态，退货单记录 `payableCode + offsetAmount`，财务日志记「应付红字冲销」（含冲销前后金额与余额）；冲销额不得超过未付余额，杜绝负数应付；
- **作废与红冲**：收付款单保存后不可编辑，录错走「作废」；作废必填原因（≤200 字），同事务把原单置为「已作废」并写入 `voidReason / voidedAt / voidedByName`，生成 `amount` 取负的红冲单（`reversalOfId / reversalOfCode` 指原单）与负向核销明细，同时回滚应收/应付余额与状态；原单不删除、红冲单不可再次作废，重复作废返回 400；
- **日志**：bizType 统一「财务管理」，operateType 覆盖生成应收/应付、手工新增、登记收款/付款、应收/应付核销、应付红字冲销、作废收款/付款、收款/付款红冲；日志属旁路，写入失败只留控制台，不把已成功的核销返回为失败（避免用户重试造成重复核销）；
- **入参硬化**：金额先判 `Number.isFinite` 再比大小（拦截 `Infinity / NaN`），账期限 0–365 整数，发生日/收付款时间用 `dayjs(...).isValid()` 校验；业务校验失败统一抛 `FinanceValidationError` → 400 并展示原因，数据库异常 → 500 统一提示；
- **单号生成**：`YS / YF / SK / FK` 单号一律在写库事务内按现有单号查重生成，并发时由 `&code` 唯一索引兜底；
- **挂账一次性**：出库确认时应收生成固定在明细循环之外（循环内重复调用会被幂等校验拦截成 `undefined`，导致提示与日志丢失应收单号），出库单状态也只回写一次。

---

### 9.23 客户管理（销售管理）`views/customer`

| 文件 | 职责 |
| --- | --- |
| `customer/components/*` | 客户列表（汇总卡、检索、状态筛选）、新增 / 编辑弹窗（联系人、结算方式、账期、启用状态） |
| `src/models/customer/index.ts` | 客户表模型、4 条京东生态客户种子、名称唯一性校验 |

关键逻辑：

- 客户编码 `KH{unix}` 在写库事务内查重生成，冲突时由 `&code` 唯一索引兜底；
- 客户名称唯一校验（编辑时排除自身），避免同名客户串户；
- 结算方式经 `SETTLE_TERM` 映射账期（现结 0 / 日结 1 / 周结 7 / 月结 30），下游应收账期取客户结算方式；
- 客户为销售主档：销售订单、出库单、应收单、收款单均通过 `customerId` 关联（销售订单/销售出库直接取客户主键，手工应收与收款按客户名称匹配档案），替代原自由文本 `target`；客户改名后账期推导与核销按主键仍成立；
- 停用客户不可被新建销售订单引用。

### 9.24 销售订单（销售管理）`views/sales-order`

| 文件 | 职责 |
| --- | --- |
| `sales-order/components/*` | 列表（汇总卡、检索、状态筛选）、Write（选客户 + SKU 行带出售价自动算额）、Detail（联动出库单与应收单） |
| `src/models/sales-order/index.ts` | 订单 / 明细 / 预占台账模型、`buildSalesOrderCode`、共享 `allocateOutboundSlots` 库位分配、`RESERVATION_STATE`、5 条种子（含预占） |
| `src/views/sales-order/components/helpers/index.ts` | 状态机推进、下单预占、编辑重算预占、生成出库单、取消/删除释放预占、金额计算 |

关键逻辑：

- **状态机**：已确认 → 已生成出库 → 已完成，取消为终态；客户下单即「已确认」，不再有人工审核；`待审核 / 已驳回` 为历史保留枚举位，当前流程不再产生；操作按钮按当前状态动态显示：已确认为「详情 / 编辑 / 生成出库单 / 取消 / 删除」，已生成出库为「详情」并提示「已生成出库单，待确认出库」，已完成、已取消仅「详情」；
- **下单即预占**：创建订单与库存预占在同一事务内完成（`salesOrders + salesOrderItems + inventories + salesOrderReservations`），按 SKU 汇总需求校验「可用 = 库存 − 冻结 − 预占」，不足整单回滚并提示冻结量与预占量；预占同时写 `inventories.reservedQuantity` 与占用台账，保证占用可追溯；
- **预占释放**：取消 / 删除订单同事务释放（台账置「已释放」）；确认出库按实际出库量释放并置「已消耗」，同时扣减库存与累计出库；编辑明细先释放旧预占再按新明细重新预占；
- **列表汇总口径**：「有效订单金额」排除已取消订单，避免统计虚增；
- **编辑校验**：仅「已确认」且未生成出库单可编辑；客户未变更时不校验客户停用状态，避免客户停用后存量订单无法修改；改选客户时才校验新客户存在且启用；
- **生成出库单**：已确认订单可生成，同事务内创建出库单（销售出库）与明细，调用共享函数 `allocateOutboundSlots(skuId, need)` 按 SKU 自动分配同品类空闲库位，回写 `outboundId / outboundCode`，订单置「已生成出库」；校验按「可用 + 本单预占」比较，避免订单被自己的预占挡住；生成后不可撤销（二次确认提示）；
- **出库确认回写**：出库模块 `confirmOutbound` 若出库单带 `salesOrderId`，同事务回写订单为「已完成」、释放预占，并触发应收生成（复用财务 `buildReceivableByOutbound`）；
- **金额口径**：明细金额 = 数量 × 销售单价（SKU `salePrice` 快照到订单明细，避免后续改价影响历史单据），主表总额 = ∑明细金额，全程 `roundAmount` 保留两位小数；
- **详情联动**：展示订单信息（制单人、确认时间）、商品明细、关联出库单（显示单号与状态）、关联应收单（应收金额 / 已核销 / 状态）；
- **种子数据**：5 条订单覆盖已确认 / 已取消 / 已确认 / 已生成出库 / 已完成，已确认订单预占 1 台与 2 台、已生成出库订单预占 1 台，合计预占 4 台，可直接演示「生成出库单 → 确认出库释放预占」与「取消释放预占」。

### 9.25 销售退货（销售管理）`views/sales-return`

| 文件 | 职责 |
| --- | --- |
| `sales-return/components/*` | 列表（汇总卡、检索、状态筛选）、Write（选已完成订单 + 可退明细 + 逐行回库库位）、Confirm（预览冲减后净应收与线下退款） |
| `src/models/sales-return/index.ts` | 退货单 / 明细表模型、`initSalesReturn` 全状态种子 |
| `src/views/sales-return/components/helpers/index.ts` | 可退数量聚合、登记退货、确认退货（回库 + 冲减应收）、展示文案 |

关键逻辑：

- **可退口径**：已出库数量取自来源出库单明细按 SKU 汇总，已退数量包含该订单全部退货单（含待确认），可退 = 已出库 − 已退，登记阶段即占用额度，避免重复退货；
- **回库口径**：确认后按明细指定库位回填，空置库位写入 SKU 快照并置数量，已占用同 SKU 库位累加数量；库位被其他 SKU 占用时拒绝确认；库存台账 `quantity` 与 `totalInbound` 同步回增，保持「当前库存 = 累计入库 − 累计出库」恒等；确认前在事务内重读单据状态，重复提交会被拦截，避免商品二次回库与应收二次冲减；
- **应收冲减**：按退货总额直接冲减来源应收单 `amount`，余额归零或多收置「已结清」、仍有实收置「部分收款」、否则「待收款」，备注追加冲减说明；来源出库未挂应收时只回库不冲减；
- **退款口径**：只冲减应收金额，不生成退款单、不参与收付款核销；实收超过冲减后净应收时，退货单记录 `needOfflineRefund` 与 `refundAmount`，列表展示「需线下退款 ¥金额」；
- **事务边界**：登记只写 `salesReturns + salesReturnItems`；确认同事务更新 `salesReturns + shelfSlots + inventories + receivables`，任一失败整体回滚，避免「货已回库、账未冲减」；
- **种子数据**：基于已完成销售订单生成 2 张退货单（已退货 1 台回 A-1-2 并冲减应收 5999；待确认 1 台），覆盖全部状态并可直接演示确认流程。

---

## 10. 关键业务流程

### 10.1 登录与鉴权

```mermaid
sequenceDiagram
  participant U as 用户
  participant L as Login/App.vue
  participant DB as IndexedDB
  participant S as localStorage(auth)
  U->>L: 输入账号、密码、验证码
  L->>L: 校验验证码
  alt 员工登录
    L->>DB: users.get({ account, password })
    DB-->>L: 用户记录（status=false 时拒绝登录）
    L->>DB: 查询菜单、权限、角色
  else 供应商登录
    L->>DB: supplierUsers.get({ account, password })
    DB-->>L: 供应商账号（status=false 时拒绝登录）
    L->>DB: suppliers.get(supplierId)
    DB-->>L: 供应商（state ≠ 合作 时拒绝登录）
  end
  L->>S: setAuth({ id, name, avatar, supplierId?, roles, menus, permissions })
  alt 员工登录
    L->>L: redirectPage(home)
  else 供应商登录
    L->>L: redirectPage(my-goods)
  end
```

- 供应商账号登录后 `roles / menus / permissions` 均为空，通过 `supplierId` 进入「工作台」并做数据隔离；
- 登录状态校验：员工 `status = false` 提示账号停用；供应商账号 `status = false` 提示账号停用；供应商 `state ≠ 合作`（待审/驳回/停用/终止）提示当前状态不可登录门户；
- `remember` 为 `true` 时，下次进入登录页自动跳转：员工回首页，供应商回工作台；
- `Layout` 根据 `auth.roles.includes(1)` 判断是否展示全部菜单；供应商账号（存在 `supplierId`）使用 `SUPPLIER_MENU` 独立菜单；
- 非超级管理员通过 `intersectionBy` 按 `code` 过滤菜单。

### 10.2 商品与 SKU 保存

1. 表单校验通过后调用 `saveGoodsWithSku(goods, skus)`；
2. 新增时校验商品名称唯一；编辑时校验名称唯一并排除自身；
3. 事务外预读原有 SKU，计算本次被删除的 SKU；若任一被删 SKU 已被采购订单明细、平台库存、入库明细、采购申请明细或询价明细引用，则整体拒绝（返回 400），不进入写事务；
4. 在 `db.transaction("rw", db.goods, db.skus)` 中：
   - 新增或更新商品；
   - 计算保留项、新增项，`bulkDelete` 删除项，`forEachAsync` 串行处理新增/更新；
5. 事务提交后写入商品日志与 SKU 日志；
6. 返回 `ResponseApi`，页面根据 `code` 提示成功或失败。

### 10.3 供应商审核

- 待审、驳回状态显示「审核」入口，其余状态显示「详情」；
- 通过：确认框 → 状态改为「合作」→ 等级保底「正常」→ 记录审核人与日志；
- 驳回：输入框 → 原因必填 → 状态改为「驳回」→ 记录原因、审核人与日志；
- 审核日志记录实际变化字段快照；
- 审核通过后可在列表操作列「生成账号」为合作供应商开通门户账号（`supplier_{id}` / 默认密码），按钮按 `supplierUsers` 实时数据隐藏，接口层再次校验供应商状态与账号唯一性。

### 10.3.1 供应商停用 / 终止 / 恢复合作

- 列表与详情按状态展示入口：合作 → 「停用 / 终止」；停用 → 「恢复合作 / 终止」；终止为终态，不再提供任何流转；
- 停用、终止必须填写原因（textarea，空值拦截）；终止在填写原因后再弹二次确认；
- 提交前校验：该供应商无在途采购订单（待确认 / 待发货 / 部分发货 / 已发货 / 部分收货）且无未结清应付（`state ≠ 已结清` 且 `amount > paidAmount`），命中返回 400 并提示前 3 个单号；
- 写入 `state`、`reason`、审核人/时间；恢复合作清空 `reason`；分别写「停用供应商 / 终止供应商 / 恢复合作」日志并记录前后状态与原因；
- 权限：停用与恢复合作使用 `supplier:disable`，终止使用 `supplier:terminate`；权限种子追加在数组末尾，避免既有主键错位。

### 10.4 供应商 Excel

| 操作 | 实现 |
| --- | --- |
| 导入 | 使用 `exceljs-community` 读取首个工作表，校验表头与必填列，逐行解析并串行调用 `createSupplier` |
| 导出 | 将当前筛选/勾选数据写入工作簿，分类数组以「、」拼接，触发浏览器下载 |
| 模板 | 生成可填写列，枚举字段设置下拉验证；经营范围因 Excel 不支持多选下拉，改为表头批注提示分隔符 |

### 10.5 操作日志

- 所有 CRUD 成功后调用 `writeLog(bizId, bizType, operateType, operateContent?)`；
- 操作人取自 `getAuth()`；
- 变更快照由 `diffRecord()` 生成，仅包含实际变化字段；
- 主子表场景使用独立 `bizType`，并通过 `bizId` 关联具体数据；
- 日志写入失败只打印错误，不影响主流程结果。

### 10.6 询价 → 报价 → 比价 → 定标

```text
采购员：新建询价单（邀约合作供应商 + 商品行 + 截止时间） → 待报价
供应商：我的报价 → 填写含税单价/供货周期 → 提交报价
采购员：询价管理 → 比价（多供应商矩阵） → 采纳一家 → 已定标
采购员：已定标询价单 → 生成采购申请（锁定中标供应商 + 中标单价） → 待审核
供应商：我的报价 → 中标 / 未中标
```

- 询价单创建后编码自动生成 `XJ{unix}`，冲突时追加序号；
- 询价明细与报价明细均保存商品快照，避免商品变更影响历史单据；
- 报价总额 = Σ(含税单价 × 询价数量)，定标时直接取该报价总额作为中标金额；
- 供应商报价受截止时间、询价状态与邀约名单三重校验；
- 同一询价单同一供应商仅保留一份报价（`&[inquiryId+supplierId]` 唯一索引），修改报价覆盖旧明细；
- 已取消的询价单不再允许报价与定标，供应商侧统一显示「已取消」；
- 进入询价管理页时自动关闭已过报价截止时间且仍为「待报价」的询价单（写「报价截止自动关闭」原因与关闭时间），列表状态列追加「已过期」；定标时再次校验截止时间，过期直接拒绝；
- 定标结果只能通过「生成采购申请」向下游传递：申请行带出中标供应商、商品/规格/数量与中标单价，并记录 `inquiryId/inquiryCode/quoteId` 形成追溯链，不允许改选供应商或改价。

### 10.7 供应商绩效打分

```text
采购员：供应商绩效 → 新增考核（周期 + 合作供应商）
       → 系统统计邀约/报价/中标/溢价率 → 自动计算响应、中标、价格三项客观分
       → 填写交付履约、质量与服务人工分 → 实时预览综合得分与等级
       → 保存考核单 + 回写供应商等级 + 写入绩效日志
```

- 客观分在保存时重算，避免页面停留期间询价数据变化导致落库不一致；
- 历史考核保存当时的指标与得分快照，不随询价数据变化重算；
- 等级变化同时写入「供应商档案 / 绩效评级」日志，便于追溯供应商等级调整原因。

### 10.8 采购申请 → 采购订单 → 履约交付 → 绩效

```text
采购员：采购申请（商品行 + 建议供应商 + 期望到货日） → 待审核
       或：已定标询价单 → 生成采购申请（供应商/商品/单价已锁定）→ 待审核
审核人：采购申请详情 → 通过 / 驳回 → 已通过 / 已驳回
采购员：已通过申请 → 生成采购订单 → 按供应商拆单 → 待确认
供应商：我的订单 → 确认 → 待发货 → 按明细填写本批数量与物流 → 部分发货 / 已发货
采购员：待确认可编辑或取消，待发货可取消；采购订单 → 按已发未收数量收货（可分批 + 短收结案）→ 已收货 → 完成 → 已完成
系统：每批发货生成 shipments/shipmentItems 并累加 shippedQuantity；收货生成待入库采购入库单并预分配库位/批次；差异数量生成采购退货单；同步供应商可供库存
系统：入库管理确认入库后写入库位与库存，订单才可完成
系统：绩效考核读取周期内已完成订单 → 自动计算交付履约分
```

- 申请、订单、明细全部保留商品名称/规格/单位快照，避免商品变更影响历史单据；
- 手工申请（非询价采购）与询价来源申请共存：来源列显示询价编码或「手工采购」，询价来源行供应商与价格不可编辑；
- 拆单与订单生成在同一事务内完成，申请状态与 `orderCount` 同步更新；
- 履约链路每一步都有前置状态校验，非法状态返回 400 提示；
- 已完成订单的 `receivedAt` 决定绩效统计周期，`receivedAt ≤ expectDate` 计为按时，`receivedAt ≤ estimatedArrival` 计为承诺达成；
- 收货弹窗展示物流公司、运单号、期望到货日与预计到货日，承诺晚于期望时提示交付风险；
- 收货数量与订单数量差异直接影响绩效的数量准确率，实现「履约质量影响绩效」的闭环；
- 收货、入库单、退货单、供应商可供库存在同一事务内完成，避免部分成功导致账实不符；库位与库存台账在确认入库时才写入；
- 入库管理页提供采购入库单、其他入库单与退货单台账，可按单号、供应商、商品追溯收货结果，并演示「确认入库」。

### 10.9 货架与库位摆放

```text
仓储人员：货架管理 → 新增货架（编码 + 名称 + 绑定商品分类 + 层数×列数）→ 自动生成库位
系统：库位编码 = {货架编码}-{层号}-{列号}，第 1 层为最底层，网格最高层显示在最上方
仓储人员：选中货架 → 点击空闲库位 → 选择同品类在库 SKU + 数量 → 上架
仓储人员：点击已占用库位 → 调整数量 / 下架 / 调拨 / 报损移出
系统：校验「同一 SKU 全部库位数量之和 ≤ 库存数量」，库存管理展示该 SKU 的所在库位与未上架数量
```

- 上架、调整数量、下架、调拨只维护摆放位置，不改动库存数量；入库确认、出库确认与盘点审核会同步改写库位数量；
- 一个 SKU 可分散摆放到多个库位，库位记录商品名称、规格、单位与数量快照；
- 换货必须先下架或报损移出再上架，保证单个库位只有一个 SKU，避免串货；
- 下架让货物进入「未上架」，库存恒等式 `当前库存 = Σ 库位数量 + 未上架数量` 仍成立；
- 报损移出会扣减台账并生成报损出库单，可用库存不足时提示先解冻；
- 新增/编辑货架、上架、调整数量、下架、调拨、报损移出均写入操作日志。

### 10.10 库位级入库 → 出库 → 盘点闭环

```text
采购收货：订单收货 → 自动生成采购入库单（待入库，预分配库位与批次效期）→ 入库管理确认入库 → 库位与库存累加
其他入库：入库管理 → 新增其他入库单（库位 + SKU + 数量）→ 待入库 → 确认入库 → 库位与库存累加
出库：出库管理 → 新增出库单（销售/领用/报损，选库位并填写数量）→ 待出库 → 确认出库（校验可用库存）→ 库位与库存扣减
盘点：盘点管理 → 新建盘点（选货架生成账面快照）→ 录入实盘与差异原因 → 提交审核 → 审核通过 → 库位按实盘覆盖、库存按差异调整
退货：收货存在短收差异 → 自动生成退货单（短收差异，确认不扣库存）；或退货管理登记到货退回 → 确认退货（到货退回同步扣减库存与库位，并按退货金额红字冲销来源订单应付，冲销额不得超过未付余额）→ 必要时填写说明关闭
```

- 三类单据全部精确到库位，`Σ 库位数量 + 未上架数量 = 平台库存`；下架/调拨只改变库位分布；
- 出库与盘点审核前都会校验数量边界：出库不得超过库位数量与可用库存（`quantity - frozenQuantity - reservedQuantity`），盘点调整后库存不得为负；
- 出库扣减至 0 时清空库位商品快照，货架网格与库存「所在库位」同步显示为空闲；
- 入库确认、出库确认、盘点审核、冻结/解冻、下架/调拨/报损移出均写操作日志，`bizType` 分别为「入库管理」「出库管理」「盘点管理」「库存管理」「货架管理」；
- 出入库单号规则：入库 `RK{unix}{序号}`、出库 `CK{unix}{序号}`、盘点 `PD{unix}{序号}`。

### 10.11 销售订单 → 出库 → 应收 → 退货闭环

```text
销售订单：客户下单即「已确认」并预占库存（可用 = 库存 − 冻结 − 预占）→ 生成出库单（自动分配库位，订单置已生成出库）→ 确认出库（释放预占、扣减库存，订单置已完成，同事务生成应收）；取消/删除订单同事务释放预占
收款：登记收款 → 核销应收（部分收款/已结清）→ 核销明细进入对账
销售退货：选择已完成订单 → 登记退货（可退 = 已出库 − 已退含待确认，逐行选回库库位）→ 待确认
确认退货：同事务回库（库位 + 库存 quantity/totalInbound）→ 冲减来源应收 amount 并重算状态 → 实收超额标记需线下退款
```

- 销售退货只冲减来源应收，不生成退款单、不参与收付款核销；已收超过冲减后净应收的差额在退货单展示「需线下退款」；
- 退货金额取来源出库明细单价快照，可退数量包含待确认单，避免待确认期间重复退货造成超退；
- 来源出库未挂应收（异常数据）时，确认退货只回库不冲减，并在退货单备注说明；
- 库存恒等式保持 `当前库存 = 累计入库 − 累计出库`，销售退货回库计入 `totalInbound`；应收多收导致余额为负时，应收列表「未收金额」按 0 展示，多收金额统一由退货单承载。

详见 [docs/business-flow/07-跨模块闭环.md](./docs/business-flow/07-跨模块闭环.md) 与 [docs/business-flow/README.md](./docs/business-flow/README.md)；全局结构见第 1.3 节思维导图（[供应链业务闭环.xmind](./docs/business-flow/供应链业务闭环.xmind)）。

---

## 11. 权限体系

### 11.1 数据结构

- **菜单**：`menus` 表保存模块与父子层级，`code` 对应 `MENU_KEY`；种子数据按展示顺序显式指定主键，侧边栏按主键升序渲染，新增菜单需同步维护 `id` 与 `parentId`；
- **权限**：`permissions` 表保存页面与按钮权限，`code` 对应 `PERMISSION_CODE`；
- **角色**：`roles` 表保存 `menus: number[]` 与 `permissions: number[]`；
- **用户**：`users` 表保存 `roles: number[]`；
- **登录态**：`auth` 保存 `roles`、`menus`、`permissions` 的 code 列表；
- **聚合规则**：登录时按用户角色取出 `roles.menus` / `roles.permissions` 的**主键集合**，反查菜单与权限编码后写入 `auth`；不得用「角色主键 = 权限主键」直接比对，否则非超管账号只能匹配到 1 条权限；
- **超管权限**：超级管理员的全量权限来自角色种子（写入全部菜单与权限主键），`v-perm` 不再按角色 ID 硬编码放行，权限变更随时生效。

平台菜单结构（种子数据）：

```text
首页
授权认证（用户管理 / 部门管理 / 角色管理 / 权限管理 / 菜单管理）
采购管理（商品信息 / 询价管理 / 采购申请 / 采购订单）
供应商管理（供应商档案 / 供应商绩效 / 打分规则）
仓储物流（库存管理 / 入库管理 / 出库管理 / 盘点管理 / 货架管理 / 退货管理）
财务管理（应收账款 / 应付账款 / 实收管理 / 实付管理 / 对账明细）
销售管理（客户管理 / 销售订单 / 销售退货）
字典数据
操作日志
```

> 供应商档案、供应商绩效与打分规则挂「供应商管理」目录（主键 54）；商品信息/询价报价/采购申请/采购订单挂「采购管理」（主键 64），库存/入库/出库/盘点/货架/退货挂「仓储物流」（主键 65），应收/应付/实收/实付/对账挂「财务管理」（主键 66），客户管理/销售订单/销售退货挂「销售管理」（主键 30）。上述业务目录权限节点与 5 条系统管理删除权限（`user:delete` / `role:delete` / `department:delete` / `permission:delete` / `menu:delete`，主键 67-71）追加在权限种子数组末尾（`PERMISSION_DIR` 常量声明目录主键），因此 `parentId` 必须使用 `PERMISSION_DIR` 而非字面量；在末尾之前插入权限条目会整体后移主键，务必同步校准。删除权限挂在各自页面权限下，超级管理员角色新建库时自动获得。本轮新增的 `supplier:disable` / `supplier:terminate` 同样追加在数组末尾（主键 89、90，`parentId = 19`）。

### 11.2 权限编码

```text
模块            页面权限          按钮权限
supplier-mgmt → supplier-mgmt → —（供应商管理目录）
supplier   →   supplier     →   supplier:add / supplier:edit / supplier:review / supplier:disable / supplier:terminate
goods      →   goods        →   goods:add / goods:edit
inquiry    →   inquiry      →   inquiry:add / inquiry:award
requisition →  requisition  →   requisition:add / requisition:edit / requisition:review / requisition:order
order      →   order        →   order:receive / order:edit
inventory  →   inventory    →   inventory:freeze
inbound    →   inbound      →   inbound:add / inbound:confirm
outbound   →   outbound     →   outbound:add / outbound:confirm
sales      →   sales        →   —（销售管理目录）
customer   →   customer     →   customer:add / customer:edit
sales-order →  sales-order  →   sales-order:add / sales-order:edit / sales-order:outbound / sales-order:cancel / sales-order:delete（`sales-order:review` 为历史保留码，已不参与页面鉴权）
sales-return → sales-return →   sales-return:add / sales-return:confirm / sales-return:delete
stocktake  →   stocktake    →   stocktake:add / stocktake:audit
shelf      →   shelf        →   shelf:add / shelf:edit / shelf:transfer
performance →  performance  →   performance:add / performance:edit
performance-rules → performance-rules → —
user       →   user         →   user:add / user:edit / user:delete
role       →   role         →   role:add / role:edit / role:delete
menu       →   menu         →   menu:add / menu:edit / menu:delete
permission →   permission   →   permission:add / permission:edit / permission:delete
department →   department   →   department:add / department:edit / department:delete
receivable →   receivable   →   receivable:add
payable    →   payable      →   payable:add
receipt    →   receipt      →   receipt:add / receipt:void
payment    →   payment      →   payment:add / payment:void
reconciliation → reconciliation → —
```

### 11.3 按钮权限指令

`src/directives/index.ts` 导出 `vPerm`，由 `vite.config.ts` 中的指令解析器自动注册。

```vue
<!-- 单个权限 -->
<Button v-perm="PERMISSION_CODE.DEPARTMENT_ADD" label="新增" />

<!-- 多个权限：满足任一即可 -->
<Button v-perm="[PERMISSION_CODE.USER_ADD, PERMISSION_CODE.USER_EDIT]" label="编辑" />
```

规则：

- 未登录时视为无权限，元素会被移除；
- 超级管理员（`auth.roles` 包含角色 ID `1`）直接放行；
- 其他用户需在 `auth.permissions` 中包含任一目标权限编码；
- 指令在 `mounted` 阶段执行，无权限时调用 `el.remove()` 移除元素。

### 11.4 注意事项

- 菜单渲染以 `roles.includes(1)` 识别超级管理员；
- 权限编码已写入种子数据，可在角色编辑页通过树形选择分配。

---

## 12. 种子数据

`initDexie()` 按十五个事务初始化：

| 事务 | 表 | 数据量 | 说明 |
| --- | --- | --- | --- |
| 系统基础 | `menus`、`permissions`、`departments`、`roles`、`users` | 菜单 35、权限 92、部门 1、角色 1、用户 1 | 超级管理员拥有全部菜单与权限；权限含库存冻结 `inventory:freeze` 与库位调拨 `shelf:transfer` |
| 商品 | `goods`、`skus` | 商品 5、SKU 10 | 每个分类 1 个商品，每个商品 2 个 SKU |
| 客户 | `customers` | 客户 4 | 京东自营旗舰店、天猫超市、苏宁易购、国美在线，结算方式覆盖月结 / 周结 / 日结，首条为京东自营旗舰店，作为销售订单与应收的客户主档 |
| 供应商 | `suppliers`、`contacts`、`contracts`、`supplierUsers`、`supplierGoods` | 供应商 4、联系人 4、合同 4、账号 1、供货商品 24（每家 6） | 苹果、海尔、联想为合作供应商，美的待审核；联系人、合同、账号归属首个供应商；供货商品覆盖**每个**供应商，按主营类目挑选平台 SKU 并写入 `goodsId` + `skuId` 主键（不再靠名称文本匹配） |
| 询价与绩效 | `inquiries`、`inquiryItems`、`quotes`、`quoteItems`、`performances` | 询价单 4、明细 5、报价 3、报价明细 3、绩效 2 | 一条待报价、一条已定标、一条已取消、一条待报价但报价已截止；询价均邀约 3 家合作供应商（苹果/海尔/联想），已定标询价生成 3 份报价（首家中标、其余未中标，单价与交期递增）用于演示横向比价；已截止单在进入询价页时被自动关单并打「已过期」标记；首个供应商上月/前月绩效记录 |
| 采购履约 | `requisitions`、`requisitionItems`、`purchaseOrders`、`purchaseOrderItems`、`shipments`、`shipmentItems` | 申请 8、申请明细 10、订单 5、订单明细 5、发货批次 2、批次明细 2 | 1 条待审核、1 条已通过、1 条已驳回、5 条已生成订单；订单覆盖待确认/已发货/已收货/已完成/已拒绝，已收货订单用于演示「收货 → 确认入库 → 完成订单」，已拒绝订单用于演示「重新下单」；已发货与已完成订单各初始化一整单发货批次，明细按状态初始化 `shippedQuantity`；已完成订单用于演示绩效自动交付分 |
| 库存台账 | `inventories`、`returnOrders` | 库存 1、采购退货 2 | 基于已完成订单的收货 SKU 建 49 台库存台账（安全库存 44、累计入库 49、累计出库 0）；销售出库扣 5 台、销售退货回库 1 台后为 45；销售订单预占 4 台（C 1 + E 2 + B 1），因此重置库后显示「当前库存 45 / 可用 41 / 预占 4」；退货单 2 张均为待处理：短收差异 1 台（货未入库）、到货退回 2 台（已入库，确认后生成报损出库并红字冲销应付 9198 元） |
| 仓储台账 | `shelves`、`shelfSlots` | 货架 5、库位 45 | A~E 分别绑定五个商品分类，各 3 层×3 列生成 9 个库位；A-1-1 与 A-1-2 分别预置 25 / 24 台，其余空闲 |
| 入库台账 | `inbounds`、`stockIns` | 入库单 3、明细 4 | 1 张已入库采购单（明细 A-1-1 25 / A-1-2 24，与库位一致）；1 张待入库其他单（3 台，库位 A-1-3）；1 张来源已收货订单的待入库采购单（实收数量、预分配库位）；全部明细带批次号与到期日 |
| 出库台账 | `outbounds`、`outboundItems`、`inventories`、`shelfSlots` | 出库单 3、明细 3 | 1 张已出库销售单（单价 5999、金额 29995，A-1-2 扣 5 → 库存 44、库位 19；销售退货回库 1 台后为库存 45、库位 20）；1 张待出库领用单（2 台，单价 0，库位 A-1-2）；1 张由销售订单种子生成的待出库销售单（关联销售订单，库位自动分配） |
| 销售订单 | `salesOrders`、`salesOrderItems`、`salesOrderReservations`、`outbounds`、`outboundItems` | 订单 5、明细 5、预占 3 | 覆盖已确认 / 已取消 / 已确认 / 已生成出库 / 已完成；已确认订单下单即预占（C 1 台、E 2 台），已生成出库订单预占 1 台，取消订单不占库存；已生成出库订单生成 1 张待出库销售单并回写 `salesOrderId / salesOrderCode` 关联，已完成订单关联已出库销售单；事务内额外访问 `customers`、`inventories`、`shelfSlots` 用于客户与库存校验、库位分配，并写预占台账 |
| 盘点台账 | `stocktakes`、`stocktakeItems` | 盘点单 1、明细 2 | 货架 A 待审核盘点单：按货架当前库位生成账面快照，其中一个库位制造盘亏 2（原因「搬运破损」），审核后按实盘调整库存并自动生成一张报损出库单；盘点快照在**销售退货回库之后**生成，保证账面数量与库位现状一致、可直接审核 |
| 财务台账 | `receivables`、`payables`、`receipts`、`receiptItems`、`payments`、`paymentItems` | 应收 3、应付 3、收款单 2、收款明细 2、付款单 2、付款明细 2 | 应收 1 关联已出库销售单（29995，已收 10000，部分收款）、应收 2 手工录入 12800 且已逾期、应收 3 手工录入 6800 且已结清；应付 1 关联已完成订单（∑实收×单价，已付 30%）、应付 2 手工录入 8600 且已逾期、应付 3 手工录入 12000 且已结清；收款单分别核销应收 1/应收 3，付款单分别核销应付 1/应付 3，对账明细页初始即有 4 条核销记录 |
| 销售退货 | `salesReturns`、`salesReturnItems`、`salesOrders`、`outbounds`、`outboundItems`、`shelfSlots`、`inventories`、`receivables` | 退货单 2、明细 2 | 已完成销售订单生成「已退货」与「待确认」各 1 张：已退货单回库 1 台至 A-1-2（库位数量、库存 `quantity`、累计入库各 +1）并将应收 1 由 29995 冲减为 23996；待确认单仅登记，不改变库存与应收 |

种子数据特征：

- 商品基于京东公开商品结构构造，覆盖分类、品牌、规格、价格、图片等字段；
- 金额与税率使用数字，时间统一为 `Date`；
- 图片与合同附件使用可公开访问的 OSS 地址；
- 使用 `bulkAdd` 批量插入，并通过返回主键关联子表；
- 绩效种子按当前月向前取上月、前月生成，仅展示历史考核，不回写供应商等级；
- 固定 `faker.seed` 与固定快照保证每次初始化结果稳定。

---

## 13. 开发规范

### 13.1 编码约定

- 统一使用 `<script setup lang="ts">` 与 Composition API；
- 基本类型使用 `ref`，对象/数组使用 `reactive`；
- 父子通信使用 `defineProps` / `defineEmits` / `defineModel` 泛型写法；
- 列表渲染必须提供唯一 `:key`；
- 工具函数优先使用 `es-toolkit`，禁止引入 `lodash`；
- 异步操作必须包含 `try/catch` 或 `.catch()`；
- 组件不超过 300 行，复杂逻辑拆分到 `helpers` 或 `hooks`。

### 13.2 命名规范

| 类型 | 规范 | 示例 |
| --- | --- | --- |
| 变量/函数 | 小驼峰 | `handleSubmit` |
| 常量 | 大写蛇形 | `DEBOUNCE_TIME` |
| 组件 | 大驼峰 | `SupplierList` |
| 类型/接口 | 大驼峰 | `SupplierProps` |

### 13.3 注释规范

- 所有函数必须包含 TSDoc：功能说明、`@param`、`@returns`；
- 复杂箭头函数（如防抖同步、分页收敛、图表数据生成）需补充说明；
- 复杂分支需写明「为什么」而非重复代码本身；
- 新增功能后自查公开函数与关键分支是否均有注释。

### 13.4 数据与样式

- Dexie Schema 固定 `db.version(1)`，调整表结构需重置数据库；
- 样式优先使用 UnoCSS 原子类；
- UI 优先使用 Element Plus，避免深层选择器与 `!important`；
- 图标优先使用 `@iconify/json` 图标集。

---

## 14. 扩展指南

### 14.1 新增一个 MPA 业务模块

1. 创建 `src/views/<module>/index.html` 与 `main.ts`；
2. 创建 `components/App.vue`，使用 `Layout` 包裹页面；
3. 按「List + Write + Detail」拆分组件；
4. 在 `components/helpers/index.ts` 中定义：
   - `COLUMN_<MODULE>`：字段 key 与中文 label；
   - `INITIAL_<MODULE>`：表单初始值；
   - `fieldExist` / `createXxx` / `updateXxx`：CRUD 与唯一性校验；
   - 成功后调用 `writeLog`；
5. 在 `src/models/<module>/index.ts` 中定义接口与种子数据；
6. 在 `src/models/index.ts` 中注册表与索引；
7. 在 `src/constants/index.ts` 中补充 `MENU_KEY`、`MENU_PATH`、`PERMISSION_CODE`；
8. 在 `src/models/menu/index.ts` 与 `permission/index.ts` 中补充种子数据；
9. 使用 `entry=<module> npm run dev` 调试。

### 14.2 新增公共组件

1. 在 `src/components/<Name>/` 下创建 `Name.vue` 与 `types/index.ts`；
2. 使用 `defineProps<T>()` / `defineEmits<T>()` / `defineModel<T>()`；
3. 组件会被 `unplugin-vue-components` 自动注册；
4. 如包含函数，补充 TSDoc。

### 14.3 新增表单校验规则

在 `src/hooks/useValidator/index.ts` 中新增函数，返回 `FormItemRule`，并导出。

---

## 15. 注意事项

1. **数据库版本固定**：始终使用 `db.version(1)`。修改表结构、索引或种子数据后，请通过登录页「重置数据库」删除并重建 IndexedDB，避免旧库残留导致字段缺失或索引不一致。
2. **单入口构建**：`vite build` 一次只打包一个 `entry`，切换模块需重新构建。
3. **开发/生产跳转差异**：开发环境通过 `window.location.href = /<key>/` 跳转；生产环境通过 Axure 页面的 `[data-label="page"] input` 派发 `input` 事件。
4. **自动生成声明文件**：`src/types/auto-imports.d.ts` 与 `src/types/components.d.ts` 由插件生成，不要手工维护。
5. **验证码仅前端校验**：原型阶段验证码在浏览器端比对，不具备真实安全性。
6. **日志容错**：业务日志写入失败不会回滚主流程，仅打印错误。
7. **按钮级权限仅用于演示**：`v-perm` 仅在前端移除无权限按钮，真实项目仍需在接口层补充权限校验。
8. **口令摘要非真实加密**：本地原型用 SHA-256 摘要替代明文存储，未加盐、无迭代，不能替代服务端口令哈希（如 bcrypt / Argon2）。
9. **金额精度**：全链路金额统一走 `roundAmount`（保留两位小数），明细小计与主表总额均需取整后再累加，避免浮点尾差导致「总额 ≠ 明细之和」。

---

## 附：默认账号

| 字段 | 值 |
| --- | --- |
| 账号 | `admin` |
| 密码 | `123456`（库内以 SHA-256 摘要存储，登录按摘要比对） |
| 姓名 | 超管 |
| 角色 | 超级管理员 |
| 部门 | 技术部 |
