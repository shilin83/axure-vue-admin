import { COLUMN_DEPARTMENT } from "@/views/department/components/helpers";
import { COLUMN_GOODS, COLUMN_SKU } from "@/views/goods/components/helpers";
import { COLUMN_MENU } from "@/views/menu/components/helpers";
import { COLUMN_PERMISSION } from "@/views/permission/components/helpers";
import { COLUMN_ROLE } from "@/views/role/components/helpers";
import {
	BIZ_TYPE_CONTACT,
	BIZ_TYPE_CONTRACT,
	COLUMN_CONTACT,
	COLUMN_CONTRACT,
	COLUMN_SUPPLIER,
} from "@/views/supplier/components/helpers";
import { COLUMN_USER } from "@/views/user/components/helpers";
import {
	BIZ_TYPE as BIZ_TYPE_PERFORMANCE,
	COLUMN_PERFORMANCE,
} from "@/views/performance/components/helpers";
import { COLUMN_INQUIRY, BIZ_TYPE as BIZ_TYPE_INQUIRY } from "@/views/inquiry/components/helpers";
import { COLUMN_INVENTORY, BIZ_TYPE as BIZ_TYPE_INVENTORY } from "@/views/inventory/components/helpers";
import { COLUMN_MY_QUOTES, BIZ_TYPE as BIZ_TYPE_SUPPLIER_QUOTE } from "@/views/my-quotes/components/helpers";
import { COLUMN_SUPPLIER_GOODS, BIZ_TYPE as BIZ_TYPE_SUPPLIER_GOODS } from "@/views/my-goods/components/helpers";
import { COLUMN_REQUISITION } from "@/views/requisition/components/helpers";
import { COLUMN_ORDER } from "@/views/order/components/helpers";
import { COLUMN_INBOUND, COLUMN_RETURN_ORDER } from "@/views/inbound/components/helpers";
import { COLUMN_OUTBOUND } from "@/views/outbound/components/helpers";
import { COLUMN_STOCKTAKE } from "@/views/stocktake/components/helpers";
import { COLUMN_SHELF } from "@/views/shelf/components/helpers";

/** 财务日志专用字段：核销后未结余额，应收/应付列常量中没有该字段 */
const FINANCE_REMAINING = "remaining";

/** 财务日志字段：应收与应付共用一套业务字段，故采用中性文案，避免应收日志显示「应付金额」 */
const COLUMN_FINANCE = {
	KEY: {
		CODE: "code",
		CUSTOMER: "customerName",
		SUPPLIER: "supplierName",
		AMOUNT: "amount",
		REMAINING: FINANCE_REMAINING,
	},
	LABEL: {
		CODE: "单据号",
		CUSTOMER: "客户名称",
		SUPPLIER: "供应商名称",
		AMOUNT: "金额",
		REMAINING: "未结余额",
	},
} as const;

const COLUMN_LOG = {
	KEY: {
		BIZ_ID: "bizId",
		BIZ_TYPE: "bizType",
		OPERATOR_ID: "operatorId",
		OPERATOR_NAME: "operatorName",
		OPERATE_TYPE: "operateType",
		OPERATE_CONTENT: "operateContent",
		OPERATE_TIME: "operateTime",
	},
	LABEL: {
		BIZ_ID: "业务ID",
		BIZ_TYPE: "业务类型",
		OPERATOR_ID: "操作人ID",
		OPERATOR_NAME: "操作人",
		OPERATE_TYPE: "操作类型",
		OPERATE_CONTENT: "操作内容",
		OPERATE_TIME: "操作时间",
	},
} as const;

const MODULE_COLUMN: Recordable<{
	KEY: Recordable<string>;
	LABEL: Recordable<string>;
}> = {
	[MENU_PATH[MENU_KEY.USER]]: COLUMN_USER,
	[MENU_PATH[MENU_KEY.ROLE]]: COLUMN_ROLE,
	[MENU_PATH[MENU_KEY.MENU]]: COLUMN_MENU,
	[MENU_PATH[MENU_KEY.PERMISSION]]: COLUMN_PERMISSION,
	[MENU_PATH[MENU_KEY.DEPARTMENT]]: COLUMN_DEPARTMENT,
	[MENU_PATH[MENU_KEY.SUPPLIER]]: COLUMN_SUPPLIER,
	[BIZ_TYPE_CONTACT]: COLUMN_CONTACT,
	[BIZ_TYPE_CONTRACT]: COLUMN_CONTRACT,
	[BIZ_TYPE_PERFORMANCE]: COLUMN_PERFORMANCE,
	[MENU_PATH[MENU_KEY.REQUISITION]]: COLUMN_REQUISITION,
	[ORDER_BIZ_TYPE]: COLUMN_ORDER,
	[RETURN_BIZ_TYPE]: COLUMN_RETURN_ORDER,
	[MENU_PATH[MENU_KEY.INBOUND]]: COLUMN_INBOUND,
	[MENU_PATH[MENU_KEY.OUTBOUND]]: COLUMN_OUTBOUND,
	[MENU_PATH[MENU_KEY.STOCKTAKE]]: COLUMN_STOCKTAKE,
	[MENU_PATH[MENU_KEY.SHELF]]: COLUMN_SHELF,
	[FINANCE_BIZ_TYPE]: COLUMN_FINANCE,
	// 以下业务类型此前缺失映射，日志详情会回退显示英文字段名，补齐后字段名统一汉化
	[BIZ_TYPE_INQUIRY]: COLUMN_INQUIRY,
	[BIZ_TYPE_INVENTORY]: COLUMN_INVENTORY,
	[BIZ_TYPE_SUPPLIER_GOODS]: COLUMN_SUPPLIER_GOODS,
	[BIZ_TYPE_SUPPLIER_QUOTE]: COLUMN_MY_QUOTES,
	[MENU_PATH[MENU_KEY.GOODS]]: {
		KEY: { ...COLUMN_GOODS.KEY, ...COLUMN_SKU.KEY },
		LABEL: { ...COLUMN_GOODS.LABEL, ...COLUMN_SKU.LABEL },
	},
};

/**
 * 将列常量的 KEY / LABEL 转换为「字段名 → 中文名称」
 *
 * @param column 列常量
 *
 * @returns 字段名与中文名称的映射
 */
function labelMap(column: { KEY: Recordable<string>; LABEL: Recordable<string> }): Recordable<string> {
	return Object.fromEntries(Object.entries(column.KEY).map(([key, field]) => [field, column.LABEL[key]!]));
}

/**
 * 格式化变更字段的展示值：状态字段转换为启用/停用文本，金额字段按元展示，其余字段原样返回
 *
 * @param key 字段名
 * @param value 字段值
 * @returns 用于展示的值
 */
function formatValue(key: string, value: unknown): VNode {
	switch (key) {
		case TABLE_COLUMN.KEY.STATUS:
			return h("span", {}, STATUS_TEXT[value ? 1 : 0]);
		case COLUMN_MENU.KEY.ICON:
			return h(Icon, { icon: value as string });
		case COLUMN_FINANCE.KEY.AMOUNT:
		case FINANCE_REMAINING: {
			// 财务日志只记录金额与余额：非数字（如旧日志缺字段）统一展示占位符，避免出现 NaN
			const amount = Number(value);

			return h("span", {}, Number.isFinite(amount) ? formatMoney(amount) : "-");
		}
		default:
			return Array.isArray(value) ? h("span", {}, value.join("、")) : h("span", {}, value as string);
	}
}

export { COLUMN_LOG, MODULE_COLUMN, labelMap, formatValue };
