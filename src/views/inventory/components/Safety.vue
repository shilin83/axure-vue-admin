<script setup lang="tsx">
import { COLUMN_INVENTORY, updateSafetyStock } from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive({
	id: 0,
	name: "",
	quantity: 0,
	safetyStock: 0,
});

const rules = {
	safetyStock: required(),
};

const schema: FormSchema[] = [
	{
		field: COLUMN_INVENTORY.KEY.SAFETY_STOCK,
		label: COLUMN_INVENTORY.LABEL.SAFETY_STOCK,
		customRender: () => <ElInputNumber v-model={model.safetyStock} min={0} precision={0} class="w-full" />,
	},
];

/**
 * 提交安全库存设置
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const { code, message } = await updateSafetyStock(model.id, model.safetyStock);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<Inventory>>({
	/**
	 * 打开安全库存设置弹窗，回填当前库存信息
	 */
	open: (row?: Inventory) => {
		if (row === undefined) return;

		Object.assign(model, {
			id: row.id,
			name: row.name,
			quantity: row.quantity,
			safetyStock: row.safetyStock,
		});

		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="设置安全库存" width="520px" @submit="handleSubmit">
		<div class="mb-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
			{{ model.name }} · 当前库存 {{ model.quantity }}
		</div>

		<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="100px" />
	</Dialog>
</template>
