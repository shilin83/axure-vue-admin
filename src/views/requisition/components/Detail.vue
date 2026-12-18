<script setup lang="ts">
import type { RequisitionDetailProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { COLUMN_REQUISITION, COLUMN_REQUISITION_ITEM, REQUISITION_TAG, reviewRequisition } from "./helpers";

const { error, success } = useMessage();
const { items } = defineProps<RequisitionDetailProps>();
const showDialog = ref<boolean>(false);
const requisition = ref<Requisition>();

/** 当前申请的明细行 */
const currentItems = computed<RequisitionItem[]>(() => {
	if (requisition.value === undefined) return [];

	return items.filter((item) => item.requisitionId === requisition.value?.id);
});

/** 仅「待审核」申请可审核 */
const canReview = computed<boolean>(
	() => requisition.value !== undefined && requisition.value.state === REQUISITION_INFO.STATE[0],
);

/** 申请基础信息展示配置 */
const baseSchema = computed<DescriptionSchema[]>(() => [
	{
		field: COLUMN_REQUISITION.KEY.CODE,
		label: COLUMN_REQUISITION.LABEL.CODE,
	},
	{
		field: COLUMN_REQUISITION.KEY.TITLE,
		label: COLUMN_REQUISITION.LABEL.TITLE,
	},
	{
		field: COLUMN_REQUISITION.KEY.APPLICANT,
		label: COLUMN_REQUISITION.LABEL.APPLICANT,
	},
	{
		field: COLUMN_REQUISITION.KEY.EXPECT_DATE,
		label: COLUMN_REQUISITION.LABEL.EXPECT_DATE,
		formatter: (_data: Requisition, value: Date) => formatDate(value, "YYYY-MM-DD"),
	},
	{
		field: COLUMN_REQUISITION.KEY.AMOUNT,
		label: COLUMN_REQUISITION.LABEL.AMOUNT,
		formatter: (_data: Requisition, value: number) => `¥${value.toFixed(2)}`,
	},
	{
		field: COLUMN_REQUISITION.KEY.STATE,
		label: COLUMN_REQUISITION.LABEL.STATE,
		formatter: (data: Requisition) => h(Tag, { type: REQUISITION_TAG[data.state], content: data.state }),
	},
	{
		field: COLUMN_REQUISITION.KEY.REVIEWER,
		label: COLUMN_REQUISITION.LABEL.REVIEWER,
	},
	{
		field: "reviewedAt",
		label: "审核时间",
		formatter: (_data: Requisition, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
	{
		field: COLUMN_REQUISITION.KEY.REMARK,
		label: COLUMN_REQUISITION.LABEL.REMARK,
		span: 2,
	},
	{
		field: "rejectReason",
		label: "驳回原因",
		span: 2,
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_REQUISITION_ITEM.KEY.SUPPLIER,
		label: COLUMN_REQUISITION_ITEM.LABEL.SUPPLIER,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "inquiryCode",
		label: "来源询价",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: RequisitionItem) => row.inquiryCode || "手工采购",
	},
	{
		field: COLUMN_REQUISITION_ITEM.KEY.NAME,
		label: COLUMN_REQUISITION_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_REQUISITION_ITEM.KEY.SPEC,
		label: COLUMN_REQUISITION_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_REQUISITION_ITEM.KEY.UNIT,
		label: COLUMN_REQUISITION_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_REQUISITION_ITEM.KEY.QUANTITY,
		label: COLUMN_REQUISITION_ITEM.LABEL.QUANTITY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_REQUISITION_ITEM.KEY.PRICE,
		label: COLUMN_REQUISITION_ITEM.LABEL.PRICE,
		minWidth: 150,
		formatter: (row: RequisitionItem) => `¥${row.price.toFixed(2)}`,
	},
	{
		field: COLUMN_REQUISITION_ITEM.KEY.AMOUNT,
		label: COLUMN_REQUISITION_ITEM.LABEL.AMOUNT,
		minWidth: 150,
		formatter: (row: RequisitionItem) => `¥${row.amount.toFixed(2)}`,
	},
];

/**
 * 审核通过：提交后关闭弹窗
 *
 * @returns 无内容
 */
async function handleApprove(): Promise<void> {
	if (requisition.value === undefined) return;

	try {
		await useMessageBox().confirm("审核通过后即可生成采购订单，确定通过吗？");
	} catch {
		return;
	}

	const { code, message } = await reviewRequisition(requisition.value.id, true);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * 审核驳回：必须填写驳回原因
 *
 * @returns 无内容
 */
async function handleReject(): Promise<void> {
	if (requisition.value === undefined) return;

	const input = (await useMessageBox()
		.prompt("请输入驳回原因", "驳回申请", {
			inputPlaceholder: "请填写驳回原因",
			inputValidator: (value: string) => (value !== null && value.trim() !== "" ? true : "请填写驳回原因"),
		})
		.catch(() => undefined)) as Optional<{ value?: string }>;

	if (input === undefined) return;

	const { code, message } = await reviewRequisition(requisition.value.id, false, input.value ?? "");

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<Requisition>>({
	/**
	 * 打开申请详情弹窗
	 */
	open: (row?: Requisition) => {
		showDialog.value = true;
		if (row !== undefined) requisition.value = row;
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="canReview ? `审核${MENU_PATH[MENU_KEY.REQUISITION]}` : `${MENU_PATH[MENU_KEY.REQUISITION]}详情`"
		width="1000px"
		height="620px"
	>
		<div v-if="requisition !== undefined" class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">申请信息</span>
				</div>
				<Description :schema="baseSchema" :data="requisition" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">申请商品（{{ currentItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="currentItems" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
			<template v-if="canReview">
				<Button
					type="danger"
					v-perm="PERMISSION_CODE.REQUISITION_REVIEW"
					:label="BUTTON_ATTR.REJECT.TEXT"
					@click="handleReject"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.REQUISITION_REVIEW"
					:label="BUTTON_ATTR.APPROVE.TEXT"
					@click="handleApprove"
				/>
			</template>
		</template>
	</Dialog>
</template>
