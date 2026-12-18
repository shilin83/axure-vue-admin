<script setup lang="tsx">
import type { CustomerProps } from "./types";

import Write from "./Write.vue";
import { COLUMN_CUSTOMER, updateCustomer } from "./helpers";

const { error, success } = useMessage();
const { data } = defineProps<CustomerProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<Customer>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 按编码、名称、联系人、电话过滤客户 */
const filtered = computed<Customer[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) =>
		[row.code, row.name, row.contact, row.phone].some((field) => field.toLowerCase().includes(text.value)),
	);
});

const columns: TableSchema[] = [
	{
		field: COLUMN_CUSTOMER.KEY.CODE,
		label: COLUMN_CUSTOMER.LABEL.CODE,
		minWidth: 140,
	},
	{
		field: COLUMN_CUSTOMER.KEY.NAME,
		label: COLUMN_CUSTOMER.LABEL.NAME,
		minWidth: 180,
	},
	{
		field: COLUMN_CUSTOMER.KEY.CONTACT,
		label: COLUMN_CUSTOMER.LABEL.CONTACT,
		minWidth: 100,
	},
	{
		field: COLUMN_CUSTOMER.KEY.PHONE,
		label: COLUMN_CUSTOMER.LABEL.PHONE,
		minWidth: 140,
	},
	{
		field: COLUMN_CUSTOMER.KEY.SETTLE_TYPE,
		label: COLUMN_CUSTOMER.LABEL.SETTLE_TYPE,
		minWidth: 100,
	},
	{
		field: COLUMN_CUSTOMER.KEY.STATUS,
		label: COLUMN_CUSTOMER.LABEL.STATUS,
		minWidth: 90,
		formatter: (row: Customer) => (
			<Switch modelValue={row.status} onUpdate:modelValue={(value?: boolean) => handleToggle(row, value)} />
		),
	},
	{
		field: COLUMN_CUSTOMER.KEY.CREATED_AT,
		label: COLUMN_CUSTOMER.LABEL.CREATED_AT,
		minWidth: 110,
		formatter: (_row: Customer, value: Date | undefined) => (value === undefined ? "-" : formatDate(value)),
	},
];

/**
 * 切换客户启用状态：先更新本地视图，接口失败则回滚
 *
 * @param row 当前客户行
 * @param value 切换后的状态
 *
 * @returns 无内容
 */
async function handleToggle(row: Customer, value?: boolean): Promise<void> {
	const next = value ?? false;

	row.status = next;

	const { code, message } = await updateCustomer({ ...row, status: next });

	if (code !== HTTP_CODE.NO_CONTENT) {
		row.status = !next;
		error(message);
	} else {
		success(next ? "已启用" : "已停用");
	}
}
/**
 * 导出当前筛选的客户主数据为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "客户管理",
			sheetName: "客户管理",
			columns: [
				{ header: "客户编码", key: "code", width: 20 },
				{ header: "客户名称", key: "name", width: 30 },
				{ header: "联系人", key: "contact", width: 16 },
				{ header: "联系电话", key: "phone", width: 18 },
				{ header: "地址", key: "address", width: 40 },
				{ header: "状态", key: "status", width: 12 },
			],
			rows: filtered.value.map((row) => ({
				code: row.code,
				name: row.name,
				contact: row.contact,
				phone: row.phone,
				address: row.address,
				status: row.status === false ? "停用" : "启用",
			})),
		});
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<div class="flex-center-x">
				<Button
					v-perm="PERMISSION_CODE.CUSTOMER_ADD"
					type="primary"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
			</div>
			<Input v-model="keyword" :delay="DELAY_TIME" placeholder="搜索编码 / 名称 / 联系人 / 电话" class="w-65" />
		</div>

		<Table :schema="columns" :data="filtered" :operation-width="200">
			<template #operation="{ row }">
				<Button
					v-perm="PERMISSION_CODE.CUSTOMER_EDIT"
					type="primary"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as Customer)"
				/>
			</template>
		</Table>
		<Write ref="writeRef" />
	</div>
</template>
