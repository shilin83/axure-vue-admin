<script setup lang="ts">
import type { InputProps } from "./types";

import { refDebounced } from "@vueuse/core";

const { placeholder = "请输入", delay = 0 } = defineProps<InputProps>();
const model = defineModel<string>();
const keyword = ref(model.value ?? "");
const debouncedKeyword = refDebounced(keyword, delay);

/**
 * 同步输入框与 v-model：外部赋值时回填输入框，防抖结束后再回写 v-model
 */
watch([debouncedKeyword, model], ([debounced, value], [prevDebounced, prevValue]) => {
	const text = value ?? "";

	// v-model 被外部修改：回填输入框
	if (value !== prevValue && text !== keyword.value) {
		keyword.value = text;
		return;
	}

	// 输入防抖结束：同步给 v-model
	if (debounced !== prevDebounced && debounced !== text) {
		model.value = debounced ?? "";
	}
});
</script>

<template>
	<ElInput
		v-model="keyword"
		:type="type"
		:size="size"
		:disabled="disabled"
		:placeholder="placeholder"
		:show-password="showPassword"
		@blur="on?.blur"
		@focus="on?.focus"
		clearable
	>
		<template v-if="delay > 0" #prefix>
			<Icon icon="mdi:magnify" />
		</template>

		<template v-else-if="slots?.prefix !== undefined" #prefix>
			<component :is="slots.prefix()" />
		</template>

		<template v-if="slots?.suffix !== undefined" #suffix>
			<component :is="slots.suffix()" />
		</template>
	</ElInput>
</template>
