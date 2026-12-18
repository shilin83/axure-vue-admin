<script setup lang="ts">
import type { StocktakeDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_STOCKTAKE, COLUMN_STOCKTAKE_ITEM, STOCKTAKE_TAG } from "./helpers";

const { items } = defineProps<StocktakeDetailProps>();
const showDialog = ref<boolean>(false);
const stocktake = ref<Stocktake>();

/** 当前盘点单的明细行 */
const currentItems = computed<StocktakeItem[]>(() => {
	if (stocktake.value === undefined) return [];

	return items.filter((item) => item.stocktakeId === stocktake.value?.id);
});

/** 盘点单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_STOCKTAKE.KEY.CODE,
		label: COLUMN_STOCKTAKE.LABEL.CODE,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.SHELF_LABEL,
		label: COLUMN_STOCKTAKE.LABEL.SHELF_LABEL,
		formatter: (data: Stocktake) => `${data.shelfCode} · ${data.shelfName}`,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.STATE,
		label: COLUMN_STOCKTAKE.LABEL.STATE,
		formatter: (data: Stocktake) => h(Tag, { type: STOCKTAKE_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_STOCKTAKE.KEY.LINES,
		label: COLUMN_STOCKTAKE.LABEL.LINES,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.DIFF_COUNT,
		label: COLUMN_STOCKTAKE.LABEL.DIFF_COUNT,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.DIFF_QUANTITY,
		label: COLUMN_STOCKTAKE.LABEL.DIFF_QUANTITY,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.OPERATOR,
		label: COLUMN_STOCKTAKE.LABEL.OPERATOR,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.AUDITOR,
		label: COLUMN_STOCKTAKE.LABEL.AUDITOR,
		formatter: (_data: Stocktake, value: string | undefined) => value || "-",
	},
	{
		field: COLUMN_STOCKTAKE.KEY.AUDITED_AT,
		label: COLUMN_STOCKTAKE.LABEL.AUDITED_AT,
		formatter: (_data: Stocktake, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_STOCKTAKE.KEY.CREATED_AT,
		label: COLUMN_STOCKTAKE.LABEL.CREATED_AT,
		formatter: (_data: Stocktake, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_STOCKTAKE.KEY.REMARK,
		label: COLUMN_STOCKTAKE.LABEL.REMARK,
		span: 2,
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.SLOT,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.SLOT,
		minWidth: 130,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.POSITION,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.POSITION,
		minWidth: 110,
		formatter: (row: StocktakeItem) => `${row.slotLayer}-${row.slotColumn}`,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.NAME,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StocktakeItem) => row.name ?? "-",
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.SPEC,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StocktakeItem) => row.spec ?? "-",
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.UNIT,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: StocktakeItem) => row.unit ?? "-",
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.BOOK,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.BOOK,
		minWidth: 110,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.ACTUAL,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.ACTUAL,
		minWidth: 110,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.DIFF,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.DIFF,
		minWidth: 100,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.REASON,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.REASON,
		minWidth: 220,
		formatter: (row: StocktakeItem) => row.reason || "-",
	},
];

defineExpose<CommonExpose<Stocktake>>({
	/**
	 * 打开盘点单详情弹窗
	 */
	open: (row?: Stocktake) => {
		showDialog.value = true;
		if (row !== undefined) stocktake.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.STOCKTAKE]}详情`" width="1100px" height="640px">
		<div v-if="stocktake !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">盘点信息</span>
				</div>
				<Description :schema="baseSchema" :data="stocktake" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">盘点明细（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
