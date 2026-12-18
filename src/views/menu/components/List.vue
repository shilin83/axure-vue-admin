<script setup lang="tsx" generic="T extends Menu">
import type { MenuProps } from "./types";

import Write from "./Write.vue";
import { COLUMN_MENU, deleteMenu } from "./helpers";

const { success, error } = useMessage();
const { data } = defineProps<MenuProps>();
const writeRef = ref<CommonExpose<T>>();

const schema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_MENU.KEY.CODE,
		label: COLUMN_MENU.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_MENU.KEY.NAME,
		label: COLUMN_MENU.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_MENU.KEY.ICON,
		label: COLUMN_MENU.LABEL.ICON,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => <Icon class="mx-auto" icon={row.icon} />,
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
 * 删除菜单：二次确认后调用删除接口，存在子菜单时由接口返回拒绝原因
 *
 * @param id 菜单 ID
 *
 * @returns 无内容
 */
async function handleDelete(id: number): Promise<void> {
	try {
		await useMessageBox().confirm("删除后不可恢复，确定删除该菜单吗？");
	} catch {
		return;
	}

	const { code, message } = await deleteMenu(id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.MENU_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>
		</div>

		<Table :schema="schema" :data="data" :pagination="false">
			<template #operation="{ row }">
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.MENU_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
				<Button
					type="danger"
					label="删除"
					icon="mdi:delete"
					v-perm="PERMISSION_CODE.MENU_DELETE"
					@click="handleDelete(row.id)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :data="data" />
</template>
