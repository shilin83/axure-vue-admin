<script setup lang="tsx">
import type { PayableWriteProps } from "./types";

import { COLUMN_PAYABLE, initialPayable } from "./helpers";

const { error, success } = useMessage();
const { suppliers } = defineProps<PayableWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<PayableInput>(initialPayable());

/** 可选供应商：仅启用的合作供应商可挂应付 */
const supplierOptions = computed(() =>
	suppliers.filter((row) => row.status !== false).map((row) => ({ value: row.id, label: row.name })),
);

/** 供应商开户行与账号，便于财务核对付款账户 */
const supplierHint = computed<string>(() => {
	const supplier = suppliers.find((row) => row.id === model.supplierId);

	if (supplier === undefined) return "选择供应商后自动带出银行账户与发票类型";

	return `${supplier.bankName} · ${supplier.bankAccount} · ${supplier.invoiceType}`;
});

const schema = computed<FormSchema[]>(() => [
	{
		field: "supplierId",
		label: COLUMN_PAYABLE.LABEL.SUPPLIER,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: supplierOptions.value,
			placeholder: "请选择供应商",
			clearable: false,
			filterable: true,
		},
	},
	{
		field: "amount",
		label: COLUMN_PAYABLE.LABEL.AMOUNT,
		customRender: () => <ElInputNumber v-model={model.amount} min={0} precision={2} class="w-full" />,
	},
	{
		field: "termDays",
		label: COLUMN_PAYABLE.LABEL.TERM,
		customRender: () => <ElInputNumber v-model={model.termDays} min={0} precision={0} class="w-full" />,
	},
	{
		field: "billDate",
		label: COLUMN_PAYABLE.LABEL.BILL_DATE,
		customRender: () => <ElDatePicker v-model={model.billDate} type="date" placeholder="请选择发生日期" class="w-full" />,
	},
	{
		field: "remark",
		label: COLUMN_PAYABLE.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如合同号、采购事由",
		},
	},
]);

const rules = {
	supplierId: selected("请选择供应商"),
	amount: required("请填写应付金额"),
	termDays: required("请填写账期天数"),
	billDate: required("请选择发生日期"),
};

// 切换供应商时按结算方式带出默认账期，减少手工填写
watch(
	() => model.supplierId,
	(supplierId) => {
		const supplier = suppliers.find((row) => row.id === supplierId);

		if (supplier !== undefined) model.termDays = SETTLE_TERM[supplier.settleType] ?? 30;
	},
);

/**
 * 提交手工录入的应付单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const { code, message } = await createPayable(toRaw(model));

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
		if (!open) Object.assign(model, initialPayable());
	},
);

defineExpose<CommonExpose<Payable>>({
	/**
	 * 打开应付补录弹窗并重置表单
	 */
	open: () => {
		Object.assign(model, initialPayable());
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="`新增${MENU_PATH[MENU_KEY.PAYABLE]}`"
		width="720px"
		height="540px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<ElAlert type="info" :closable="false" show-icon :title="supplierHint" />
			<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
		</div>
	</Dialog>
</template>
