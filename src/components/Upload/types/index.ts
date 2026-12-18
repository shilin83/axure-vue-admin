import type { UploadProps as ElUploadProps } from "element-plus";

type UploadEmits = {
	(e: "update:modelValue", value: string): void;
};

interface UploadProps extends Partial<ElUploadProps> {
	modelValue?: string;
	/** 允许上传的文件 MIME 类型，默认仅图片 */
	mimeTypes?: string[];
	/** 文件大小上限（MB），默认 2 */
	maxSize?: number;
	/** 紧凑模式：仅显示上传按钮，不展示拖拽区域与文件列表 */
	compact?: boolean;
}

export type { UploadEmits, UploadProps };
