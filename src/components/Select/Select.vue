<script setup lang="ts">
import type { SelectProps } from "./types";

const { clearable = true, placeholder = "请选择", multiple = false } = defineProps<SelectProps>();
const model = defineModel<Arrayable<string | number>>();

/**
 * 计算下拉选中值：多选统一为数组；单选用 0 表示空值，与表单校验规则保持一致
 */
const selectValue = computed<Optional<Arrayable<string | number>>>({
	get: () => {
		if (multiple) return Array.isArray(model.value) ? model.value : [];
		return model.value === 0 ? undefined : model.value;
	},
	set: (value) => {
		if (multiple) {
			model.value = Array.isArray(value) ? value : [];
			return;
		}
		model.value = value === undefined ? 0 : value;
	},
});
</script>

<template>
	<ElSelect
		v-model="selectValue"
		:size="size"
		:options="options"
		:disabled="disabled"
		:multiple="multiple"
		:clearable="clearable"
		:placeholder="placeholder"
	/>
</template>
