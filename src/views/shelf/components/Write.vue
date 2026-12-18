<script setup lang="tsx">
import {
	COLUMN_SHELF,
	INITIAL_SHELF,
	SHELF_CODE_PATTERN,
	SHELF_SIZE,
	createShelf,
	updateShelf,
} from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<Shelf>({ ...INITIAL_SHELF });
const isEdit = computed<boolean>(() => model.id !== 0);

/** 绑定分类下拉：排除字典中的空值 */
const categoryOptions = computed<DictOptions[]>(() => dictOptions(DICT_DATA.CATEGORY));

const rules = {
	code: [
		required("请输入货架编码"),
		{
			validator: (_: unknown, value: string, callback: (error?: Error | string) => void) => {
				if (SHELF_CODE_PATTERN.test(value.trim().toUpperCase())) {
					callback();
				} else {
					callback(new Error("货架编码必须为 1~2 位大写字母"));
				}
			},
			trigger: "blur",
		},
	],
	name: required("请输入货架名称"),
	category: required("请选择绑定分类"),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_SHELF.KEY.CODE,
		label: COLUMN_SHELF.LABEL.CODE,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			disabled: isEdit.value,
			placeholder: "1~2 位大写字母，如 A",
		},
	},
	{
		field: COLUMN_SHELF.KEY.NAME,
		label: COLUMN_SHELF.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: "如：手机数码货架",
		},
	},
	{
		field: COLUMN_SHELF.KEY.CATEGORY,
		label: COLUMN_SHELF.LABEL.CATEGORY,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: categoryOptions.value,
			placeholder: "请选择绑定分类",
		},
	},
	{
		field: COLUMN_SHELF.KEY.LAYERS,
		label: COLUMN_SHELF.LABEL.LAYERS,
		customRender: () => (
			<ElInputNumber
				v-model={model.layers}
				min={SHELF_SIZE.MIN}
				max={SHELF_SIZE.MAX}
				precision={0}
				class="w-full"
			/>
		),
	},
	{
		field: COLUMN_SHELF.KEY.COLUMNS,
		label: COLUMN_SHELF.LABEL.COLUMNS,
		customRender: () => (
			<ElInputNumber
				v-model={model.columns}
				min={SHELF_SIZE.MIN}
				max={SHELF_SIZE.MAX}
				precision={0}
				class="w-full"
			/>
		),
	},
	{
		field: COLUMN_SHELF.KEY.REMARK,
		label: COLUMN_SHELF.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填",
		},
	},
]);

/**
 * 提交货架表单（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const data = toRaw(model) as Shelf;
	const { code, message } = isEdit.value ? await updateShelf(data) : await createShelf(data);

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
		if (!open) Object.assign(model, INITIAL_SHELF);
	},
);

defineExpose<CommonExpose<Shelf>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: (row?: Shelf) => {
		Object.assign(model, INITIAL_SHELF, row ?? {});

		// 层号从下往上，新增货架默认按 3 层 × 3 列生成库位
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? `${BUTTON_ATTR.EDIT.TEXT}货架` : `${BUTTON_ATTR.ADD.TEXT}货架`"
		width="560px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-3">
			<ElAlert
				type="info"
				:closable="false"
				show-icon
				title="第 1 层为最底层，层号向上递增；保存后按层 × 列自动生成库位"
			/>

			<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="100px" />
		</div>
	</Dialog>
</template>
