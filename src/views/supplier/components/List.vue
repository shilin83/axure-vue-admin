<script setup lang="tsx" generic="T extends Supplier">
import type { SupplierStateTarget } from "./helpers";
import type { SupplierProps } from "./types";
import type { UploadFile, UploadInstance } from "element-plus";

import Detail from "./Detail.vue";
import Level from "./Level.vue";
import Write from "./Write.vue";
import { COLUMN_SUPPLIER, STATE_TAG, createSupplierAccount, requestSupplierStateChange } from "./helpers";
import { downloadTemplate, exportSuppliers, importSuppliers } from "./helpers/excle";

const { error, success, warning } = useMessage();
const { data, contacts, contracts, users } = defineProps<SupplierProps>();
const selectedRows = ref<T[]>([]);
const keyword = ref<string>("");
const detailRef = ref<CommonExpose<T>>();
const writeRef = ref<CommonExpose<T>>();
const importing = ref<boolean>(false);
const exporting = ref<boolean>(false);
const downloading = ref<boolean>(false);
const uploadRef = useTemplateRef<UploadInstance>("uploadRef");
const categories = Object.values(DICT_DATA.CATEGORY).filter((value) => value !== "");

const schema = computed<TableSchema[]>(() => [
	{
		type: "selection",
		field: TABLE_COLUMN.KEY.SELECTION,
		label: TABLE_COLUMN.LABEL.SELECTION,
		minWidth: TABLE_COLUMN.WIDTH.SELECTION,
	},
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},
	{
		field: COLUMN_SUPPLIER.KEY.LICENSE,
		label: COLUMN_SUPPLIER.LABEL.LICENSE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => (
			<ElImage src={row.license} previewSrcList={[row.license]} previewTeleported hideOnClickModal />
		),
	},
	{
		field: COLUMN_SUPPLIER.KEY.NAME,
		label: COLUMN_SUPPLIER.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_SUPPLIER.KEY.ADDRESS,
		label: COLUMN_SUPPLIER.LABEL.ADDRESS,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_SUPPLIER.KEY.CATEGORY,
		label: COLUMN_SUPPLIER.LABEL.CATEGORY,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: T) => categories.filter((item) => row.categories.includes(item)).join("、"),
		filterMethod: (value: CategoryName, row: T) => row.categories.includes(value),
		filters: categories.map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_SUPPLIER.KEY.TYPE,
		label: COLUMN_SUPPLIER.LABEL.TYPE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		filterMethod: (value: SupplierType, row: T) => row.type === value,
		filters: Object.values(SUPPLIER_INFO.TYPE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_SUPPLIER.KEY.STATE,
		label: COLUMN_SUPPLIER.LABEL.STATE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => <Tag type={STATE_TAG[row.state]} content={row.state} />,
		filterMethod: (value: SupplierState, row: T) => row.state === value,
		filters: Object.values(SUPPLIER_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_SUPPLIER.KEY.LEVEL,
		label: COLUMN_SUPPLIER.LABEL.LEVEL,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		sortable: true,
		formatter: (row: T) => <Level level={row.level} />,
	},
]);

/** 按名称或地址关键字过滤供应商列表 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	if (text === "") return data;

	return data.filter((item) => [item.name, item.address].some((field) => field.toLowerCase().includes(text)));
});

/** 已生成账号的供应商 ID → 账号，用于控制生成按钮的显示 */
const accountMap = computed(() => new Map(users.map((item) => [item.supplierId, item.account])));

/**
 * 为合作供应商生成门户账号
 *
 * @param id 供应商 ID
 *
 * @returns 无内容
 */
async function handleAccount(id: number): Promise<void> {
	const { code, message } = await createSupplierAccount(id);

	if (code === HTTP_CODE.CREATED) success(message);
	else error(message);
}

/**
 * 变更供应商合作状态：停用 / 终止 / 恢复合作
 *
 * @param row 供应商数据
 * @param target 目标状态
 *
 * @returns 无内容
 */
async function handleState(row: T, target: SupplierStateTarget): Promise<void> {
	await requestSupplierStateChange(row, target);
}

/**
 * 导入供应商 Excel
 *
 * @param file 上传文件
 *
 * @returns 无内容
 */
async function handleImport(uploadFile: UploadFile): Promise<void> {
	if (uploadFile.raw === undefined || importing.value) return;

	importing.value = true;

	try {
		const { successCount, failures } = await importSuppliers(uploadFile.raw, categories);
		if (successCount === 0 && failures.length === 0) warning("未读取到可导入的数据");
		if (successCount > 0) success(`成功导入 ${successCount} 条供应商`);
		if (failures.length > 0) {
			const detail = failures.slice(0, 2).join("；");
			error(failures.length > 2 ? `${detail} 等 ${failures.length} 条失败` : detail);
		}
	} catch {
		error("导入失败，请检查 Excel 格式！");
	} finally {
		uploadRef.value?.clearFiles();
		importing.value = false;
	}
}

/**
 * 导出供应商 Excel：存在勾选时仅导出选中行，否则导出全部
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	if (exporting.value) return;

	exporting.value = true;

	try {
		const hasSelection = selectedRows.value.length > 0;
		const rows = hasSelection ? selectedRows.value : data;

		await exportSuppliers(rows);
		selectedRows.value = [];
		success(hasSelection ? `已导出选中的 ${rows.length} 条供应商！` : "导出成功！");
	} catch {
		error("导出失败，请重试！");
	} finally {
		exporting.value = false;
	}
}

/**
 * 下载供应商导入模板
 *
 * @returns 无内容
 */
async function handleDownload(): Promise<void> {
	if (downloading.value) return;

	downloading.value = true;

	try {
		await downloadTemplate(categories);
		success("模板下载成功！");
	} catch {
		error("模板下载失败，请重试！");
	} finally {
		downloading.value = false;
	}
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<div class="flex-center-x gap-2">
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.SUPPLIER_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>

				<ElUpload
					ref="uploadRef"
					accept=".xlsx"
					:auto-upload="false"
					:show-file-list="false"
					:disabled="importing"
					:on-change="handleImport"
				>
					<Button
						type="success"
						label="导入"
						icon="mdi:upload"
						v-perm="[PERMISSION_CODE.SUPPLIER_ADD, PERMISSION_CODE.SUPPLIER_EDIT]"
						:loading="importing"
					/>
				</ElUpload>

				<Button
					type="warning"
					icon="mdi:download"
					:label="selectedRows.length > 0 ? `导出选中 (${selectedRows.length})` : '导出'"
					:loading="exporting"
					@click="handleExport"
				/>

				<Button
					class="ml-0!"
					type="info"
					label="模板下载"
					icon="mdi:file-download-outline"
					:loading="downloading"
					@click="handleDownload"
				/>
			</div>

			<Input
				v-model="keyword"
				:delay="DEBOUNCE_TIME"
				:placeholder="`${COLUMN_SUPPLIER.LABEL.NAME} / ${COLUMN_SUPPLIER.LABEL.ADDRESS}`"
				class="max-w-50"
			/>
		</div>

		<Table v-model="selectedRows" :schema="schema" :data="filteredData" :operation-width="430">
			<template #operation="{ row }">
				<Button
					v-perm="
						row.state === SUPPLIER_INFO.STATE[0] || row.state === SUPPLIER_INFO.STATE[2]
							? PERMISSION_CODE.SUPPLIER_REVIEW
							: null
					"
					:type="row.state === SUPPLIER_INFO.STATE[0] || row.state === SUPPLIER_INFO.STATE[2] ? 'warning' : 'success'"
					:label="
						row.state === SUPPLIER_INFO.STATE[0] || row.state === SUPPLIER_INFO.STATE[2]
							? BUTTON_ATTR.REVIEW.TEXT
							: BUTTON_ATTR.DETAIL.TEXT
					"
					:icon="
						row.state === SUPPLIER_INFO.STATE[0] || row.state === SUPPLIER_INFO.STATE[2]
							? BUTTON_ATTR.REVIEW.ICON
							: BUTTON_ATTR.DETAIL.ICON
					"
					@click="detailRef?.open(row as T)"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.SUPPLIER_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
				<Button
					v-if="row.state === SUPPLIER_INFO.STATE[1] && !accountMap.has(row.id)"
					v-perm="PERMISSION_CODE.SUPPLIER_EDIT"
					type="warning"
					:icon="BUTTON_ATTR.ACCOUNT.ICON"
					:label="BUTTON_ATTR.ACCOUNT.TEXT"
					@click="handleAccount(row.id)"
				/>
				<Button
					v-if="row.state === SUPPLIER_INFO.STATE[1]"
					v-perm="PERMISSION_CODE.SUPPLIER_DISABLE"
					type="info"
					icon="mdi:pause-circle-outline"
					label="停用"
					@click="handleState(row as T, SUPPLIER_INFO.STATE[3])"
				/>
				<Button
					v-if="row.state === SUPPLIER_INFO.STATE[1] || row.state === SUPPLIER_INFO.STATE[3]"
					v-perm="PERMISSION_CODE.SUPPLIER_TERMINATE"
					type="danger"
					icon="mdi:cancel"
					label="终止"
					@click="handleState(row as T, SUPPLIER_INFO.STATE[4])"
				/>
				<Button
					v-if="row.state === SUPPLIER_INFO.STATE[3]"
					v-perm="PERMISSION_CODE.SUPPLIER_DISABLE"
					type="success"
					icon="mdi:play-circle-outline"
					label="恢复合作"
					@click="handleState(row as T, SUPPLIER_INFO.STATE[1])"
				/>
			</template>
		</Table>
	</div>

	<Detail :ref="COMPONENT_REF.DETAIL" :contacts="contacts" :contracts="contracts" />
	<Write :ref="COMPONENT_REF.WRITE" :contacts="contacts" :contracts="contracts" />
</template>
