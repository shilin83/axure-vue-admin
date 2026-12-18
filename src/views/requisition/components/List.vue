<script setup lang="tsx" generic="T extends Requisition">
import type { RequisitionProps } from "./types";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import {
	COLUMN_REQUISITION,
	REQUISITION_TAG,
	cancelRequisition,
	generatePurchaseOrders,
} from "./helpers";

const { error, success } = useMessage();
const { data, items, suppliers, goods, skus } = defineProps<RequisitionProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<T>>();
const detailRef = ref<CommonExpose<T>>();

const schema = computed<TableSchema[]>(() => [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_REQUISITION.KEY.CODE,
		label: COLUMN_REQUISITION.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_REQUISITION.KEY.TITLE,
		label: COLUMN_REQUISITION.LABEL.TITLE,
		minWidth: 220,
	},
	{
		field: COLUMN_REQUISITION.KEY.APPLICANT,
		label: COLUMN_REQUISITION.LABEL.APPLICANT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_REQUISITION.KEY.EXPECT_DATE,
		label: COLUMN_REQUISITION.LABEL.EXPECT_DATE,
		minWidth: 140,
		sortable: true,
		formatter: (row: T) => formatDate(row.expectDate, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_REQUISITION.KEY.LINES,
		label: COLUMN_REQUISITION.LABEL.LINES,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_REQUISITION.KEY.AMOUNT,
		label: COLUMN_REQUISITION.LABEL.AMOUNT,
		minWidth: 150,
		formatter: (row: T) => `¥${row.estimatedAmount.toFixed(2)}`,
	},
	{
		field: COLUMN_REQUISITION.KEY.STATE,
		label: COLUMN_REQUISITION.LABEL.STATE,
		minWidth: 120,
		formatter: (row: T) => <Tag type={REQUISITION_TAG[row.state]} content={row.state} />,
		filterMethod: (value: RequisitionState, row: T) => row.state === value,
		filters: Object.values(REQUISITION_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_REQUISITION.KEY.REVIEWER,
		label: COLUMN_REQUISITION.LABEL.REVIEWER,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_REQUISITION.KEY.CREATED_AT,
		label: COLUMN_REQUISITION.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		sortable: true,
		formatter: (row: T) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
	{
		field: COLUMN_REQUISITION.KEY.REMARK,
		label: COLUMN_REQUISITION.LABEL.REMARK,
		minWidth: 200,
	},
]);

/** 按申请编码或标题关键字过滤 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	if (text === "") return data;

	return data.filter((item) => [item.code, item.title].some((field) => field.toLowerCase().includes(text)));
});

/**
 * 统计某申请的商品行数
 *
 * @param requisitionId 申请主键
 *
 * @returns 商品行数
 */
function lineCount(requisitionId: number): number {
	return items.filter((item) => item.requisitionId === requisitionId).length;
}

/**
 * 生成采购订单：按申请行的建议供应商拆单，成功后刷新列表
 *
 * @param row 采购申请
 *
 * @returns 无内容
 */
async function handleGenerateOrders(row: T): Promise<void> {
	try {
		await useMessageBox().confirm("将按申请行的建议供应商拆分为采购订单，确定生成吗？");
	} catch {
		return;
	}

	const { code, message } = await generatePurchaseOrders(row.id);

	if (code === HTTP_CODE.CREATED) success(message);
	else error(message);
}

/**
 * 取消采购申请：二次确认后调用取消，成功后列表随 liveQuery 自动刷新
 *
 * @param row 采购申请
 *
 * @returns 无内容
 */
async function handleCancel(row: T): Promise<void> {
	try {
		await useMessageBox().confirm(`确定取消采购申请「${row.code}」吗？取消后不可恢复。`);
	} catch {
		return;
	}

	const { code, message } = await cancelRequisition(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.REQUISITION_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>

			<Input
				v-model="keyword"
				:delay="DEBOUNCE_TIME"
				:placeholder="`${COLUMN_REQUISITION.LABEL.CODE} / ${COLUMN_REQUISITION.LABEL.TITLE}`"
				class="max-w-50"
			/>
		</div>

		<Table :schema="schema" :data="filteredData" :operation-width="340">
			<template #operation="{ row }">
				<Button
					v-perm="row.state === REQUISITION_INFO.STATE[0] ? PERMISSION_CODE.REQUISITION_REVIEW : null"
					:type="row.state === REQUISITION_INFO.STATE[0] ? 'warning' : 'success'"
					:label="row.state === REQUISITION_INFO.STATE[0] ? BUTTON_ATTR.REVIEW.TEXT : BUTTON_ATTR.DETAIL.TEXT"
					:icon="row.state === REQUISITION_INFO.STATE[0] ? BUTTON_ATTR.REVIEW.ICON : BUTTON_ATTR.DETAIL.ICON"
					@click="detailRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === REQUISITION_INFO.STATE[0] || row.state === REQUISITION_INFO.STATE[2]"
					type="primary"
					v-perm="PERMISSION_CODE.REQUISITION_EDIT"
					:label="row.state === REQUISITION_INFO.STATE[2] ? '修改重提' : BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === REQUISITION_INFO.STATE[1]"
					type="warning"
					v-perm="PERMISSION_CODE.REQUISITION_ORDER"
					:label="BUTTON_ATTR.ORDER.TEXT"
					:icon="BUTTON_ATTR.ORDER.ICON"
					@click="handleGenerateOrders(row as T)"
				/>
				<Button
					v-if="row.state === REQUISITION_INFO.STATE[0] || row.state === REQUISITION_INFO.STATE[1]"
					type="danger"
					v-perm="PERMISSION_CODE.REQUISITION_EDIT"
					label="取消"
					icon="mdi:cancel"
					@click="handleCancel(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :suppliers="suppliers" :goods="goods" :skus="skus" />
	<Detail ref="detailRef" :items="items" />
</template>
