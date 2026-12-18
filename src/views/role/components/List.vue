<script setup lang="tsx" generic="T extends Role">
import type { RoleProps } from "./types";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_ROLE, deleteRole } from "./helpers";

const { success, error } = useMessage();
const { data, menus, permissions } = defineProps<RoleProps>();
const writeRef = ref<CommonExpose<T>>();
const detailRef = ref<CommonExpose<T>>();

const schema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},

	{
		field: COLUMN_ROLE.KEY.NAME,
		label: COLUMN_ROLE.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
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
];

/**
 * 删除角色：二次确认后调用删除接口，角色已分配用户时由接口返回拒绝原因
 *
 * @param id 角色 ID
 *
 * @returns 无内容
 */
async function handleDelete(id: number): Promise<void> {
	try {
		await useMessageBox().confirm("删除后不可恢复，确定删除该角色吗？");
	} catch {
		return;
	}

	const { code, message } = await deleteRole(id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.ROLE_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>
		</div>

		<Table :schema="schema" :data="data" :pagination="false" :operation-width="320">
			<template #operation="{ row }">
				<Button
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as T)"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.ROLE_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
				<Button
					type="danger"
					label="删除"
					icon="mdi:delete"
					v-perm="PERMISSION_CODE.ROLE_DELETE"
					@click="handleDelete(row.id)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :menus="menus" :permissions="permissions" />
	<Detail :ref="COMPONENT_REF.DETAIL" :menus="menus" :permissions="permissions" />
</template>
