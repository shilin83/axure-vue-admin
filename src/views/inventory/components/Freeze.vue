<script setup lang="tsx">
import { freezeInventory, unfreezeInventory } from "./helpers";

/** 冻结模式：冻结占用可用库存，解冻释放冻结数量 */
const FREEZE_MODE = {
	FREEZE: "freeze",
	UNFREEZE: "unfreeze",
} as const;

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive({
	id: 0,
	name: "",
	quantity: 0,
	frozenQuantity: 0,
	mode: FREEZE_MODE.UNFREEZE as string,
	amount: 1,
	reason: "",
});

/** 可用库存 = 当前库存 - 冻结数量 */
const available = computed<number>(() => Math.max(0, model.quantity - model.frozenQuantity));

/** 冻结/解冻切换选项 */
const MODE_OPTIONS: SelectOption[] = [
	{ value: FREEZE_MODE.FREEZE, label: "冻结库存" },
	{ value: FREEZE_MODE.UNFREEZE, label: "解冻库存" },
];

const rules = {
	amount: required("请填写冻结或解冻数量"),
	reason: required("请填写操作原因"),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: "mode",
		label: "操作类型",
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: MODE_OPTIONS,
		},
	},
	{
		field: "amount",
		label: "数量",
		customRender: () => <ElInputNumber v-model={model.amount} min={1} max={model.mode === FREEZE_MODE.FREEZE ? available.value : model.frozenQuantity} precision={0} class="w-full" />,
	},
	{
		field: "reason",
		label: "操作原因",
		customRender: () => <ElInput v-model={model.reason} type="textarea" maxlength={100} show-word-limit rows={2} />,
	},
]);

/** 切换操作类型时把数量重置到合法区间，避免沿用上一模式的超限值 */
watch(
	() => model.mode,
	() => {
		model.amount = 1;
	},
);

/**
 * 提交冻结/解冻
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const handler = model.mode === FREEZE_MODE.FREEZE ? freezeInventory : unfreezeInventory;
	const { code, message } = await handler(model.id, model.amount, model.reason);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<Inventory>>({
	/**
	 * 打开冻结/解冻弹窗，回填当前库存与冻结数量
	 */
	open: (row?: Inventory) => {
		if (row === undefined) return;

		Object.assign(model, {
			id: row.id,
			name: row.name,
			quantity: row.quantity,
			frozenQuantity: row.frozenQuantity ?? 0,
			mode: FREEZE_MODE.FREEZE,
			amount: 1,
			reason: "",
		});

		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="冻结 / 解冻库存" width="520px" @submit="handleSubmit">
		<div class="mb-4 flex-y gap-1 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
			<span>{{ model.name }}</span>
			<span>当前库存 {{ model.quantity }} · 冻结 {{ model.frozenQuantity }} · 可用 {{ available }}</span>
		</div>

		<Form
			:ref="COMPONENT_REF.FORM"
			:schema="schema"
			:model="model"
			:rules="rules"
			label-width="90px"
		/>
	</Dialog>
</template>
