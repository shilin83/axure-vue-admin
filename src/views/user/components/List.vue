<script setup lang="tsx" generic="T extends User">
import type { UserProps } from "./types";

import Write from "./Write.vue";
import { COLUMN_USER, resetPassword, deleteUser } from "./helpers";

const { error, success } = useMessage();
const { data, roles, departments } = defineProps<UserProps<T>>();
const writeRef = ref<CommonExpose<T>>();
const keyword = ref<string>("");

/** 按账号、姓名或手机号关键字过滤用户列表 */
const filteredData = computed<T[]>(() => {
	const text = keyword.value.trim().toLowerCase();
	if (text === "") return data;

	return data.filter((item) =>
		[item.account, item.name, item.phone].some((field) => field.toLowerCase().includes(text)),
	);
});

const schema = computed<TableSchema[]>(() => [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},
	{
		field: COLUMN_USER.KEY.AVATAR,
		label: COLUMN_USER.LABEL.AVATAR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => <Icon class="mx-auto h-5 w-5" icon={row.avatar} />,
	},
	{
		field: COLUMN_USER.KEY.NAME,
		label: COLUMN_USER.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_USER.KEY.DEPARTMENT,
		label: COLUMN_USER.LABEL.DEPARTMENT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => departments.find((department) => department.id === row.department)?.name ?? "",
		filterMethod: (value: number, row: T) => row.department === value,
		filters: departments.map((department) => ({
			text: department.name,
			value: department.id,
		})),
	},
	{
		field: COLUMN_USER.KEY.ROLES,
		label: COLUMN_USER.LABEL.ROLES,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) =>
			roles
				.filter((item) => row.roles.includes(item.id))
				.map((item) => item.name)
				.join("、"),
	},
	{
		field: COLUMN_USER.KEY.ACCOUNT,
		label: COLUMN_USER.LABEL.ACCOUNT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_USER.KEY.EMAIL,
		label: COLUMN_USER.LABEL.EMAIL,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_USER.KEY.PHONE,
		label: COLUMN_USER.LABEL.PHONE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		filters: filterStatus(),
		filterMethod: (value: boolean, row: T) => row.status === value,
	},
	{
		field: TABLE_COLUMN.KEY.CREATED_AT,
		label: TABLE_COLUMN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: TABLE_COLUMN.KEY.UPDATED_AT,
		label: TABLE_COLUMN.LABEL.UPDATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
]);

/**
 * 重置指定用户的密码并提示操作结果
 *
 * @param id 用户 ID
 *
 * @returns 无内容
 */
async function handleResetPassword(id: number): Promise<void> {
	const { code, message } = await resetPassword(id);
	if (code === HTTP_CODE.NO_CONTENT) {
		success(message);
	} else {
		error(message);
	}
}

/**
 * 删除指定用户：二次确认后调用删除接口
 *
 * @param id 用户 ID
 *
 * @returns 无内容
 */
async function handleDelete(id: number): Promise<void> {
	try {
		await useMessageBox().confirm("删除后不可恢复，确定删除该用户吗？");
	} catch {
		return;
	}

	const { code, message } = await deleteUser(id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.USER_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>
			<Input
				v-model="keyword"
				:delay="DEBOUNCE_TIME"
				:placeholder="`${COLUMN_USER.LABEL.ACCOUNT} / ${COLUMN_USER.LABEL.NAME} / ${COLUMN_USER.LABEL.PHONE}`"
				class="max-w-50"
			/>
		</div>

		<Table :schema="schema" :data="filteredData" :operation-width="340">
			<template #operation="{ row }">
				<template v-if="row.id === 1">
					<Tag type="warning" content="默认用户无需操作" />
				</template>
				<template v-else>
					<Button
						type="success"
						label="重置密码"
						icon="mdi:refresh"
						v-perm="[PERMISSION_CODE.USER_ADD, PERMISSION_CODE.USER_EDIT]"
						@click="handleResetPassword(row.id)"
					/>
					<Button
						type="primary"
						v-perm="PERMISSION_CODE.USER_EDIT"
						:label="BUTTON_ATTR.EDIT.TEXT"
						:icon="BUTTON_ATTR.EDIT.ICON"
						@click="writeRef?.open(row as T)"
					/>
					<Button
						type="danger"
						label="删除"
						icon="mdi:delete"
						v-perm="PERMISSION_CODE.USER_DELETE"
						@click="handleDelete(row.id)"
					/>
				</template>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :roles="roles" :departments="departments" />
</template>
