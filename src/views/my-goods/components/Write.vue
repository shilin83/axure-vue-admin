<script setup lang="tsx" generic="T extends SupplierGoods">
import type { WriteProps } from "./types";

import { omit } from "es-toolkit/object";

import {
	COLUMN_SUPPLIER_GOODS,
	INITIAL_SUPPLIER_GOODS,
	createSupplierGoods,
	updateSupplierGoods,
} from "./helpers";

const { error, success } = useMessage();
const { supplierId } = defineProps<WriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_SUPPLIER_GOODS as T));
const isEdit = computed<boolean>(() => model.id !== 0);

const rules = {
	code: required(),
	name: required(),
	category: required(),
	spec: required(),
	unit: required(),
	supplyPrice: required(),
	minOrder: required(),
	leadTime: required(),
	stock: required(),
};

const schema: FormSchema[] = [
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.CODE,
		label: COLUMN_SUPPLIER_GOODS.LABEL.CODE,
		component: COMPONENT_NAME.INPUT,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.NAME,
		label: COLUMN_SUPPLIER_GOODS.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.CATEGORY,
		label: COLUMN_SUPPLIER_GOODS.LABEL.CATEGORY,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.CATEGORY),
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.UNIT,
		label: COLUMN_SUPPLIER_GOODS.LABEL.UNIT,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.UNIT),
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.SPEC,
		label: COLUMN_SUPPLIER_GOODS.LABEL.SPEC,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.SUPPLY_PRICE,
		label: COLUMN_SUPPLIER_GOODS.LABEL.SUPPLY_PRICE,
		customRender: () => <ElInputNumber v-model={model.supplyPrice} min={0} precision={2} class="w-full" />,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.TAX_RATE,
		label: COLUMN_SUPPLIER_GOODS.LABEL.TAX_RATE,
		customRender: () => <ElInputNumber v-model={model.taxRate} min={0} max={100} class="w-full" />,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.MIN_ORDER,
		label: COLUMN_SUPPLIER_GOODS.LABEL.MIN_ORDER,
		customRender: () => <ElInputNumber v-model={model.minOrder} min={1} class="w-full" />,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.LEAD_TIME,
		label: COLUMN_SUPPLIER_GOODS.LABEL.LEAD_TIME,
		customRender: () => <ElInputNumber v-model={model.leadTime} min={1} max={365} class="w-full" />,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.STOCK,
		label: COLUMN_SUPPLIER_GOODS.LABEL.STOCK,
		customRender: () => <ElInputNumber v-model={model.stock} min={0} class="w-full" />,
		colProps: {
			span: 12,
		},
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
		colProps: {
			span: 12,
		},
	},
];

/**
 * 提交商品表单（新增或更新）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const data = toRaw(model);
	const { code, message } = isEdit.value
		? await updateSupplierGoods(data)
		: await createSupplierGoods({
				...omit(data, [TABLE_COLUMN.KEY.ID]),
				supplierId,
			});

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(
	() => showDialog.value,
	(open) => {
		if (!open) Object.assign(model, INITIAL_SUPPLIER_GOODS);
	},
);

defineExpose<CommonExpose<T>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: (row?: T) => {
		showDialog.value = true;

		if (row === undefined) {
			Object.assign(model, INITIAL_SUPPLIER_GOODS, { supplierId });
			return;
		}

		Object.assign(model, row);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? BUTTON_ATTR.EDIT.TEXT : BUTTON_ATTR.ADD.TEXT"
		width="800px"
		height="520px"
		@submit="handleSubmit"
	>
		<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="130px" />
	</Dialog>
</template>
