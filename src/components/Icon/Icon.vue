<script setup lang="ts">
import type { IconEmits, IconProps } from "./types";

import { Icon as IconifyIcon } from "@iconify/vue";

const { icon = "mdi:flag", picker = false, icons = [] } = defineProps<IconProps>();
const emit = defineEmits<IconEmits>();
const model = defineModel<string>();
const visible = ref<boolean>(false);
const search = ref<string>("");

const filteredIcons = computed<string[]>(() => {
	if (search.value === "") return icons;

	return icons.filter((name) => name.toLowerCase().includes(search.value.toLowerCase()));
});

/**
 * 选择图标
 *
 * @param value 选中的图标名称
 * @returns 无内容
 */
function handleSelect(value: string): void {
	visible.value = false;
	model.value = value;
}

/**
 * 清空搜索关键词与已选图标
 *
 * @returns 无内容
 */
function handleClear(): void {
	search.value = "";
	model.value = "";
}
</script>

<template>
	<ElPopover v-if="picker" v-model:visible="visible" trigger="click" width="400px">
		<template #reference>
			<ElButton class="w-full">
				<template #icon>
					<IconifyIcon :icon="model || icon" />
				</template>
				{{ model ? "更换图标" : "选择图标" }}
			</ElButton>
		</template>

		<div class="space-y-2">
			<Input v-model="search" placeholder="搜索图标..." size="small" />

			<div v-if="filteredIcons.length > 0" class="grid-(~ cols-8) max-h-60 gap-1 overflow-y-auto">
				<div
					v-for="item in filteredIcons"
					:class="[
						'flex-center cursor-pointer rounded-md p-1 transition-colors',
						{
							'bg-blue-50 ring-2 ring-blue-400': item === model,
							'hover:bg-gray-100': item !== model,
						},
					]"
					:key="item"
					:title="item"
					@click="handleSelect(item)"
				>
					<IconifyIcon :icon="item" :width="20" :height="20" />
				</div>
			</div>

			<div v-else class="text-(sm neutral-400 center) py-5">未找到匹配的图标</div>

			<div class="flex-center-x border-t-(1 solid neutral-100) justify-end gap-1 pt-2">
				<ElButton type="primary" size="small" @click="handleClear" text>清除</ElButton>
			</div>
		</div>
	</ElPopover>

	<IconifyIcon v-else :icon="icon" :width="width" :height="height" @click="emit('click')" />
</template>
