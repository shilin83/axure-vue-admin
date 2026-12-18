<script setup lang="tsx" generic="T extends Supplier">
import type { SettleDay, SupplierProps } from "./types";

import { omit } from "es-toolkit/object";

import {
	COLUMN_CONTACT,
	COLUMN_CONTRACT,
	COLUMN_SUPPLIER,
	INITIAL_CONTACT,
	INITIAL_CONTRACT,
	INITIAL_SUPPLIER,
	createSupplier,
	updateSupplier,
} from "./helpers";

const { contacts, contracts } = defineProps<Omit<SupplierProps, "data" | "users">>();
const { error, success, warning } = useMessage();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const contactList = ref<Contact[]>([]);
const contractList = ref<Contract[]>([]);
const model = reactive<T>(Object.assign({}, INITIAL_SUPPLIER as T));
const isEdit = computed<boolean>(() => model.id !== 0);

const SETTLE_DAY_MAP: Record<SettleDay, number> = {
	现结: 0,
	日结: 1,
	周结: 7,
	月结: 30,
};

const rules = {
	name: required(),
	address: required(),
	type: required(),
	bankName: required(),
	bankAccount: required(),
	taxNo: required(),
	license: required(),
	categories: array(),
};

const schema: FormSchema[] = [
	{
		field: COLUMN_SUPPLIER.KEY.CODE,
		label: COLUMN_SUPPLIER.LABEL.CODE,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: "系统自动生成",
			disabled: true,
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.NAME,
		label: COLUMN_SUPPLIER.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.CATEGORY,
		label: COLUMN_SUPPLIER.LABEL.CATEGORY,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.CATEGORY),
			multiple: true,
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.TYPE,
		label: COLUMN_SUPPLIER.LABEL.TYPE,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(SUPPLIER_INFO.TYPE),
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.ADDRESS,
		label: COLUMN_SUPPLIER.LABEL.ADDRESS,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_SUPPLIER.KEY.INVOICE_TYPE,
		label: COLUMN_SUPPLIER.LABEL.INVOICE_TYPE,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.INVOICE),
			clearable: false,
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.TAX_NO,
		label: COLUMN_SUPPLIER.LABEL.TAX_NO,
		component: COMPONENT_NAME.INPUT,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.TAX_RATE,
		label: `${COLUMN_SUPPLIER.LABEL.TAX_RATE}（%）`,
		customRender: () => <ElInputNumber v-model={model.taxRate} min={0} max={100} />,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.SETTLE_TYPE,
		label: COLUMN_SUPPLIER.LABEL.SETTLE_TYPE,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.SETTLE),
			clearable: false,
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.SETTLE_DAY,
		label: COLUMN_SUPPLIER.LABEL.SETTLE_DAY,
		customRender: () => <ElInputNumber v-model={model.settleDay} min={0} max={365} class="w-full" />,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.BANK_NAME,
		label: COLUMN_SUPPLIER.LABEL.BANK_NAME,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.BANK),
		},
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.BANK_BRANCH,
		label: COLUMN_SUPPLIER.LABEL.BANK_BRANCH,
		component: COMPONENT_NAME.INPUT,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.BANK_ACCOUNT,
		label: COLUMN_SUPPLIER.LABEL.BANK_ACCOUNT,
		component: COMPONENT_NAME.INPUT,
		colProps: {
			span: 12,
		},
	},
	{
		field: COLUMN_SUPPLIER.KEY.LICENSE,
		label: COLUMN_SUPPLIER.LABEL.LICENSE,
		component: COMPONENT_NAME.UPLOAD,
	},
	{
		field: COLUMN_SUPPLIER.KEY.REMARK,
		label: COLUMN_SUPPLIER.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
		},
	},
];

// 结算方式变化时自动同步默认结算天数，允许在此基础上手动调整
/**
 * 监听结算方式变化，自动回填默认结算天数（允许继续手动修改）
 */
watch(
	() => model.settleType,
	(type) => {
		model.settleDay = type === "" ? 0 : SETTLE_DAY_MAP[type];
	},
);

const contactSchema: TableSchema[] = [
	{
		field: COLUMN_CONTACT.KEY.NAME,
		label: COLUMN_CONTACT.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Contact) => <Input v-model={row.name} size="small" />,
	},
	{
		field: COLUMN_CONTACT.KEY.PHONE,
		label: COLUMN_CONTACT.LABEL.PHONE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Contact) => <Input v-model={row.phone} size="small" />,
	},
	{
		field: COLUMN_CONTACT.KEY.REMARK,
		label: COLUMN_CONTACT.LABEL.REMARK,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Contact) => <Input v-model={row.remark} size="small" />,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Contact) => <Switch v-model={row.status} size="small" />,
	},
];

const contractSchema: TableSchema[] = [
	{
		field: COLUMN_CONTRACT.KEY.CODE,
		label: COLUMN_CONTRACT.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Contract) => <Input v-model={row.code} size="small" disabled />,
	},
	{
		field: COLUMN_CONTRACT.KEY.VALIDITY,
		label: COLUMN_CONTRACT.LABEL.VALIDITY,
		minWidth: 280,
		formatter: (row: Contract) => (
			<div class="flex-center-x gap-1">
				<ElDatePicker v-model={row.startDate} type="date" size="small" class="w-32" />
				<span>~</span>
				<ElDatePicker v-model={row.endDate} type="date" size="small" class="w-32" />
			</div>
		),
	},
	{
		field: COLUMN_CONTRACT.KEY.URL,
		label: COLUMN_CONTRACT.LABEL.URL,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Contract) => (
			<div class="flex-center-x justify-center gap-2">
				<Upload
					v-model={row.url}
					accept=".pdf,.doc,.docx"
					mimeTypes={[
						"application/pdf",
						"application/msword",
						"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
					]}
					maxSize={5}
					compact
				/>

				{row.url !== "" && (
					<>
						<a class="text-blue-500 hover:underline" href={row.url} download={row.code}>
							下载
						</a>
						<ElLink type="danger" underline="never" onClick={() => (row.url = "")}>
							移除
						</ElLink>
					</>
				)}
			</div>
		),
	},
	{
		field: COLUMN_CONTRACT.KEY.REMARK,
		label: COLUMN_CONTRACT.LABEL.REMARK,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Contract) => <Input v-model={row.remark} size="small" />,
	},
];

/**
 * 校验联系人：姓名、手机号必填且手机号不重复
 *
 * @returns 校验通过返回 true
 */
function validateContacts(): boolean {
	const phones = new Set<string>();

	for (const [index, item] of contactList.value.entries()) {
		if (item.name.trim() === "") {
			warning(`第 ${index + 1} 位联系人：请填写姓名`);
			return false;
		}
		if (!/^1[3-9]\d{9}$/.test(item.phone)) {
			warning(`第 ${index + 1} 位联系人：请输入正确的手机号`);
			return false;
		}
		if (phones.has(item.phone)) {
			warning(`联系人手机号「${item.phone}」重复！`);
			return false;
		}

		phones.add(item.phone);
	}

	return true;
}

/**
 * 校验合同：编码、附件必填，日期均填写时结束日期不能早于开始日期
 *
 * @returns 校验通过返回 true
 */
function validateContracts(): boolean {
	for (const [index, item] of contractList.value.entries()) {
		if (item.code.trim() === "") {
			warning(`第 ${index + 1} 份合同：请填写合同编码`);
			return false;
		}
		if (item.url.trim() === "") {
			warning(`第 ${index + 1} 份合同：请填写合同附件地址`);
			return false;
		}
		if (
			item.startDate !== null &&
			item.endDate !== null &&
			dayjs(item.endDate).isBefore(dayjs(item.startDate))
		) {
			warning(`第 ${index + 1} 份合同：结束日期不能早于开始日期`);
			return false;
		}
	}

	return true;
}

/**
 * 提交供应商表单（新增或更新）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;
	if (!validateContacts()) return;
	if (!validateContracts()) return;

	const data = toRaw(model);
	const contactItems = contactList.value.map((item) => ({ ...item }));
	const contractItems = contractList.value.map((item) => ({ ...item }));
	const { code, message } = isEdit.value
		? await updateSupplier(data, contactItems, contractItems)
		: await createSupplier(omit(data, [TABLE_COLUMN.KEY.ID]), contactItems, contractItems);

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(
	() => showDialog.value,
	(open) => {
		if (!open) {
			Object.assign(model, INITIAL_SUPPLIER);
			contactList.value = [];
			contractList.value = [];
		}
	},
);

defineExpose<CommonExpose<T>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: (row?: T) => {
		showDialog.value = true;

		if (row === undefined) {
			Object.assign(model, INITIAL_SUPPLIER);
			contactList.value = [];
			contractList.value = [];
			return;
		}

		Object.assign(model, row);
		contactList.value = contacts.filter((item) => item.supplierId === row.id).map((item) => ({ ...item }));
		contractList.value = contracts.filter((item) => item.supplierId === row.id).map((item) => ({ ...item }));
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? BUTTON_ATTR.EDIT.TEXT : BUTTON_ATTR.ADD.TEXT"
		width="900px"
		height="72vh"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:office-building-outline" />
					<span class="font-semibold">基础信息</span>
				</div>

				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:account-multiple-outline" />
						<span class="font-semibold">联系人（{{ contactList.length }}）</span>
					</div>

					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						@click="contactList.push({ ...INITIAL_CONTACT })"
					/>
				</div>

				<Table :schema="contactSchema" :data="contactList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							@click="contactList.splice($index, 1)"
							text
						/>
					</template>
				</Table>
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:file-document-outline" />
						<span class="font-semibold">合同/协议（{{ contractList.length }}）</span>
					</div>

					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						@click="contractList.push({ ...INITIAL_CONTRACT, code: `HT${dayjs().unix()}` })"
					/>
				</div>

				<Table :schema="contractSchema" :data="contractList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							@click="contractList.splice($index, 1)"
							text
						/>
					</template>
				</Table>
			</div>
		</div>
	</Dialog>
</template>
