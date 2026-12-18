<script setup lang="tsx" generic="T extends Inquiry">
import type { InquiryProps } from "./types";

import Compare from "./Compare.vue";
import Write from "./Write.vue";
import {
	AUTO_CLOSE_REASON,
	COLUMN_INQUIRY,
	INQUIRY_TAG,
	cancelInquiry,
	closeExpiredInquiries,
	generateRequisitionFromInquiry,
} from "./helpers";

const { error, info, success } = useMessage();
const { data, items, quotes, quoteItems, suppliers, goods, skus } = defineProps<InquiryProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<T>>();
const compareRef = ref<CommonExpose<T>>();

/** 供应商主键 → 名称，用于列表与比价展示 */
const supplierMap = computed(() => new Map(suppliers.map((supplier) => [supplier.id, supplier.name])));

const schema = computed<TableSchema[]>(() => [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_INQUIRY.KEY.CODE,
		label: COLUMN_INQUIRY.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INQUIRY.KEY.TITLE,
		label: COLUMN_INQUIRY.LABEL.TITLE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INQUIRY.KEY.SUPPLIERS,
		label: COLUMN_INQUIRY.LABEL.SUPPLIERS,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => row.supplierIds.map((id) => supplierMap.value.get(id) ?? "未知供应商").join("、"),
	},
	{
		field: COLUMN_INQUIRY.KEY.PROGRESS,
		label: COLUMN_INQUIRY.LABEL.PROGRESS,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => `已报 ${quoteCount(row.id)} / 邀约 ${row.supplierIds.length}`,
	},
	{
		field: COLUMN_INQUIRY.KEY.DEADLINE,
		label: COLUMN_INQUIRY.LABEL.DEADLINE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		sortable: true,
		formatter: (row: T) => formatDate(row.deadline),
	},
	{
		field: COLUMN_INQUIRY.KEY.STATE,
		label: COLUMN_INQUIRY.LABEL.STATE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => (
			<span class="flex-center-x gap-1">
				<Tag type={INQUIRY_TAG[row.state]} content={row.state} />
				{row.cancelReason === AUTO_CLOSE_REASON && <Tag type="danger" content="已过期" />}
			</span>
		),
		filterMethod: (value: InquiryState, row: T) => row.state === value,
		filters: Object.values(INQUIRY_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_INQUIRY.KEY.REMARK,
		label: COLUMN_INQUIRY.LABEL.REMARK,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
]);

/** 按询价编码或标题关键字过滤 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	if (text === "") return data;

	return data.filter((item) => [item.code, item.title].some((field) => field.toLowerCase().includes(text)));
});

/**
 * 进入列表时关闭已过报价截止时间的询价单
 *
 * 自动关单放在列表页兜底执行：历史数据或页面长时间未刷新时，
 * 过期询价不会一直停留在「待报价」被误定标。
 *
 * @returns 无内容
 */
onMounted(async () => {
	const count = await closeExpiredInquiries();

	if (count > 0) info(`已自动关闭 ${count} 条超过报价截止时间的询价单`);
});

/**
 * 统计某询价单已收到的报价数量
 *
 * @param inquiryId 询价单主键
 *
 * @returns 报价单数量
 */
function quoteCount(inquiryId: number): number {
	return quotes.filter((quote) => quote.inquiryId === inquiryId).length;
}

/**
 * 取消询价单：已有报价时提示供应商将无法继续报价
 *
 * @param row 询价单数据
 *
 * @returns 无内容
 */
async function handleCancel(row: T): Promise<void> {
	const count = quoteCount(row.id);
	const message =
		count > 0
			? `已收到 ${count} 家报价，取消后供应商将无法继续报价，确定取消吗？`
			: "取消后供应商将无法继续报价，确定取消吗？";

	try {
		await useMessageBox().confirm(message);
	} catch {
		return;
	}

	const { code, message: text } = await cancelInquiry(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(text);
	else error(text);
}

/**
 * 由已定标询价单生成采购申请：锁定中标供应商与中标单价，成功后跳转采购申请页
 *
 * @param row 询价单数据
 *
 * @returns 无内容
 */
async function handleGenerate(row: T): Promise<void> {
	const supplierName = supplierMap.value.get(row.awardSupplierId ?? 0) ?? "未知供应商";

	try {
		await useMessageBox().confirm(
			`将按中标供应商「${supplierName}」及其中标单价生成采购申请，生成后供应商、商品与单价不可修改。确定生成吗？`,
		);
	} catch {
		return;
	}

	const { code, message: text } = await generateRequisitionFromInquiry(row.id);

	if (code !== HTTP_CODE.CREATED) {
		error(text);
		return;
	}

	success(text);
	redirectPage(MENU_KEY.REQUISITION);
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				v-perm="PERMISSION_CODE.INQUIRY_ADD"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>

			<Input
				v-model="keyword"
				:delay="DEBOUNCE_TIME"
				:placeholder="`${COLUMN_INQUIRY.LABEL.CODE} / ${COLUMN_INQUIRY.LABEL.TITLE}`"
				class="max-w-50"
			/>
		</div>

		<Table :schema="schema" :data="filteredData" :operation-width="380">
			<template #operation="{ row }">
				<Button
					v-if="row.state === INQUIRY_INFO.STATE[0] && quoteCount(row.id) > 0"
					type="warning"
					v-perm="PERMISSION_CODE.INQUIRY_AWARD"
					icon="mdi:scale-balance"
					label="比价"
					@click="compareRef?.open(row as T)"
				/>
				<Button
					v-else
					type="success"
					:label="BUTTON_ATTR.DETAIL.TEXT"
					:icon="BUTTON_ATTR.DETAIL.ICON"
					@click="compareRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === INQUIRY_INFO.STATE[1]"
					type="primary"
					v-perm="PERMISSION_CODE.REQUISITION_ADD"
					icon="mdi:file-document-plus-outline"
					label="生成采购申请"
					@click="handleGenerate(row as T)"
				/>
				<Button
					v-if="row.state === INQUIRY_INFO.STATE[0]"
					type="primary"
					v-perm="PERMISSION_CODE.INQUIRY_ADD"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					:disabled="quoteCount(row.id) > 0"
					@click="quoteCount(row.id) === 0 && writeRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === INQUIRY_INFO.STATE[0]"
					type="danger"
					v-perm="PERMISSION_CODE.INQUIRY_AWARD"
					:label="BUTTON_ATTR.CANCEL.TEXT"
					@click="handleCancel(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :goods="goods" :skus="skus" :quotes="quotes" :suppliers="suppliers" />
	<Compare ref="compareRef" :items="items" :quotes="quotes" :quoteItems="quoteItems" :suppliers="suppliers" />
</template>
