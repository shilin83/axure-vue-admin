import type { TableProps as ElTableProps } from "element-plus";

interface TableProps extends Partial<ElTableProps> {
	/** 数据 */
	data: any[];
	/** 列配置 */
	schema: TableSchema[];
	/** 行是否可勾选（selection 列）：返回 false 的行禁用复选框 */
	selectable?: (row: any, index?: number) => boolean;
	/** 是否分页 */
	pagination?: boolean;
	/** 操作列宽度 */
	operationWidth?: number;
}

interface TableSchema {
	/** 字段 */
	field: string;
	/** 标题 */
	label: string;
	/** 类型 */
	type?: "selection" | "index" | "expand";
	/** 是否可排序 */
	sortable?: boolean;
	/** 最小宽度 */
	minWidth?: string | number;
	/** 格式化函数 */
	formatter?: (row: any, column: any, cellValue: any, index: number) => string | VNode;
	/** 筛选方法 */
	filterMethod?: (value: any, row: any) => boolean;
	/** 筛选配置 */
	filters?: {
		text: string;
		value: any;
	}[];
}

type SortProps = {
	/** 排序字段 */
	prop: Nullable<string>;
	/** 排序顺序 */
	order: Nullable<"ascending" | "descending">;
};

export type { TableProps, TableSchema, SortProps };
