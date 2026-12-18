<script setup lang="ts">
import type { StocktakeWriteProps } from "./types";

import { COLUMN_STOCKTAKE, INITIAL_STOCKTAKE, createStocktake } from "./helpers";

const { error, success } = useMessage();
const { shelves, slots } = defineProps<StocktakeWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<Stocktake>({ ...INITIAL_STOCKTAKE });

/** 仅启用货架可盘点 */
const shelfOptions = computed(() =>
	shelves
		.filter((item) => item.status !== false)
		.map((item) => ({
			id: item.id,
			value: item.id,
			label: `${item.code} · ${item.name}`,
		})),
);

/** 所选货架的已占用库位数，提示将生成的盘点行数 */
const occupiedCount = computed<number>(() => {
	if (model.shelfId === 0) return 0;

	return slots.filter((slot) => slot.shelfId === model.shelfId && slot.skuId !== undefined && slot.quantity > 0).length;
});

const rules = {
	shelfId: selected("请选择盘点货架"),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: "shelfId",
		label: COLUMN_STOCKTAKE.LABEL.SHELF_LABEL,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: shelfOptions.value,
			placeholder: "请选择货架",
			clearable: false,
		},
	},
	{
		field: COLUMN_STOCKTAKE.KEY.REMARK,
		label: COLUMN_STOCKTAKE.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如季度盘点、月度抽盘",
		},
	},
]);

/**
 * 提交新建盘点单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const { code, message } = await createStocktake(model.shelfId, model.remark);

	if (code === HTTP_CODE.CREATED) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(
	() => showDialog.value,
	(open) => {
		if (!open) Object.assign(model, INITIAL_STOCKTAKE);
	},
);

defineExpose<CommonExpose<Stocktake>>({
	/**
	 * 打开新建盘点弹窗
	 */
	open: () => {
		Object.assign(model, INITIAL_STOCKTAKE);
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`新增${MENU_PATH[MENU_KEY.STOCKTAKE]}`" width="560px" @submit="handleSubmit">
		<div class="flex-y gap-3">
			<ElAlert
				type="info"
				:closable="false"
				show-icon
				title="按货架已占用库位生成账面快照；同一货架存在未完成盘点单时不可重复建单"
			/>

			<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />

			<div v-if="model.shelfId !== 0" class="text-sm text-gray-500">
				该货架当前有
				<span class="font-semibold text-primary">{{ occupiedCount }}</span>
				个已占用库位，将生成对应数量的盘点明细
			</div>
		</div>
	</Dialog>
</template>
