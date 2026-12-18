<script setup lang="tsx">
import { COLUMN_RECEIVABLE, initialReceivable } from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<ReceivableInput>(initialReceivable());

const schema = computed<FormSchema[]>(() => [
	{
		field: "customerName",
		label: COLUMN_RECEIVABLE.LABEL.CUSTOMER,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: "请输入客户名称",
		},
	},
	{
		field: "amount",
		label: COLUMN_RECEIVABLE.LABEL.AMOUNT,
		customRender: () => <ElInputNumber v-model={model.amount} min={0} precision={2} class="w-full" />,
	},
	{
		field: "termDays",
		label: COLUMN_RECEIVABLE.LABEL.TERM,
		customRender: () => <ElInputNumber v-model={model.termDays} min={0} precision={0} class="w-full" />,
	},
	{
		field: "billDate",
		label: COLUMN_RECEIVABLE.LABEL.BILL_DATE,
		customRender: () => <ElDatePicker v-model={model.billDate} type="date" placeholder="请选择发生日期" class="w-full" />,
	},
	{
		field: "invoiceType",
		label: "发票类型",
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.INVOICE),
			clearable: false,
		},
	},
	{
		field: "remark",
		label: COLUMN_RECEIVABLE.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如合同号、赊销原因",
		},
	},
]);

const rules = {
	customerName: required("请填写客户名称"),
	amount: required("请填写应收金额"),
	termDays: required("请填写账期天数"),
	billDate: required("请选择发生日期"),
};

/**
 * 提交手工录入的应收单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const { code, message } = await createReceivable(toRaw(model));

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
		if (!open) Object.assign(model, initialReceivable());
	},
);

defineExpose<CommonExpose<Receivable>>({
	/**
	 * 打开应收补录弹窗并重置表单
	 */
	open: () => {
		Object.assign(model, initialReceivable());
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="`新增${MENU_PATH[MENU_KEY.RECEIVABLE]}`"
		width="720px"
		height="520px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<ElAlert
				type="info"
				:closable="false"
				show-icon
				title="手工补录用于无业务单据的往来账（如线下赊销）；销售出库产生的应收由系统在确认出库时自动生成"
			/>
			<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
		</div>
	</Dialog>
</template>
