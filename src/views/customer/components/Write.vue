<script setup lang="ts">
import { COLUMN_CUSTOMER, INITIAL_CUSTOMER, createCustomer, updateCustomer } from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<Customer>({ ...INITIAL_CUSTOMER });
const isEdit = computed<boolean>(() => model.id !== 0);

const schema: FormSchema[] = [
	{
		field: COLUMN_CUSTOMER.KEY.CODE,
		label: COLUMN_CUSTOMER.LABEL.CODE,
		component: COMPONENT_NAME.INPUT,
		componentProps: { placeholder: "留空自动生成" },
	},
	{
		field: COLUMN_CUSTOMER.KEY.NAME,
		label: COLUMN_CUSTOMER.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_CUSTOMER.KEY.CONTACT,
		label: COLUMN_CUSTOMER.LABEL.CONTACT,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_CUSTOMER.KEY.PHONE,
		label: COLUMN_CUSTOMER.LABEL.PHONE,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_CUSTOMER.KEY.INVOICE_TYPE,
		label: COLUMN_CUSTOMER.LABEL.INVOICE_TYPE,
		component: COMPONENT_NAME.SELECT,
		componentProps: { options: dictOptions(DICT_DATA.INVOICE), clearable: false },
	},
	{
		field: COLUMN_CUSTOMER.KEY.SETTLE_TYPE,
		label: COLUMN_CUSTOMER.LABEL.SETTLE_TYPE,
		component: COMPONENT_NAME.SELECT,
		componentProps: { options: dictOptions(DICT_DATA.SETTLE), clearable: false },
	},
	{
		field: COLUMN_CUSTOMER.KEY.TAX_NO,
		label: COLUMN_CUSTOMER.LABEL.TAX_NO,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_CUSTOMER.KEY.BANK_NAME,
		label: COLUMN_CUSTOMER.LABEL.BANK_NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_CUSTOMER.KEY.BANK_ACCOUNT,
		label: COLUMN_CUSTOMER.LABEL.BANK_ACCOUNT,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_CUSTOMER.KEY.ADDRESS,
		label: COLUMN_CUSTOMER.LABEL.ADDRESS,
		component: COMPONENT_NAME.INPUT,
		componentProps: { type: "textarea", rows: 2 },
	},
	{
		field: COLUMN_CUSTOMER.KEY.STATUS,
		label: COLUMN_CUSTOMER.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
	},
];

const rules = {
	name: required("请填写客户名称"),
};

/**
 * 提交客户表单（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const fn = isEdit.value ? updateCustomer : createCustomer;
	const { code, message } = await fn(toRaw(model));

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
		if (!open) Object.assign(model, INITIAL_CUSTOMER);
	},
);

defineExpose<CommonExpose<Customer>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: (row?: Customer) => {
		showDialog.value = true;
		Object.assign(model, INITIAL_CUSTOMER);

		if (row !== undefined) Object.assign(model, row);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? `编辑${MENU_PATH[MENU_KEY.CUSTOMER]}` : `新增${MENU_PATH[MENU_KEY.CUSTOMER]}`"
		width="720px"
		@submit="handleSubmit"
	>
		<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="90px" />
	</Dialog>
</template>
