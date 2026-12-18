<script setup lang="tsx" generic="T extends Log">
import Content from "./Content.vue";
import { COLUMN_LOG } from "./helpers";

const showDetail = ref<boolean>(false);
const currentLog = ref<T>();

const schema: DescriptionSchema[] = [
	{
		field: COLUMN_LOG.KEY.BIZ_ID,
		label: COLUMN_LOG.LABEL.BIZ_ID,
	},
	{
		field: COLUMN_LOG.KEY.BIZ_TYPE,
		label: COLUMN_LOG.LABEL.BIZ_TYPE,
	},
	{
		field: COLUMN_LOG.KEY.OPERATOR_ID,
		label: COLUMN_LOG.LABEL.OPERATOR_ID,
	},
	{
		field: COLUMN_LOG.KEY.OPERATOR_NAME,
		label: COLUMN_LOG.LABEL.OPERATOR_NAME,
	},
	{
		field: COLUMN_LOG.KEY.OPERATE_TYPE,
		label: COLUMN_LOG.LABEL.OPERATE_TYPE,
	},
	{
		field: COLUMN_LOG.KEY.OPERATE_TIME,
		label: COLUMN_LOG.LABEL.OPERATE_TIME,
		formatter: (_: T, value: Date) => formatDate(value),
	},
	{
		field: COLUMN_LOG.KEY.OPERATE_CONTENT,
		label: COLUMN_LOG.LABEL.OPERATE_CONTENT,
		span: 2,
		formatter: (data: T, value: T["operateContent"]) => <Content content={value} bizType={data.bizType} />,
	},
];

defineExpose<CommonExpose<T>>({
	/**
	 * 打开日志详情弹窗
	 */
	open: (row?: T) => {
		showDetail.value = true;
		currentLog.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDetail" :title="BUTTON_ATTR.DETAIL.TEXT" width="800px">
		<Description v-if="currentLog !== undefined" :schema="schema" :data="currentLog" label-width="100px" />

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDetail = false" />
		</template>
	</Dialog>
</template>
