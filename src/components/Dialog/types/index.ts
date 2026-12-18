import type { DialogProps as ElDialogProps } from "element-plus";

type DialogEmits = {
	submit: [];
};

interface DialogProps extends Partial<ElDialogProps> {
	height?: string;
}

export type { DialogEmits, DialogProps };
