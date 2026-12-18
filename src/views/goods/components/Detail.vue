<script setup lang="ts" generic="T extends Goods">
import { COLUMN_GOODS, COLUMN_SKU, fetchSku } from "./helpers";

const showDialog = ref(false);
const goods = ref<T>();
const skuList = ref<Sku[]>([]);

const schema: TableSchema[] = [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_SKU.KEY.SPEC,
		label: COLUMN_SKU.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_SKU.KEY.UNIT,
		label: COLUMN_SKU.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];

defineExpose<CommonExpose<T>>({
	/**
	 * 打开商品详情弹窗并加载对应 SKU
	 */
	open: (row?: T) => {
		showDialog.value = true;

		if (row !== undefined) {
			goods.value = row;
			fetchSku(row.id).then((items) => (skuList.value = items));
		}
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="BUTTON_ATTR.DETAIL.TEXT" width="800px">
		<div v-if="goods !== undefined" class="flex gap-5">
			<div class="w-60 shrink-0">
				<ElImage :src="goods.image" fit="cover" class="h-60 w-full rounded-lg" />
			</div>

			<div class="flex-(y 1) gap-2">
				<h3 class="text-lg leading-tight font-semibold">{{ goods.name }}</h3>

				<div class="grid-(~ cols-2) gap-(x-5 y-2) text-sm">
					<div class="flex-center-x">
						<span class="w-20 text-gray-400">{{ COLUMN_GOODS.LABEL.BRAND }}</span>
						<span>{{ goods.brand }}</span>
					</div>
					<div class="flex-center-x">
						<span class="w-20 text-gray-400">{{ COLUMN_GOODS.LABEL.CATEGORY }}</span>
						<span>{{ goods.category }}</span>
					</div>
				</div>
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" class="text-gray-400" />
					<span class="flex-1 leading-relaxed text-gray-600">{{ goods.desc || "暂无描述" }}</span>
				</div>
			</div>
		</div>

		<div v-if="skuList.length > 0" class="mt-5">
			<div class="flex-center-x mb-2 gap-2">
				<Icon icon="mdi:format-list-bulleted" />
				<span class="font-semibold">SKU 规格</span>
				<span class="text-(xs gray-400)">({{ skuList.length }})</span>
			</div>

			<Table :schema="schema" :data="skuList" :pagination="false" />
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
