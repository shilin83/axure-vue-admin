<script setup lang="ts" generic="T extends Permission">
import type { PermissionProps } from "./types";

import {
	COLUMN_PERMISSION,
	INITIAL_PERMISSION,
	assignedPermission,
	createPermission,
	updatePermission,
} from "./helpers";

const { error, success, warning } = useMessage();
const { data } = defineProps<PermissionProps>();
const showDialog = ref<boolean>(false);
const isEdit = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_PERMISSION as T));

const rules = computed(() => {
	const parentCode = data.find((item) => item.id === model.parentId)?.code;

	return {
		name: chinese(),
		code: [
			required(),
			...(parentCode === undefined
				? [
						{
							validator: (_: unknown, value: string, callback: (error?: Error | string) => void) => {
								if (!/^[a-z]+$/.test(value)) {
									callback(new Error("父权限标识只能为英文字符（如 user）"));
								} else {
									callback();
								}
							},
						},
					]
				: [
						{
							validator: (_: unknown, value: string, callback: (error?: Error | string) => void) => {
								const prefix = value.split(":")[0];

								if (!/^[a-z]+:[a-z]+$/.test(value) || prefix !== parentCode) {
									callback(new Error(`子标识以 ${parentCode} 开头，（如 ${parentCode}:add）`));
								} else {
									callback();
								}
							},
						},
					]),
		],
	};
});

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_PERMISSION.KEY.PARENT,
		label: COLUMN_PERMISSION.LABEL.PARENT,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			disabled: isEdit.value && (data.find((item) => item.id === model.id)?.children?.length ?? 0) > 0,
			options: data
				.filter((item) => item.status === true && item.id !== model.id)
				.map((item) => ({
					label: item.name,
					value: item.id,
				})),
		},
	},
	{
		field: COLUMN_PERMISSION.KEY.CODE,
		label: COLUMN_PERMISSION.LABEL.CODE,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			disabled: isEdit.value && (data.find((item) => item.id === model.id)?.children?.length ?? 0) > 0,
		},
	},
	{
		field: COLUMN_PERMISSION.KEY.NAME,
		label: COLUMN_PERMISSION.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
		componentProps: {
			/** 存在子权限或已分配给角色时不允许停用 */
			beforeChange: isEdit.value
				? async () => {
						if ((data.find((item) => item.id === model.id)?.children?.length ?? 0) > 0) {
							warning("存在子权限，不能停用！");
							return false;
						}
						if ((await assignedPermission()).includes(model.id)) {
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
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const { id, ...payload } = toRaw(model);
	const { code, message } = isEdit.value
		? await updatePermission(id, {
				...payload,
				updatedAt: currentDate(),
			})
		: await createPermission({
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
			Object.assign(model, INITIAL_PERMISSION);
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
