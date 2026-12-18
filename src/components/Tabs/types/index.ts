import type { TabsProps as ElTabsProps } from "element-plus";

/** 页签配置 */
interface TabSchema {
	/** 页签标识 */
	name: string;
	/** 页签标题，支持字符串或自定义渲染函数 */
	label?: () => VNode;
	/** 页签内容渲染函数 */
	render?: () => VNode;
}

interface TabsProps extends Partial<ElTabsProps> {
	/** 页签配置 */
	schema: TabSchema[];
}

export type { TabSchema, TabsProps };
