<script setup lang="ts">
import type { InboundDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_INBOUND, COLUMN_INBOUND_ITEM, INBOUND_TAG } from "./helpers";

const { items } = defineProps<InboundDetailProps>();
const showDialog = ref<boolean>(false);
const inbound = ref<Inbound>();

/** 当前入库单的明细行 */
const currentItems = computed<StockIn[]>(() => {
	if (inbound.value === undefined) return [];

	return items.filter((item) => item.inboundId === inbound.value?.id);
});

/** 入库单基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_INBOUND.KEY.CODE,
		label: COLUMN_INBOUND.LABEL.CODE,
	},
	{
		field: COLUMN_INBOUND.KEY.TYPE,
		label: COLUMN_INBOUND.LABEL.TYPE,
	},
	{
		field: COLUMN_INBOUND.KEY.STATE,
		label: COLUMN_INBOUND.LABEL.STATE,
		formatter: (data: Inbound) => h(Tag, { type: INBOUND_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_INBOUND.KEY.SUPPLIER,
		label: COLUMN_INBOUND.LABEL.SUPPLIER,
		formatter: (_data: Inbound, value: string | undefined) => value || "-",
	},
	{
		field: COLUMN_INBOUND.KEY.ORDER_CODE,
		label: COLUMN_INBOUND.LABEL.ORDER_CODE,
		formatter: (_data: Inbound, value: string | undefined) => value || "-",
	},
	{
		field: COLUMN_INBOUND.KEY.STOCKTAKE,
		label: COLUMN_INBOUND.LABEL.STOCKTAKE,
		formatter: (_data: Inbound, value: string | undefined) => value || "-",
	},
	{
		field: COLUMN_INBOUND.KEY.OPERATOR,
		label: COLUMN_INBOUND.LABEL.OPERATOR,
	},
	{
		field: COLUMN_INBOUND.KEY.INBOUND_AT,
		label: COLUMN_INBOUND.LABEL.INBOUND_AT,
		formatter: (_data: Inbound, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_INBOUND.KEY.CREATED_AT,
		label: COLUMN_INBOUND.LABEL.CREATED_AT,
		formatter: (_data: Inbound, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_INBOUND.KEY.REMARK,
		label: COLUMN_INBOUND.LABEL.REMARK,
		span: 2,
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_INBOUND_ITEM.KEY.SLOT,
		label: COLUMN_INBOUND_ITEM.LABEL.SLOT,
		minWidth: 140,
		formatter: (row: StockIn) => row.slotCode || "未上架",
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.BATCH,
		label: COLUMN_INBOUND_ITEM.LABEL.BATCH,
		minWidth: 140,
		formatter: (row: StockIn) => row.batchNo || "-",
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.EXPIRY,
		label: COLUMN_INBOUND_ITEM.LABEL.EXPIRY,
		minWidth: 140,
		formatter: (row: StockIn) =>
			h(
				Tag,
				{ type: isExpiringSoon(row.expiryDate) ? "warning" : "info", content: row.expiryDate === undefined ? "-" : formatDate(row.expiryDate, "YYYY-MM-DD") },
			),
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.NAME,
		label: COLUMN_INBOUND_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.SPEC,
		label: COLUMN_INBOUND_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.UNIT,
		label: COLUMN_INBOUND_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.QUANTITY,
		label: COLUMN_INBOUND_ITEM.LABEL.QUANTITY,
		minWidth: 120,
	},
];

defineExpose<CommonExpose<Inbound>>({
	/**
	 * 打开入库单详情弹窗
	 */
	open: (row?: Inbound) => {
		showDialog.value = true;
		if (row !== undefined) inbound.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`${MENU_PATH[MENU_KEY.INBOUND]}详情`" width="1000px" height="620px">
		<div v-if="inbound !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">入库信息</span>
				</div>
				<Description :schema="baseSchema" :data="inbound" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">入库明细（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
