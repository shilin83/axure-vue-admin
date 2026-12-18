import type { IconProps as IconifyIconProps } from "@iconify/vue";

type IconEmits = {
	click: [];
};

interface IconProps extends Partial<IconifyIconProps> {
	/** 图标名称，picker 模式下作为未选择时的占位图标 */
	icon?: string;
	/** 是否以图标选择器形式展示 */
	picker?: boolean;
	/** 可选图标集合，仅 picker 模式生效 */
	icons?: string[];
}

export type { IconEmits, IconProps };
