<script setup lang="tsx" generic="T extends Log">
import type { LogProps } from "./types";

import Detail from "./Detail.vue";
import { COLUMN_LOG } from "./helpers";

const { data, hasMore = false } = defineProps<LogProps<T>>();
const emit = defineEmits<{ loadMore: []; export: [rows: T[]]; clear: [] }>();
const detailRef = ref<CommonExpose<T>>();
const searchKeyword = ref<string>("");

/** 按业务类型、操作类型或操作人关键字过滤日志列表 */
const filteredData = computed<T[]>(() => {
	const keyword = searchKeyword.value.trim().toLowerCase();
	if (keyword === "") return data;

	return data.filter((item) =>
		[item.bizType, item.operateType, item.operatorName].some((field) => field.toLowerCase().includes(keyword)),
	);
});

const schema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},
	{
		field: COLUMN_LOG.KEY.BIZ_TYPE,
		label: COLUMN_LOG.LABEL.BIZ_TYPE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_LOG.KEY.OPERATE_TYPE,
		label: COLUMN_LOG.LABEL.OPERATE_TYPE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => (
			<Tag
				type={
					row.operateType.includes(BUTTON_ATTR.ADD.TEXT)
						? "success"
						: row.operateType.includes(BUTTON_ATTR.DELETE.TEXT)
							? "danger"
							: row.operateType.includes(BUTTON_ATTR.EDIT.TEXT)
								? "primary"
								: "warning"
				}
				content={row.operateType}
			/>
		),
	},
	{
		field: COLUMN_LOG.KEY.OPERATOR_NAME,
		label: COLUMN_LOG.LABEL.OPERATOR_NAME,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_LOG.KEY.OPERATE_TIME,
		label: COLUMN_LOG.LABEL.OPERATE_TIME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => formatDate(row.operateTime),
	},
];
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Input
				v-model="searchKeyword"
				:delay="DEBOUNCE_TIME"
				:placeholder="`${COLUMN_LOG.LABEL.BIZ_TYPE} / ${COLUMN_LOG.LABEL.OPERATE_TYPE} / ${COLUMN_LOG.LABEL.OPERATOR_NAME}`"
				class="w-75!"
			/>
			<div class="flex-center-x gap-2">
				<Button :label="'导出'" :icon="'mdi:download'" @click="emit('export', filteredData)" />
				<Button type="danger" text :label="'清空日志'" @click="emit('clear')" />
			</div>
		</div>

		<Table :schema="schema" :data="filteredData">
			<template #operation="{ row }">
				<Button
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as T)"
				/>
			</template>
		</Table>

		<div v-if="hasMore" class="flex-center-x mt-4">
			<Button text type="primary" label="加载更早的日志" @click="emit('loadMore')" />
		</div>
	</div>

	<Detail :ref="COMPONENT_REF.DETAIL" />
</template>
