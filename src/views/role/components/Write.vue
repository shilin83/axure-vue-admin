<script setup lang="tsx" generic="T extends Role">
import type { RoleProps } from "./types";

import { COLUMN_ROLE, INITIAL_ROLE, assignedRole, createRole, updateRole } from "./helpers";

const { error, success, warning } = useMessage();
const { menus, permissions } = defineProps<Omit<RoleProps, "data">>();
const showDialog = ref<boolean>(false);
const isEdit = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_ROLE as T));

const rules = {
	name: chinese(),
	menus: array(),
	permissions: array(),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_ROLE.KEY.NAME,
		label: COLUMN_ROLE.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_ROLE.KEY.MENU,
		label: COLUMN_ROLE.LABEL.MENU,
		component: COMPONENT_NAME.TREE_SELECT,
		componentProps: {
			data: menus.filter((item) => item.status === true),
			disabled: isEdit.value && model.id === 1,
		},
	},
	{
		field: COLUMN_ROLE.KEY.PERMISSION,
		label: COLUMN_ROLE.LABEL.PERMISSION,
		component: COMPONENT_NAME.TREE_SELECT,
		componentProps: {
			data: permissions.filter((item) => item.status === true),
			disabled: isEdit.value && model.id === 1,
		},
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
		componentProps: {
			/** 已分配给用户的角色不允许停用 */
			beforeChange: isEdit.value
				? async () => {
						if ((await assignedRole()).includes(model.id)) {
							warning("已分配给用户，不能停用！");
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
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const { id, ...payload } = toRaw(model);
	const { code, message } = isEdit.value
		? await updateRole(id, {
				...payload,
				updatedAt: currentDate(),
			})
		: await createRole({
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

watch(
	() => showDialog.value,
	(bool) => {
		if (!bool) {
			isEdit.value = false;
			Object.assign(model, INITIAL_ROLE);
		}
	},
);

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
