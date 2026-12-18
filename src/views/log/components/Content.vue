<script setup lang="ts">
import type { ContentProps } from "./types";

import { uniq } from "es-toolkit/array";

import { MODULE_COLUMN, labelMap, formatValue } from "./helpers";

const { content, bizType } = defineProps<ContentProps>();

/** 字段名 → 中文名称：通用字段取 TABLE_COLUMN，业务字段按当前 bizType 取对应模块的列常量 */
const FIELD_LABEL = computed<Recordable<string>>(() => ({
	...labelMap(TABLE_COLUMN),
	...labelMap(
		MODULE_COLUMN[bizType] ?? {
			KEY: {},
			LABEL: {},
		},
	),
}));

/** 合并变更前后的字段，生成用于展示的差异列表 */
const changes = computed(() => {
	const before = content?.before ?? {};
	const after = content?.after ?? {};

	return uniq([...Object.keys(before), ...Object.keys(after)]).map((key) => ({
		key,
		before: before[key],
		after: after[key],
	}));
});
</script>

<template>
	<div v-if="changes.length === 0" class="flex-center-x text-(sm gray-400) gap-2 rounded-lg bg-gray-50 p-5">
		<Icon icon="mdi:information-outline" />
		<span>暂无变更内容</span>
	</div>

	<div v-else class="border-(~ gray-200) overflow-hidden rounded-lg">
		<table class="w-full table-fixed border-collapse text-sm">
			<thead>
				<tr class="text-(xs gray-500)">
					<th class="font-500 border-(t gray-100) w-1/5 px-5 py-2 text-left">字段 ({{ changes.length }}项)</th>
					<th class="font-500 border-(t gray-100) w-2/5 px-5 py-2 text-left">变更前</th>
					<th class="font-500 border-(t gray-100) w-2/5 px-5 py-2 text-left">变更后</th>
				</tr>
			</thead>

			<tbody>
				<tr v-for="item in changes" :key="item.key" class="border-(t gray-100) transition-colors hover:bg-gray-50">
					<td class="w-1/5 px-5 py-2 align-top">
						<span :title="item.key" class="text-(xs gray-600) inline-block rounded bg-gray-100 p-1">
							{{ FIELD_LABEL[item.key] ?? item.key }}
						</span>
					</td>
					<td class="w-2/5 px-5 py-2 align-top">
						<component
							:is="formatValue(item.key, item.before)"
							style="
								display: inline-block;
								background-color: var(--el-color-danger-light-0);
								color: var(--el-color-danger);
							"
						/>
					</td>
					<td class="w-2/5 px-5 py-2 align-top">
						<component
							:is="formatValue(item.key, item.after)"
							style="
								display: inline-block;
								background-color: var(--el-color-success-light-9);
								color: var(--el-color-success);
							"
						/>
					</td>
				</tr>
			</tbody>
		</table>
	</div>
</template>
