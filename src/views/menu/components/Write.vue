<script setup lang="tsx" generic="T extends Menu">
import type { MenuProps } from "./types";

import flagpack from "@iconify/json/json/flagpack.json";

import { COLUMN_MENU, INITIAL_MENU, assignedMenu, createMenu, updateMenu } from "./helpers";

const { error, success, warning } = useMessage();
const { data } = defineProps<MenuProps>();
const showDialog = ref<boolean>(false);
const isEdit = ref<boolean>(false);
const formRef = useTemplateRef<FormExpose>(COMPONENT_REF.FORM);
const model = reactive<T>(Object.assign({}, INITIAL_MENU as T));

const rules = {
	code: alphanumeric(),
	name: chinese(),
	icon: required(),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_MENU.KEY.PARENT,
		label: COLUMN_MENU.LABEL.PARENT,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: data
				.filter((item) => item.status === true && item.id !== model.id)
				.map((item) => ({
					label: item.name,
					value: item.id,
				})),
		},
	},
	{
		field: COLUMN_MENU.KEY.CODE,
		label: COLUMN_MENU.LABEL.CODE,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_MENU.KEY.NAME,
		label: COLUMN_MENU.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_MENU.KEY.ICON,
		label: COLUMN_MENU.LABEL.ICON,
		customRender: () => (
			<Icon v-model={model.icon} icons={Object.keys(flagpack.icons).map((key) => `${flagpack.prefix}:${key}`)} picker />
		),
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
		componentProps: {
			/** 存在子菜单或已分配给角色时不允许停用 */
			beforeChange: isEdit.value
				? async () => {
						if ((data.find((item) => item.id === model.id)?.children?.length ?? 0) > 0) {
							warning("存在子菜单，不能停用！");
							return false;
						}
						if ((await assignedMenu()).includes(model.id)) {
							warning("已分配给角色，不能停用！");
							return false;
						}
						return true;
					}
				: undefined,
		},
	},
]);

/**
 * 提交表单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === null) return;
	if (!(await formRef.value.validate())) return;

	const { id, ...payload } = toRaw(model);
	const { code, message } = isEdit.value
		? await updateMenu(id, {
				...payload,
				updatedAt: currentDate(),
			})
		: await createMenu({
				...payload,
				createdAt: currentDate(),
			});

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch([() => showDialog.value, () => model.icon], ([bool, icon]) => {
	if (icon !== "") formRef.value?.clearValidate(COLUMN_MENU.KEY.ICON);

	if (!bool) {
		isEdit.value = false;
		Object.assign(model, INITIAL_MENU);
	}
});

defineExpose<CommonExpose<T>>({
	/**
	 * 打开弹窗；传入行数据时进入编辑，否则重置为新增状态
	 */
	open: (row?: T) => {
		showDialog.value = true;

		if (row !== undefined) {
			isEdit.value = true;
			Object.assign(model, row);
		}
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="isEdit ? BUTTON_ATTR.EDIT.TEXT : BUTTON_ATTR.ADD.TEXT" @submit="handleSubmit">
		<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" />
	</Dialog>
</template>
