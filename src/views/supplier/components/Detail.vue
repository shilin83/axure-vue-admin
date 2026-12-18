<script setup lang="tsx" generic="T extends Supplier">
import type { SupplierProps } from "./types";
import type { SupplierStateTarget } from "./helpers";

import { COLUMN_SUPPLIER, STATE_TAG, requestSupplierStateChange, reviewSupplier } from "./helpers";

const { contacts, contracts } = defineProps<Omit<SupplierProps, "data" | "users">>();
const showDialog = ref<boolean>(false);
const currentSupplier = ref<T>();
const activeTab = ref<string>("contact");
const canReview = computed(
	() =>
		currentSupplier.value?.state === SUPPLIER_INFO.STATE[0] || currentSupplier.value?.state === SUPPLIER_INFO.STATE[2],
);
/** 仅合作中的供应商可停用 */
const canDisable = computed(() => currentSupplier.value?.state === SUPPLIER_INFO.STATE[1]);
/** 合作或已停用的供应商可终止，终止为终态 */
const canTerminate = computed(
	() =>
		currentSupplier.value?.state === SUPPLIER_INFO.STATE[1] || currentSupplier.value?.state === SUPPLIER_INFO.STATE[3],
);
/** 已停用的供应商可恢复合作 */
const canRestore = computed(() => currentSupplier.value?.state === SUPPLIER_INFO.STATE[3]);
const contactList = computed(() => contacts.filter((item) => item.supplierId === currentSupplier.value?.id));
const contractList = computed(() => contracts.filter((item) => item.supplierId === currentSupplier.value?.id));

const schema = computed<DescriptionSchema[]>(() => {
	const fields: DescriptionSchema[] = [
		{
			field: COLUMN_SUPPLIER.KEY.CATEGORY,
			label: COLUMN_SUPPLIER.LABEL.CATEGORY,
			formatter: (row: T) => <span>{row.categories.join("、")}</span>,
		},
		{ field: COLUMN_SUPPLIER.KEY.INVOICE_TYPE, label: COLUMN_SUPPLIER.LABEL.INVOICE_TYPE },
		{ field: COLUMN_SUPPLIER.KEY.TAX_NO, label: COLUMN_SUPPLIER.LABEL.TAX_NO },
		{
			field: COLUMN_SUPPLIER.KEY.TAX_RATE,
			label: COLUMN_SUPPLIER.LABEL.TAX_RATE,
			formatter: (_, value: number) => <span>{value}%</span>,
		},
		{ field: COLUMN_SUPPLIER.KEY.SETTLE_TYPE, label: COLUMN_SUPPLIER.LABEL.SETTLE_TYPE },
		{
			field: COLUMN_SUPPLIER.KEY.SETTLE_DAY,
			label: COLUMN_SUPPLIER.LABEL.SETTLE_DAY,
			formatter: (_, value: number) => <span>{value} 天</span>,
		},
		{ field: COLUMN_SUPPLIER.KEY.BANK_NAME, label: COLUMN_SUPPLIER.LABEL.BANK_NAME },
		{ field: COLUMN_SUPPLIER.KEY.BANK_BRANCH, label: COLUMN_SUPPLIER.LABEL.BANK_BRANCH },
		{ field: COLUMN_SUPPLIER.KEY.BANK_ACCOUNT, label: COLUMN_SUPPLIER.LABEL.BANK_ACCOUNT },
		{ field: COLUMN_SUPPLIER.KEY.ADDRESS, label: COLUMN_SUPPLIER.LABEL.ADDRESS, span: 2 },
		{ field: COLUMN_SUPPLIER.KEY.REMARK, label: COLUMN_SUPPLIER.LABEL.REMARK, span: 2 },
	];

	if (currentSupplier.value?.reason) {
		fields.push({
			field: COLUMN_SUPPLIER.KEY.REASON,
			// 该字段既承载驳回原因，也承载停用/终止原因，统一以「状态说明」呈现
			label: "状态说明",
			span: 2,
		});
	}

	if (currentSupplier.value?.reviewName) {
		fields.push({
			field: "reviewName",
			label: "审核人",
		});
	}

	return fields;
});

const contactSchema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		type: "index",
	},
	{
		field: "name",
		label: "姓名",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "phone",
		label: "手机号",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "remark",
		label: "备注",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "status",
		label: "状态",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];

/**
 * 格式化合同有效期，日期为空时展示占位符
 *
 * @param contract 合同数据
 *
 * @returns 有效期文本
 */
function formatValidity(contract: Contract): string {
	if (contract.startDate === null || contract.endDate === null) return "-";

	return `${formatDate(contract.startDate, "YYYY-MM-DD")} ~ ${formatDate(contract.endDate, "YYYY-MM-DD")}`;
}

const contractSchema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		type: "index",
	},
	{
		field: "code",
		label: "编码",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "validity",
		label: "有效期",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Contract) => formatValidity(row),
	},
	{
		field: "remark",
		label: "备注",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: "attachment",
		label: "附件",
		minWidth: TABLE_COLUMN.WIDTH.ID,
		formatter: (row: Contract) => (
			<ElLink type="primary" target="_blank" href={row.url}>
				查看
			</ElLink>
		),
	},
];

const { success, error } = useMessage();
const { confirm, prompt } = useMessageBox();

/**
 * 审核通过：更新供应商状态为「合作」，记录审核人并清除历史驳回原因
 *
 * @returns 无内容
 */
async function handleApprove(): Promise<void> {
	const supplier = currentSupplier.value;
	if (supplier === undefined) return;

	try {
		await confirm(
			`确认通过「${supplier.name}」的入驻审核吗？`,
			`${BUTTON_ATTR.REVIEW.TEXT}${BUTTON_ATTR.APPROVE.TEXT}`,
		);
	} catch {
		return;
	}

	const { code, message } = await reviewSupplier(supplier.id, "合作");

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * 驳回供应商：弹出原因输入框，原因必填
 *
 * @returns 无内容
 */
async function handleReject(): Promise<void> {
	const supplier = currentSupplier.value;
	if (supplier === undefined) return;

	let reason = "";

	try {
		const { value } = await prompt(
			`请输入驳回「${supplier.name}」的原因`,
			`${BUTTON_ATTR.REVIEW.TEXT}${BUTTON_ATTR.REJECT.TEXT}`,
			{
				inputType: "textarea",
				inputPlaceholder: "请填写驳回原因（必填）",
				inputValidator: (value: string) => value.trim() !== "" || "驳回原因不能为空",
			},
		);

		reason = value.trim();
	} catch {
		return;
	}

	const { code, message } = await reviewSupplier(supplier.id, SUPPLIER_INFO.STATE[2], reason);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * 变更供应商合作状态：停用 / 终止 / 恢复合作，成功后关闭弹窗
 *
 * @param target 目标状态
 *
 * @returns 无内容
 */
async function handleState(target: SupplierStateTarget): Promise<void> {
	const supplier = currentSupplier.value;
	if (supplier === undefined) return;

	if (await requestSupplierStateChange(supplier, target)) showDialog.value = false;
}

watch(
	() => showDialog.value,
	(newVal) => {
		if (!newVal) {
			currentSupplier.value = undefined;
			activeTab.value = "contact";
		}
	},
);

defineExpose<CommonExpose<T>>({
	/**
	 * 打开详情/审核弹窗
	 */
	open: (row?: T) => {
		showDialog.value = true;
		currentSupplier.value = row;
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="canReview ? BUTTON_ATTR.REVIEW.TEXT : BUTTON_ATTR.DETAIL.TEXT"
		width="900px"
		height="70vh"
	>
		<div class="flex-y gap-5">
			<div v-if="currentSupplier" class="flex gap-5">
				<ElImage
					fit="cover"
					class="h-30 w-40 shrink-0 rounded-lg"
					:src="currentSupplier.license"
					:preview-src-list="[currentSupplier.license]"
					preview-teleported
					hide-on-click-modal
				/>

				<div class="flex-(y 1) gap-2">
					<div class="flex-center-x gap-2">
						<h3 class="text-lg leading-tight font-semibold">{{ currentSupplier.name }}</h3>
						<ElTag :type="STATE_TAG[currentSupplier.state]">
							{{ currentSupplier.state }}
						</ElTag>
					</div>

					<div class="flex-y text-(sm gray-500) gap-2">
						<span>{{ COLUMN_SUPPLIER.LABEL.CODE }}：{{ currentSupplier.code }}</span>
						<span>{{ COLUMN_SUPPLIER.LABEL.TYPE }}：{{ currentSupplier.type }}</span>
						<span class="flex-center-x gap-1"> {{ COLUMN_SUPPLIER.LABEL.LEVEL }}：{{ currentSupplier.level }} </span>
					</div>
				</div>
			</div>

			<ElAlert
				v-if="canReview"
				type="warning"
				title="该供应商待审核，请核对基础信息、联系人与合同资料。"
				:closable="false"
				show-icon
			/>

			<Description v-if="currentSupplier" :schema="schema" :data="currentSupplier" />

			<ElTabs v-model="activeTab">
				<ElTabPane :label="`联系人 (${contactList.length})`" name="contact">
					<Table :schema="contactSchema" :data="contactList" :pagination="false" size="small" />
				</ElTabPane>

				<ElTabPane :label="`合同/协议 (${contractList.length})`" name="contract">
					<Table :schema="contractSchema" :data="contractList" :pagination="false" size="small">
						<ElTableColumn label="有效期" min-width="200" align="center">
							<template #default="{ row }">
								{{ formatValidity(row as Contract) }}
							</template>
						</ElTableColumn>
						<ElTableColumn label="附件" min-width="90" align="center">
							<template #default="{ row }">
								<a class="text-blue-500 hover:underline" :href="row.url" :download="row.code">下载</a>
							</template>
						</ElTableColumn>
					</Table>
				</ElTabPane>
			</ElTabs>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />

			<template v-if="canReview">
				<Button type="danger" :label="BUTTON_ATTR.REJECT.TEXT" @click="handleReject" />
				<Button type="success" :label="BUTTON_ATTR.APPROVE.TEXT" @click="handleApprove" />
			</template>

			<Button
				v-if="canRestore"
				v-perm="PERMISSION_CODE.SUPPLIER_DISABLE"
				type="success"
				icon="mdi:play-circle-outline"
				label="恢复合作"
				@click="handleState(SUPPLIER_INFO.STATE[1])"
			/>
			<Button
				v-if="canDisable"
				v-perm="PERMISSION_CODE.SUPPLIER_DISABLE"
				type="info"
				icon="mdi:pause-circle-outline"
				label="停用"
				@click="handleState(SUPPLIER_INFO.STATE[3])"
			/>
			<Button
				v-if="canTerminate"
				v-perm="PERMISSION_CODE.SUPPLIER_TERMINATE"
				type="danger"
				icon="mdi:cancel"
				label="终止"
				@click="handleState(SUPPLIER_INFO.STATE[4])"
			/>
		</template>
	</Dialog>
</template>
