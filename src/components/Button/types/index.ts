import type { ButtonProps as ElButtonProps } from "element-plus";

type ButtonEmits = {
	click: [];
};

interface ButtonProps extends Partial<ElButtonProps> {
	icon?: string;
	label?: string;
}

export type { ButtonEmits, ButtonProps };
