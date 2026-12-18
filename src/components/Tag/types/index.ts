import type { TagProps as ElTagProps } from "element-plus";

interface TagProps extends Partial<ElTagProps> {
	content: string | number;
}

export type { TagProps };
