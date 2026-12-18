<script setup lang="ts">
import type { UploadEmits, UploadProps } from "./types";

import { useFormItem, type UploadRequestOptions } from "element-plus";

const { formItem } = useFormItem();
const { error } = useMessage();
const {
	modelValue = "",
	accept = "",
	maxSize = 2,
	drag = true,
	compact = false,
	listType = "picture-card",
	mimeTypes = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml", "image/bmp"],
} = defineProps<UploadProps>();
const emit = defineEmits<UploadEmits>();
const fileList = ref<any[]>([]);
const previewVisible = ref(false);
const uploadAccept = computed<string>(() => (accept === "" ? mimeTypes.join(",") : accept));
const isImage = computed<boolean>(() => mimeTypes.some((type) => type.startsWith("image/")));
const previewList = computed<string[]>(() => fileList.value.map((item) => item.url));

/**
 * 前置校验：类型 + 大小
 */
function beforeUpload(file: File): boolean {
	if (!mimeTypes.includes(file.type)) {
		error(isImage.value ? "仅支持图片" : "不支持的文件格式");
		return false;
	}
	if (file.size > maxSize * 1024 * 1024) {
		error(`文件大小不能超过 ${maxSize}MB`);
		return false;
	}
	return true;
}

/**
 * 同步上传值并触发 change 校验，确保上传/删除后表单校验状态即时更新
 *
 * @param value 图片地址，删除时为空字符串
 *
 * @returns 无内容
 */
function updateValue(value: string): void {
	emit("update:modelValue", value);
	formItem?.validate?.("change").catch(() => {});
}

/**
 * 拦截上传，转 base64 后 emit
 */
function httpRequest(options: UploadRequestOptions): Promise<void> {
	return new Promise((resolve) => {
		const reader = new FileReader();
		reader.onload = () => {
			const dataUrl = reader.result as string;
			updateValue(dataUrl);
			fileList.value = [
				{
					name: options.file.name,
					url: dataUrl,
					status: "success",
				},
			];
			resolve();
		};
		reader.onerror = () => {
			error("文件读取失败");
			resolve();
		};
		reader.readAsDataURL(options.file);
	});
}

/**
 * 删除文件：清空 fileList 和 modelValue
 */
function handleRemove(): void {
	fileList.value = [];
	updateValue("");
}

watch(
	() => modelValue,
	(url) => {
		if (url) {
			fileList.value = [
				{
					url,
					name: "已上传",
					status: "success",
				},
			];
		}
	},
	{
		immediate: true,
	},
);
</script>

<template>
	<ElUpload
		:drag="drag && !compact"
		:accept="uploadAccept"
		:file-list="fileList"
		:list-type="compact ? 'text' : listType"
		:show-file-list="!compact"
		:before-upload="beforeUpload"
		:http-request="httpRequest"
		:on-remove="handleRemove"
		:on-preview="() => (previewVisible = true)"
	>
		<template v-if="compact">
			<Button size="small" type="primary" text :label="modelValue ? '重新上传' : '上传'" />
		</template>

		<template v-else>
			<Icon class="mx-auto h-10 w-10" icon="logos:google-cloud" />
			<div class="el-upload__text">拖拽 或 <em>点击上传</em></div>
		</template>
	</ElUpload>

	<ElImageViewer
		v-if="previewVisible && !compact"
		:url-list="previewList"
		@close="previewVisible = false"
		teleported
		hide-on-click-modal
	/>
</template>
