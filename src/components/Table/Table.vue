<script setup lang="ts">
import type { TableProps, SortProps } from "./types";
import type { TableInstance } from "element-plus";

const { pagination = true, operationWidth = 300, schema, data } = defineProps<TableProps>();
const selection = defineModel<any[]>();
const currentPage = ref<number>(1);
const pageSize = ref<number>(10);
const treeRows = ref<any[]>([]);
const filterValues = reactive<Recordable<any[]>>({});
const tableRef = useTemplateRef<TableInstance>("tableRef");

const sortState = ref<SortProps>({
	prop: "",
	order: null,
});

/** 按列筛选配置过滤数据 */
const filteredData = computed<any[]>(() => {
	const entries = Object.entries(filterValues);
	if (entries.length === 0) return data;

	return data.filter((row) =>
		entries.every(([field, values]) => {
			const column = schema.find((item) => item.field === field);
			if (column === undefined || column.filterMethod === undefined) return true;

			return values.some((value) => column.filterMethod?.(value, row));
		}),
	);
});

const sortedData = computed<any[]>(() => {
	const { prop, order } = sortState.value;
	if (prop === "" || order === null) return filteredData.value;

	const direction = order === "ascending" ? 1 : -1;

	return [...filteredData.value].sort((a, b) => compareByProp(a[prop ?? ""], b[prop ?? ""]) * direction);
});

const pagedData = computed<any[]>(() => {
	if (!pagination) return sortedData.value;

	const start = (currentPage.value - 1) * pageSize.value;
	const end = start + pageSize.value;

	return sortedData.value.slice(start, end);
});

const total = computed<number>(() => filteredData.value.length);

/**
 * 处理表格列排序变更，更新排序状态并重置到第一页
 *
 * @param params 排序参数（字段与排序方向）
 *
 * @returns 无内容
 */
function handleSortChange(params: SortProps): void {
	sortState.value = {
		prop: params.prop ?? "",
		order: params.order,
	};

	if (pagination) currentPage.value = 1;
}

/**
 * 处理行展开状态变更：手风琴模式下，任意一行被展开时收起其余所有已展开行
 *
 * @param row 当前触发展开/收起的行数据
 * @param expanded 树形/懒加载场景为当前行展开状态（boolean）
 *
 * @returns 无内容
 */
function handleExpandChange(row: any, expanded: any[] | boolean): void {
	if (expanded) {
		treeRows.value.filter((item) => item !== row).forEach((item) => tableRef.value?.toggleRowExpansion(item, false));
		treeRows.value = [row];
	} else {
		treeRows.value = treeRows.value.filter((item) => item !== row);
	}
}

/**
 * 处理表格列筛选条件变更，更新筛选值并重置到第一页
 *
 * @param filters 各字段的筛选值集合
 *
 * @returns 无内容
 */
function handleFilterChange(filters: Recordable<any[]>): void {
	for (const key of Object.keys(filterValues)) delete filterValues[key];

	Object.entries(filters).forEach(([field, values]) => {
		if (values.length > 0) filterValues[field] = values;
	});

	if (pagination) currentPage.value = 1;
}

/**
 * 根据属性值比较两条数据（用于列排序），空值优先、数字按差值、其余按中文本地化比较
 *
 * @param a 参与比较的字段值
 * @param b 参与比较的字段值
 *
 * @returns 比较结果：负数、零或正数
 */
function compareByProp(a: unknown, b: unknown): number {
	if (a === b) return 0;
	if (a === null || a === undefined) return 1;
	if (b === null || b === undefined) return -1;
	if (typeof a === "number" && typeof b === "number") return a - b;

	return String(a).localeCompare(String(b), "zh-CN");
}

/**
 * 统一处理分页与选中状态变化：选中清空时取消勾选，数据量变化时收敛页码
 *
 * @returns 无内容
 */
watch(
	[() => filteredData.value.length, () => pageSize.value, () => selection.value],
	([length, size, rows]) => {
		if (rows !== undefined && rows.length === 0) tableRef.value?.clearSelection();
		if (!pagination) return;

		const maxPage = Math.max(1, Math.ceil(length / size));
		currentPage.value = Math.min(currentPage.value, maxPage);
	},
	{
		immediate: true,
	},
);
</script>

<template>
	<ElTable
		ref="tableRef"
		style="width: 100%"
		:data="pagedData"
		:size="size"
		:row-key="TABLE_COLUMN.KEY.ID"
		@sort-change="handleSortChange"
		@filter-change="handleFilterChange"
		@expand-change="handleExpandChange"
		@selection-change="(rows: any[]) => (selection = rows)"
		border
		stripe
	>
		<ElTableColumn
			v-for="item in schema"
			align="center"
			:key="item.field"
			:prop="item.field"
			:label="item.label"
			:type="item.type"
			:sortable="item.sortable"
			:filters="item.filters"
			:formatter="item.formatter"
			:min-width="item.minWidth"
			:column-key="item.field"
			:selectable="selectable"
			show-overflow-tooltip
		>
			<template #default="{ row }">
				<template v-if="item.type === 'expand'">
					<slot name="expand" :row="row" />
				</template>

				<template v-else-if="item.formatter === undefined && item.field === TABLE_COLUMN.KEY.STATUS">
					<Switch v-model="row[item.field]" disabled />
				</template>

				<template v-else-if="item.field === TABLE_COLUMN.KEY.CREATED_AT || item.field === TABLE_COLUMN.KEY.UPDATED_AT">
					{{ row[item.field] !== undefined ? formatDate(row[item.field]) : "" }}
				</template>
			</template>
		</ElTableColumn>

		<ElTableColumn v-if="$slots.operation" :width="operationWidth" align="center" fixed="right" label="操作">
			<template #default="{ row, $index }">
				<slot name="operation" :row="row" :$index="$index" />
			</template>
		</ElTableColumn>
	</ElTable>

	<div v-if="pagination" class="flex-center-x mt-5 justify-between">
		<div class="flex-center-x gap-2 text-sm text-gray-500">
			<ElPagination
				size="small"
				layout="prev, pager, next"
				:total="total"
				:current-page="currentPage"
				:page-size="pageSize"
				@current-change="(val: number) => (currentPage = val)"
				background
			/>

			<Select
				v-model="pageSize"
				class="w-25!"
				size="small"
				:clearable="false"
				:options="
					[10, 20, 50, 100].map((value) => ({
						value,
						label: `每页 ${value} 条`,
					}))
				"
			/>
		</div>

		<div class="text-sm">共 {{ total }} 条</div>
	</div>
</template>
