<script setup lang="tsx" generic="T extends Goods">
import type { GoodsProps } from "./types";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_GOODS } from "./helpers";

const { data } = defineProps<GoodsProps>();
const writeRef = ref<CommonExpose<T>>();
const detailRef = ref<CommonExpose<T>>();

const schema = computed<TableSchema[]>(() => [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},
	{
		field: COLUMN_GOODS.KEY.IMAGE,
		label: COLUMN_GOODS.LABEL.IMAGE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => <ElImage src={row.image} previewSrcList={[row.image]} previewTeleported />,
	},
	{
		field: COLUMN_GOODS.KEY.CATEGORY,
		label: COLUMN_GOODS.LABEL.CATEGORY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		filterMethod: (value: CategoryName, row: T) => row.category === value,
		filters: Object.values(DICT_DATA.CATEGORY)
			.filter((value) => value !== "")
			.map((value) => ({
				value,
				text: value,
			})),
	},
	{
		field: COLUMN_GOODS.KEY.BRAND,
		label: COLUMN_GOODS.LABEL.BRAND,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_GOODS.KEY.NAME,
		label: COLUMN_GOODS.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_GOODS.KEY.DESC,
		label: COLUMN_GOODS.LABEL.DESC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		filters: filterStatus(),
		filterMethod: (value: boolean, row: T) => row.status === value,
	},
	{
		field: TABLE_COLUMN.KEY.CREATED_AT,
		label: TABLE_COLUMN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: TABLE_COLUMN.KEY.UPDATED_AT,
		label: TABLE_COLUMN.LABEL.UPDATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
]);
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.GOODS_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>
		</div>

		<Table :schema="schema" :data="data">
			<template #operation="{ row }">
				<Button
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as T)"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.GOODS_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" />
	<Detail :ref="COMPONENT_REF.DETAIL" />
</template>
