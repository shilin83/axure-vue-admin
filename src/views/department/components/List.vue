<script setup lang="tsx" generic="T extends Department">
import type { DepartmentProps } from "./types";

import Write from "./Write.vue";
import { COLUMN_DEPARTMENT, deleteDepartment } from "./helpers";

const { success, error } = useMessage();
const { data } = defineProps<DepartmentProps>();
const writeRef = ref<CommonExpose<T>>();

const schema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},
	{
		field: COLUMN_DEPARTMENT.KEY.NAME,
		label: COLUMN_DEPARTMENT.LABEL.NAME,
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
 * 删除部门：二次确认后调用删除接口，部门下存在用户时由接口返回拒绝原因
 *
 * @param id 部门 ID
 *
 * @returns 无内容
 */
async function handleDelete(id: number): Promise<void> {
	try {
		await useMessageBox().confirm("删除后不可恢复，确定删除该部门吗？");
	} catch {
		return;
	}

	const { code, message } = await deleteDepartment(id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.DEPARTMENT_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>
		</div>

		<Table :schema="schema" :data="data">
			<template #operation="{ row }">
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.DEPARTMENT_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
				<Button
					type="danger"
					label="删除"
					icon="mdi:delete"
					v-perm="PERMISSION_CODE.DEPARTMENT_DELETE"
					@click="handleDelete(row.id)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" />
</template>
