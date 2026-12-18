const ADD = "add";
const EDIT = "edit";
const DELETE = "delete";
const REVIEW = "review";
const DEBOUNCE_TIME = 200;
const DELAY_TIME = 2000;
const STATUS_TEXT = ["启用", "停用"] as const;

const COMPONENT_REF = {
	DETAIL: "detailRef",
	FORM: "formRef",
	WRITE: "writeRef",
};

const DEFAULT_USER = {
	ACCOUNT: "admin",
	PASSWORD: "123456",
	EMAIL_SUFFIX: "@axure.com",
} as const;

const DICT_DATA = {
	CATEGORY: ["手机数码", "家用电器", "电脑办公", "服饰鞋帽", "食品饮料", ""],
	UNIT: ["台", "个", "件", "双", "箱", ""],
	BANK: ["中国建设银行", "中国农业银行", "中国工商银行", "中国交通银行", "中国银行", ""],
	INVOICE: ["普票", "专票", "无票", "免税", ""],
	SETTLE: ["现结", "日结", "周结", "月结", ""],
} as const;

/**
 * 商品保质期天数：按商品品类取值，用于入库时推算批次到期日
 *
 * 食品饮料最短、服饰鞋帽最长，未匹配到品类时回落到默认值，避免批次到期日为空。
 */
const GOODS_SHELF_LIFE: Recordable<number> = {
	手机数码: 730,
	家用电器: 1825,
	电脑办公: 1095,
	服饰鞋帽: 3650,
	食品饮料: 180,
};

/** 保质期默认天数：品类缺失或未配置时使用 */
const SHELF_LIFE_DEFAULT = 365;

/** 临期预警阈值（天）：批次到期日距今不超过该天数即标记「临期」 */
const EXPIRY_WARNING_DAYS = 30;

const BUTTON_ATTR = {
	ADD: {
		ICON: "mdi:plus",
		TEXT: "新增",
	},
	EDIT: {
		ICON: "mdi:square-edit-outline",
		TEXT: "编辑",
	},
	DETAIL: {
		ICON: "mdi:eye-outline",
		TEXT: "详情",
	},
	REVIEW: {
		ICON: "mdi:eye-check-outline",
		TEXT: "审核",
	},
	ACCOUNT: {
		ICON: "mdi:account-key-outline",
		TEXT: "生成账号",
	},
	AWARD: {
		ICON: "mdi:gavel",
		TEXT: "定标",
	},
	CLOSE: {
		TEXT: "关闭",
	},
	CANCEL: {
		TEXT: "取消",
	},
	CONFIRM: {
		TEXT: "确认",
	},
	REJECT: {
		TEXT: "驳回",
	},
	APPROVE: {
		TEXT: "通过",
	},
	DELETE: {
		TEXT: "删除",
	},
	ORDER: {
		ICON: "mdi:cart-arrow-right",
		TEXT: "生成采购订单",
	},
	SHIP: {
		ICON: "mdi:truck-delivery-outline",
		TEXT: "发货",
	},
	RECEIVE: {
		ICON: "mdi:package-down",
		TEXT: "收货",
	},
	COMPLETE: {
		ICON: "mdi:check-decagram-outline",
		TEXT: "完成",
	},
} as const;

const TABLE_COLUMN = {
	KEY: {
		ID: "id",
		STATUS: "status",
		SELECTION: "selection",
		CREATED_AT: "createdAt",
		UPDATED_AT: "updatedAt",
	},
	LABEL: {
		ID: "序号",
		STATUS: "状态",
		SELECTION: "",
		CREATED_AT: "创建时间",
		UPDATED_AT: "更新时间",
	},
	WIDTH: {
		SELECTION: 60,
		ID: 80,
		DEFAULT: 100,
		DATE: 200,
	},
} as const;

const MENU_KEY = {
	FINANCE: "finance",
	RECEIVABLE: "receivable",
	PAYABLE: "payable",
	RECEIPT: "receipt",
	PAYMENT: "payment",
	RECONCILIATION: "reconciliation",
	DICTIONARY: "dictionary",
	LOG: "log",
	LOGIN: "login",
	HOME: "home",
	AUTH: "auth",
	PERMISSION: "permission",
	DEPARTMENT: "department",
	ROLE: "role",
	USER: "user",
	MENU: "menu",
	PURCHASE: "purchase",
	SUPPLIER_MGMT: "supplier-management",
	WAREHOUSE: "warehouse",
	GOODS: "goods",
	INQUIRY: "inquiry",
	REQUISITION: "requisition",
	ORDER: "order",
	INVENTORY: "inventory",
	INBOUND: "inbound",
	OUTBOUND: "outbound",
	STOCKTAKE: "stocktake",
	SHELF: "shelf",
	RETURN: "return",
	MY_ORDERS: "my-orders",
	MY_HOME: "my-home",
	MY_DELIVERIES: "my-deliveries",
	MY_PERFORMANCE: "my-performance",
	SUPPLIER: "supplier",
	PERFORMANCE: "performance",
	PERFORMANCE_RULES: "performance-rules",
	MY_GOODS: "my-goods",
	MY_QUOTES: "my-quotes",
	MY_FINANCE: "my-finance",
	SALES: "sales",
	CUSTOMER: "customer",
	SALES_ORDER: "sales-order",
	SALES_RETURN: "sales-return",
} as const;

const INQUIRY_INFO = {
	STATE: ["待报价", "已定标", "已取消"],
} as const;

/** 供应商报价单状态：由询价单状态与报价数据推导 */
const QUOTE_STATE = ["待报价", "已报价", "中标", "未中标", "已取消"] as const;

/** 采购申请状态 */
const REQUISITION_INFO = {
	// 末尾追加「已取消」，保持 [0]-[3] 既有索引引用不变
	STATE: ["待审核", "已通过", "已驳回", "已生成订单", "已取消"],
} as const;

/** 采购订单状态：末尾追加「部分收货」「已取消」「部分发货」以保持既有索引不变，避免历史引用错位 */
const ORDER_INFO = {
	STATE: ["待确认", "待发货", "已发货", "已收货", "已完成", "已拒绝", "部分收货", "已取消", "部分发货"],
} as const;

/** 采购订单状态标签配色：全站唯一来源，新增状态只需在此维护 */
const ORDER_STATE_TAG = {
	待确认: "warning",
	待发货: "primary",
	已发货: "info",
	已收货: "success",
	已完成: "success",
	已拒绝: "danger",
	部分收货: "warning",
	已取消: "info",
	部分发货: "primary",
} as const;

/** 入库单类型与状态 */
const INBOUND_INFO = {
	TYPE: ["采购入库", "其他入库"],
	STATE: ["待入库", "已入库"],
} as const;

/** 出库单类型与状态 */
const OUTBOUND_INFO = {
	TYPE: ["销售出库", "领用出库", "报损出库"],
	STATE: ["待出库", "已出库"],
} as const;

/**
 * 销售订单状态机：已确认 → 已生成出库 → 已完成，取消为终态
 *
 * 客户下单即进入「已确认」并预占库存，不再有人工审核环节；
 * 索引 0「待审核」与索引 1「已驳回」为历史保留位（旧数据与既有索引引用使用），
 * 当前流程不再产生这两种状态，禁止删除或调整顺序。
 */
const SALES_ORDER_INFO = {
	STATE: ["待审核", "已驳回", "已确认", "已出库", "已完成", "已取消", "已生成出库"],
} as const;

/** 销售订单状态标签配色：全站唯一来源，新增状态只需在此维护 */
const SALES_ORDER_STATE_TAG = {
	待审核: "warning",
	已驳回: "danger",
	已确认: "primary",
	已审核: "primary",
	已出库: "info",
	已完成: "success",
	已取消: "info",
	已生成出库: "primary",
} as const;

/** 销售退货单状态机：待确认 → 已退货（确认即回库并冲减来源应收，无关闭分支） */
const SALES_RETURN_INFO = {
	STATE: ["待确认", "已退货"],
} as const;

/** 销售退货单状态标签配色 */
const SALES_RETURN_STATE_TAG = {
	待确认: "warning",
	已退货: "success",
} as const;

/** 盘点单状态 */
const STOCKTAKE_INFO = {
	STATE: ["待盘点", "待审核", "已审核"],
} as const;

/** 采购退货单来源与处理状态 */
const RETURN_INFO = {
	/** 短收差异由收货自动生成，到货退回归供应商换货/让步接收 */
	SOURCE: ["短收差异", "到货退回"] as const,
	STATE: ["待处理", "已确认", "已关闭"] as const,
} as const;

const SUPPLIER_INFO = {
	LEVEL: ["战略", "重点", "正常", "整改", "淘汰", "未评级"],
	TYPE: ["生产商", "经销商", "代理商", "批发商", "服务商"],
	STATE: ["待审", "合作", "驳回", "停用", "终止"],
} as const;

/** 财务域枚举：往来账状态、来源，收付款方式与日志业务类型 */
const FINANCE_INFO = {
	/** 应收账款状态机：待收款 → 部分收款 → 已结清 */
	RECEIVABLE: {
		STATE: ["待收款", "部分收款", "已结清"],
		SOURCE: ["销售出库", "手工录入"],
	},
	/** 应付账款状态机：待付款 → 部分付款 → 已结清 */
	PAYABLE: {
		STATE: ["待付款", "部分付款", "已结清"],
		SOURCE: ["采购入库", "手工录入"],
	},
	/** 收付款方式 */
	METHOD: ["银行转账", "现金", "承兑汇票", "其他"],
	/** 收付款单状态：作废只打标记并生成红冲单，原单不再物理删除 */
	DOC_STATE: ["正常", "已作废"],
	/** 财务域操作日志业务类型 */
	BIZ_TYPE: "财务管理",
} as const;

/**
 * 供应商结算方式到账期天数的映射
 *
 * 账期只由结算方式推导，供应商档案中的 settleDay 本期不参与计算，
 * 避免「结算日」与「账期」两套口径给出互相矛盾的到期日。
 */
const SETTLE_TERM: Recordable<number> = {
	现结: 0,
	日结: 1,
	周结: 7,
	月结: 30,
};

const MENU_PATH = {
	[MENU_KEY.FINANCE]: "财务管理",
	[MENU_KEY.RECEIVABLE]: "应收账款",
	[MENU_KEY.PAYABLE]: "应付账款",
	[MENU_KEY.RECEIPT]: "实收管理",
	[MENU_KEY.PAYMENT]: "实付管理",
	[MENU_KEY.RECONCILIATION]: "对账明细",
	[MENU_KEY.LOG]: "操作日志",
	[MENU_KEY.DICTIONARY]: "字典数据",
	[MENU_KEY.LOGIN]: "登录",
	[MENU_KEY.HOME]: "首页",
	[MENU_KEY.AUTH]: "授权认证",
	[MENU_KEY.PERMISSION]: "权限管理",
	[MENU_KEY.DEPARTMENT]: "部门管理",
	[MENU_KEY.ROLE]: "角色管理",
	[MENU_KEY.USER]: "用户管理",
	[MENU_KEY.MENU]: "菜单管理",
	[MENU_KEY.PURCHASE]: "采购管理",
	[MENU_KEY.SUPPLIER_MGMT]: "供应商管理",
	[MENU_KEY.WAREHOUSE]: "仓储物流",
	[MENU_KEY.SUPPLIER]: "供应商档案",
	[MENU_KEY.GOODS]: "商品信息",
	[MENU_KEY.INQUIRY]: "询价报价",
	[MENU_KEY.REQUISITION]: "采购申请",
	[MENU_KEY.ORDER]: "采购订单",
	[MENU_KEY.INVENTORY]: "库存管理",
	[MENU_KEY.INBOUND]: "入库管理",
	[MENU_KEY.OUTBOUND]: "出库管理",
	[MENU_KEY.STOCKTAKE]: "盘点管理",
	[MENU_KEY.SHELF]: "货架管理",
	[MENU_KEY.RETURN]: "退货管理",
	[MENU_KEY.PERFORMANCE]: "供应商绩效",
	[MENU_KEY.PERFORMANCE_RULES]: "评分规则",
	[MENU_KEY.MY_GOODS]: "我的商品",
	[MENU_KEY.MY_QUOTES]: "我的报价",
	[MENU_KEY.MY_ORDERS]: "我的订单",
	[MENU_KEY.MY_HOME]: "工作台",
	[MENU_KEY.MY_DELIVERIES]: "履约与对账",
	[MENU_KEY.MY_PERFORMANCE]: "我的绩效",
	[MENU_KEY.MY_FINANCE]: "财务对账",
	[MENU_KEY.SALES]: "销售管理",
	[MENU_KEY.CUSTOMER]: "客户管理",
	[MENU_KEY.SALES_ORDER]: "销售订单",
	[MENU_KEY.SALES_RETURN]: "销售退货",
} as const satisfies Recordable<string, MenuKey>;

/** 供应商门户菜单：独立于平台菜单，新增供应商页面时在此追加 */
const SUPPLIER_MENU: Menu[] = [
	{
		id: 1,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_HOME,
		name: MENU_PATH[MENU_KEY.MY_HOME],
		icon: "flagpack:ec",
	},
	{
		id: 2,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_GOODS,
		name: MENU_PATH[MENU_KEY.MY_GOODS],
		icon: "flagpack:ee",
	},
	{
		id: 3,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_QUOTES,
		name: MENU_PATH[MENU_KEY.MY_QUOTES],
		icon: "flagpack:et",
	},
	{
		id: 4,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_ORDERS,
		name: MENU_PATH[MENU_KEY.MY_ORDERS],
		icon: "flagpack:eg",
	},
	{
		id: 5,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_DELIVERIES,
		name: MENU_PATH[MENU_KEY.MY_DELIVERIES],
		icon: "flagpack:eh",
	},
	{
		id: 6,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_PERFORMANCE,
		name: MENU_PATH[MENU_KEY.MY_PERFORMANCE],
		icon: "flagpack:er",
	},
	{
		id: 7,
		parentId: 0,
		status: true,
		createdAt: new Date(),
		code: MENU_KEY.MY_FINANCE,
		name: MENU_PATH[MENU_KEY.MY_FINANCE],
		icon: "flagpack:fi",
	},
];

const PERMISSION_CODE = {
	PERMISSION: MENU_KEY.PERMISSION,
	PERMISSION_ADD: `${MENU_KEY.PERMISSION}:${ADD}`,
	PERMISSION_EDIT: `${MENU_KEY.PERMISSION}:${EDIT}`,
	PERMISSION_DELETE: `${MENU_KEY.PERMISSION}:${DELETE}`,
	DEPARTMENT: MENU_KEY.DEPARTMENT,
	DEPARTMENT_ADD: `${MENU_KEY.DEPARTMENT}:${ADD}`,
	DEPARTMENT_EDIT: `${MENU_KEY.DEPARTMENT}:${EDIT}`,
	DEPARTMENT_DELETE: `${MENU_KEY.DEPARTMENT}:${DELETE}`,
	ROLE: MENU_KEY.ROLE,
	ROLE_ADD: `${MENU_KEY.ROLE}:${ADD}`,
	ROLE_EDIT: `${MENU_KEY.ROLE}:${EDIT}`,
	ROLE_DELETE: `${MENU_KEY.ROLE}:${DELETE}`,
	USER: MENU_KEY.USER,
	USER_ADD: `${MENU_KEY.USER}:${ADD}`,
	USER_EDIT: `${MENU_KEY.USER}:${EDIT}`,
	USER_DELETE: `${MENU_KEY.USER}:${DELETE}`,
	MENU: MENU_KEY.MENU,
	MENU_ADD: `${MENU_KEY.MENU}:${ADD}`,
	MENU_EDIT: `${MENU_KEY.MENU}:${EDIT}`,
	MENU_DELETE: `${MENU_KEY.MENU}:${DELETE}`,
	/** 三个业务目录权限：仅用于权限树分组，与菜单目录保持一致 */
	PURCHASE: MENU_KEY.PURCHASE,
	WAREHOUSE: MENU_KEY.WAREHOUSE,
	FINANCE: MENU_KEY.FINANCE,
	GOODS: MENU_KEY.GOODS,
	GOODS_ADD: `${MENU_KEY.GOODS}:${ADD}`,
	GOODS_EDIT: `${MENU_KEY.GOODS}:${EDIT}`,
	INQUIRY: MENU_KEY.INQUIRY,
	INQUIRY_ADD: `${MENU_KEY.INQUIRY}:${ADD}`,
	INQUIRY_AWARD: `${MENU_KEY.INQUIRY}:award`,
	REQUISITION: MENU_KEY.REQUISITION,
	REQUISITION_ADD: `${MENU_KEY.REQUISITION}:${ADD}`,
	REQUISITION_EDIT: `${MENU_KEY.REQUISITION}:${EDIT}`,
	REQUISITION_REVIEW: `${MENU_KEY.REQUISITION}:${REVIEW}`,
	REQUISITION_ORDER: `${MENU_KEY.REQUISITION}:order`,
	ORDER: MENU_KEY.ORDER,
	ORDER_RECEIVE: `${MENU_KEY.ORDER}:receive`,
	INVENTORY: MENU_KEY.INVENTORY,
	SHELF: MENU_KEY.SHELF,
	SHELF_ADD: `${MENU_KEY.SHELF}:${ADD}`,
	SHELF_EDIT: `${MENU_KEY.SHELF}:${EDIT}`,
	INBOUND: MENU_KEY.INBOUND,
	INBOUND_ADD: `${MENU_KEY.INBOUND}:${ADD}`,
	INBOUND_CONFIRM: `${MENU_KEY.INBOUND}:confirm`,
	OUTBOUND: MENU_KEY.OUTBOUND,
	OUTBOUND_ADD: `${MENU_KEY.OUTBOUND}:${ADD}`,
	OUTBOUND_CONFIRM: `${MENU_KEY.OUTBOUND}:confirm`,
	STOCKTAKE: MENU_KEY.STOCKTAKE,
	STOCKTAKE_ADD: `${MENU_KEY.STOCKTAKE}:${ADD}`,
	STOCKTAKE_AUDIT: `${MENU_KEY.STOCKTAKE}:audit`,
	RETURN: MENU_KEY.RETURN,
	RETURN_HANDLE: `${MENU_KEY.RETURN}:handle`,
	ORDER_REORDER: `${MENU_KEY.ORDER}:reorder`,
	ORDER_EDIT: `${MENU_KEY.ORDER}:edit`,
	SUPPLIER: MENU_KEY.SUPPLIER,
	SUPPLIER_ADD: `${MENU_KEY.SUPPLIER}:${ADD}`,
	SUPPLIER_EDIT: `${MENU_KEY.SUPPLIER}:${EDIT}`,
	SUPPLIER_REVIEW: `${MENU_KEY.SUPPLIER}:${REVIEW}`,
	SUPPLIER_MGMT: MENU_KEY.SUPPLIER_MGMT,
	PERFORMANCE: MENU_KEY.PERFORMANCE,
	PERFORMANCE_ADD: `${MENU_KEY.PERFORMANCE}:${ADD}`,
	PERFORMANCE_EDIT: `${MENU_KEY.PERFORMANCE}:${EDIT}`,
	PERFORMANCE_RULES: MENU_KEY.PERFORMANCE_RULES,
	RECEIVABLE: MENU_KEY.RECEIVABLE,
	RECEIVABLE_ADD: `${MENU_KEY.RECEIVABLE}:${ADD}`,
	PAYABLE: MENU_KEY.PAYABLE,
	PAYABLE_ADD: `${MENU_KEY.PAYABLE}:${ADD}`,
	RECEIPT: MENU_KEY.RECEIPT,
	RECEIPT_ADD: `${MENU_KEY.RECEIPT}:${ADD}`,
	PAYMENT: MENU_KEY.PAYMENT,
	PAYMENT_ADD: `${MENU_KEY.PAYMENT}:${ADD}`,
	RECONCILIATION: MENU_KEY.RECONCILIATION,
	SALES: MENU_KEY.SALES,
	CUSTOMER: MENU_KEY.CUSTOMER,
	CUSTOMER_ADD: `${MENU_KEY.CUSTOMER}:${ADD}`,
	CUSTOMER_EDIT: `${MENU_KEY.CUSTOMER}:${EDIT}`,
	SALES_ORDER: MENU_KEY.SALES_ORDER,
	SALES_ORDER_ADD: `${MENU_KEY.SALES_ORDER}:${ADD}`,
	SALES_ORDER_EDIT: `${MENU_KEY.SALES_ORDER}:${EDIT}`,
	// 历史保留：销售订单已改为客户下单即确认并预占库存，页面不再使用审核权限
	SALES_ORDER_AUDIT: `${MENU_KEY.SALES_ORDER}:${REVIEW}`,
	SALES_ORDER_OUTBOUND: `${MENU_KEY.SALES_ORDER}:outbound`,
	SALES_ORDER_CANCEL: `${MENU_KEY.SALES_ORDER}:cancel`,
	SALES_ORDER_DELETE: `${MENU_KEY.SALES_ORDER}:${DELETE}`,
	SALES_RETURN: MENU_KEY.SALES_RETURN,
	SALES_RETURN_ADD: `${MENU_KEY.SALES_RETURN}:${ADD}`,
	SALES_RETURN_CONFIRM: `${MENU_KEY.SALES_RETURN}:confirm`,
	SALES_RETURN_DELETE: `${MENU_KEY.SALES_RETURN}:${DELETE}`,
	RECEIPT_VOID: `${MENU_KEY.RECEIPT}:void`,
	PAYMENT_VOID: `${MENU_KEY.PAYMENT}:void`,
	SUPPLIER_DISABLE: `${MENU_KEY.SUPPLIER}:disable`,
	SUPPLIER_TERMINATE: `${MENU_KEY.SUPPLIER}:terminate`,
	INVENTORY_FREEZE: `${MENU_KEY.INVENTORY}:freeze`,
	SHELF_TRANSFER: `${MENU_KEY.SHELF}:transfer`,
} as const;

export type MenuKey = (typeof MENU_KEY)[keyof typeof MENU_KEY];
export type PermissionCode = (typeof PERMISSION_CODE)[keyof typeof PERMISSION_CODE];
export type CategoryName = (typeof DICT_DATA.CATEGORY)[number];
export type UnitName = (typeof DICT_DATA.UNIT)[number];
export type SupplierState = (typeof SUPPLIER_INFO.STATE)[number];
export type SupplierType = (typeof SUPPLIER_INFO.TYPE)[number];
export type SupplierLevel = (typeof SUPPLIER_INFO.LEVEL)[number];
export type InvoiceType = (typeof DICT_DATA.INVOICE)[number];
export type SettleType = (typeof DICT_DATA.SETTLE)[number];
export type QuoteState = (typeof QUOTE_STATE)[number];
export type ReturnOrderSource = (typeof RETURN_INFO.SOURCE)[number];
export type ReturnOrderState = (typeof RETURN_INFO.STATE)[number];
export type SalesReturnState = (typeof SALES_RETURN_INFO.STATE)[number];
export type ReceivableState = (typeof FINANCE_INFO.RECEIVABLE.STATE)[number];
export type ReceivableSource = (typeof FINANCE_INFO.RECEIVABLE.SOURCE)[number];
export type PayableState = (typeof FINANCE_INFO.PAYABLE.STATE)[number];
export type PayableSource = (typeof FINANCE_INFO.PAYABLE.SOURCE)[number];
export type PaymentMethod = (typeof FINANCE_INFO.METHOD)[number];
export {
	BUTTON_ATTR,
	COMPONENT_REF,
	DEBOUNCE_TIME,
	DEFAULT_USER,
	DELAY_TIME,
	DICT_DATA,
	EXPIRY_WARNING_DAYS,
	FINANCE_INFO,
	GOODS_SHELF_LIFE,
	INBOUND_INFO,
	INQUIRY_INFO,
	MENU_KEY,
	MENU_PATH,
	ORDER_INFO,
	ORDER_STATE_TAG,
	OUTBOUND_INFO,
	SALES_ORDER_INFO,
	SALES_ORDER_STATE_TAG,
	SALES_RETURN_INFO,
	SALES_RETURN_STATE_TAG,
	PERMISSION_CODE,
	QUOTE_STATE,
	REQUISITION_INFO,
	RETURN_INFO,
	SETTLE_TERM,
	SHELF_LIFE_DEFAULT,
	STATUS_TEXT,
	STOCKTAKE_INFO,
	SUPPLIER_INFO,
	SUPPLIER_MENU,
	TABLE_COLUMN,
};
