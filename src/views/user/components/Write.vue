<script setup lang="tsx" generic="T extends User">
import type { UserProps } from "./types";

import circleFlags from "@iconify/json/json/circle-flags.json";

import { COLUMN_USER, INITIAL_USER, createUser, updateUser } from "./helpers";

const { error, success } = useMessage();
const { roles, departments } = defineProps<Omit<UserProps, "data">>();
const showDialog = ref<boolean>(false);
const isEdit = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_USER as T));

const rules = {
	account: alphanumeric(),
	name: chinese(),
	phone: phone(),
	avatar: required(),
	department: selected(),
	roles: array("请选择1-2个角色"),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_USER.KEY.NAME,
		label: COLUMN_USER.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_USER.KEY.ACCOUNT,
		label: COLUMN_USER.LABEL.ACCOUNT,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			disabled: isEdit.value,
		},
	},
	{
		field: COLUMN_USER.KEY.PHONE,
		label: COLUMN_USER.LABEL.PHONE,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_USER.KEY.AVATAR,
		label: COLUMN_USER.LABEL.AVATAR,
		customRender: () => (
			<Icon
				v-model={model.avatar}
				icons={Object.keys(circleFlags.icons).map((key) => `${circleFlags.prefix}:${key}`)}
				picker
			/>
		),
	},
	{
		field: COLUMN_USER.KEY.DEPARTMENT,
		label: COLUMN_USER.LABEL.DEPARTMENT,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: departments
				.filter((item) => item.status === true)
				.map((item) => ({
					label: item.name,
					value: item.id,
				})),
		},
	},
	{
		field: COLUMN_USER.KEY.ROLES,
		label: COLUMN_USER.LABEL.ROLES,
		customRender: () => (
			<ElCheckboxGroup v-model={model.roles} max={2}>
				{roles
					.filter((item) => item.status === true)
					.map((item) => (
						<ElCheckbox key={item.id} value={item.id} label={item.name} />
					))}
			</ElCheckboxGroup>
		),
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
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
		? await updateUser(id, {
				...payload,
				updatedAt: currentDate(),
			})
		: await createUser({
				...payload,
				password: DEFAULT_USER.PASSWORD,
				email: `${payload.account}${DEFAULT_USER.EMAIL_SUFFIX}`,
				createdAt: currentDate(),
			});

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch([() => showDialog.value, () => model.avatar], ([bool, avatar]) => {
	if (avatar !== "") formRef.value?.clearValidate(COLUMN_USER.KEY.AVATAR);

	if (!bool) {
		isEdit.value = false;
		Object.assign(model, INITIAL_USER);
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
