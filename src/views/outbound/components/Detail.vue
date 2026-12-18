<script setup lang="ts">
import type { OutboundDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_OUTBOUND, COLUMN_OUTBOUND_ITEM, OUTBOUND_TAG } from "./helpers";

const { items } = defineProps<OutboundDetailProps>();
const showDialog = ref<boolean>(false);
const outbound = ref<Outbound>();

/** 当前出库单的明细行 */
const currentItems = computed<OutboundItem[]>(() => {
	if (outbound.value === undefined) return [];

	return items.filter((item) => item.outboundId === outbound.value?.id);
});

/** 出库单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_OUTBOUND.KEY.CODE,
		label: COLUMN_OUTBOUND.LABEL.CODE,
	},
	{
		field: COLUMN_OUTBOUND.KEY.TYPE,
		label: COLUMN_OUTBOUND.LABEL.TYPE,
	},
	{
		field: COLUMN_OUTBOUND.KEY.TARGET,
		label: COLUMN_OUTBOUND.LABEL.TARGET,
	},
	{
		field: COLUMN_OUTBOUND.KEY.SALES_ORDER,
		label: COLUMN_OUTBOUND.LABEL.SALES_ORDER,
		formatter: (_data: Outbound, value: string | undefined) => value ?? "-",
	},
	{
		field: COLUMN_OUTBOUND.KEY.STOCKTAKE,
		label: COLUMN_OUTBOUND.LABEL.STOCKTAKE,
		formatter: (_data: Outbound, value: string | undefined) => value ?? "-",
	},
	{
		field: COLUMN_OUTBOUND.KEY.AMOUNT,
		label: COLUMN_OUTBOUND.LABEL.AMOUNT,
		formatter: (_data: Outbound, value: number | undefined) => `¥ ${(value ?? 0).toFixed(2)}`,
	},
	{
		field: COLUMN_OUTBOUND.KEY.STATE,
		label: COLUMN_OUTBOUND.LABEL.STATE,
		formatter: (data: Outbound) => h(Tag, { type: OUTBOUND_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_OUTBOUND.KEY.OPERATOR,
		label: COLUMN_OUTBOUND.LABEL.OPERATOR,
	},
	{
		field: COLUMN_OUTBOUND.KEY.OUTBOUND_AT,
		label: COLUMN_OUTBOUND.LABEL.OUTBOUND_AT,
		formatter: (_data: Outbound, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_OUTBOUND.KEY.CREATED_AT,
		label: COLUMN_OUTBOUND.LABEL.CREATED_AT,
		formatter: (_data: Outbound, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_OUTBOUND.KEY.REMARK,
		label: COLUMN_OUTBOUND.LABEL.REMARK,
		span: 2,
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.SLOT,
		label: COLUMN_OUTBOUND_ITEM.LABEL.SLOT,
		minWidth: 140,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.NAME,
		label: COLUMN_OUTBOUND_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.SPEC,
		label: COLUMN_OUTBOUND_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.UNIT,
		label: COLUMN_OUTBOUND_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.QUANTITY,
		label: COLUMN_OUTBOUND_ITEM.LABEL.QUANTITY,
		minWidth: 120,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.PRICE,
		label: COLUMN_OUTBOUND_ITEM.LABEL.PRICE,
		minWidth: 120,
		formatter: (row: OutboundItem) => `¥ ${row.price.toFixed(2)}`,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.AMOUNT,
		label: COLUMN_OUTBOUND_ITEM.LABEL.AMOUNT,
		minWidth: 120,
		formatter: (row: OutboundItem) => `¥ ${row.amount.toFixed(2)}`,
	},
];

defineExpose<CommonExpose<Outbound>>({
	/**
	 * 打开出库单详情弹窗
	 */
	open: (row?: Outbound) => {
		showDialog.value = true;
		if (row !== undefined) outbound.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.OUTBOUND]}详情`" width="1000px" height="600px">
		<div v-if="outbound !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">出库信息</span>
				</div>
				<Description :schema="baseSchema" :data="outbound" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">出库明细（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
