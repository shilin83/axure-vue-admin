<script setup lang="tsx" generic="T extends Role">
import type { RoleProps } from "./types";

import { COLUMN_ROLE } from "./helpers";

const props = defineProps<Omit<RoleProps, "data">>();
const showDetail = ref<boolean>(false);
const currentRole = ref<T>();

const schema: DescriptionSchema[] = [
	{
		field: COLUMN_ROLE.KEY.NAME,
		label: COLUMN_ROLE.LABEL.NAME,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		formatter: (_: T, value: boolean) => (
			<ElText type={value ? "success" : "danger"}>{value ? STATUS_TEXT[0] : STATUS_TEXT[1]}</ElText>
		),
	},
];

defineExpose<CommonExpose<T>>({
	/**
	 * 打开角色详情弹窗
	 */
	open: (row?: T) => {
		showDetail.value = true;
		currentRole.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDetail" :title="BUTTON_ATTR.DETAIL.TEXT">
		<div class="flex-y gap-5">
			<Description :schema="schema" :data="currentRole" />

			<div class="grid-(~ cols-2) gap-5">
				<div class="flex-y gap-2 rounded-lg bg-gray-50 p-5" v-for="(item, index) in props" :key="index">
					<div class="flex-center-x gap-2">
						<Icon :icon="index === COLUMN_ROLE.KEY.MENU ? 'mdi:menu' : 'mdi:shield-lock-outline'" />
						<span class="font-semibold">
							{{ index === COLUMN_ROLE.KEY.MENU ? COLUMN_ROLE.LABEL.MENU : COLUMN_ROLE.LABEL.PERMISSION }}
						</span>
						<Tag
							size="small"
							type="primary"
							:content="
								index === COLUMN_ROLE.KEY.MENU
									? (currentRole?.menus.length ?? 0)
									: (currentRole?.permissions.length ?? 0)
							"
						/>
					</div>
					<div class="max-h-100 overflow-y-auto">
						<Tree
							:data="item"
							:default-checked-keys="index === COLUMN_ROLE.KEY.MENU ? currentRole?.menus : currentRole?.permissions"
							readonly
						/>
					</div>
				</div>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDetail = false" />
		</template>
	</Dialog>
</template>
