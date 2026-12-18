<script setup lang="tsx" generic="T extends Department">
import {
	COLUMN_DEPARTMENT,
	INITIAL_DEPARTMENT,
	assignedDepartment,
	createDepartment,
	updateDepartment,
} from "./helpers";

const { error, success, warning } = useMessage();
const showDialog = ref<boolean>(false);
const isEdit = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_DEPARTMENT as T));

const rules = {
	name: chinese(),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_DEPARTMENT.KEY.NAME,
		label: COLUMN_DEPARTMENT.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
		componentProps: {
			/** 已分配给用户的部门不允许停用 */
			beforeChange: isEdit.value
				? async () => {
						if ((await assignedDepartment()).includes(model.id)) {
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
		? await updateDepartment(id, {
				...payload,
				updatedAt: currentDate(),
			})
		: await createDepartment({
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
			Object.assign(model, INITIAL_DEPARTMENT);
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
