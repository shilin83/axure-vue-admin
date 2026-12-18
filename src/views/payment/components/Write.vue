<script setup lang="tsx">
import type { PaymentWriteProps } from "./types";

import type { PaymentHeader } from "./helpers";

import { uniqBy } from "es-toolkit/array";

import { COLUMN_PAYMENT, initialPayment } from "./helpers";

const { error, success, warning } = useMessage();
const { payables } = defineProps<PaymentWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<PaymentHeader>(initialPayment());
const rows = ref<{ payableId: number; amount: number }[]>([]);

/**
 * 计算应付未付余额
 *
 * @param row 应付单
 *
 * @returns 未付金额（元）
 */
function balanceOf(row: Payable): number {
	return roundAmount(row.amount - row.paidAmount);
}

/** 可核销应付：未付余额大于 0 且未结清 */
const openPayables = computed<Payable[]>(() =>
	payables.filter((row) => row.state !== FINANCE_INFO.PAYABLE.STATE[2] && balanceOf(row) > 0),
);

/** 供应商下拉：只列仍有未付余额的供应商，去重避免重复项 */
const supplierOptions = computed(() =>
	uniqBy(openPayables.value, (row) => row.supplierId).map((row) => ({ value: row.supplierId, label: row.supplierName })),
);

/** 当前供应商下可核销的应付单 */
const supplierPayables = computed<Payable[]>(() =>
	openPayables.value.filter((row) => row.supplierId === model.supplierId),
);

/** 已分配金额：各行核销金额之和 */
const allocated = computed<number>(() =>
	roundAmount(rows.value.reduce((sum, row) => sum + (row.payableId === 0 ? 0 : roundAmount(row.amount)), 0)),
);

/** 待分配金额：付款金额与已分配金额的差额，必须为 0 才能提交 */
const difference = computed<number>(() => roundAmount(model.amount - allocated.value));

const schema = computed<FormSchema[]>(() => [
	{
		field: "supplierId",
		label: COLUMN_PAYMENT.LABEL.SUPPLIER,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: supplierOptions.value,
			placeholder: "请选择有未付余额的供应商",
			clearable: false,
			filterable: true,
		},
	},
	{
		field: "amount",
		label: COLUMN_PAYMENT.LABEL.AMOUNT,
		customRender: () => <ElInputNumber v-model={model.amount} min={0} precision={2} class="w-full" />,
	},
	{
		field: "method",
		label: COLUMN_PAYMENT.LABEL.METHOD,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(FINANCE_INFO.METHOD),
			clearable: false,
		},
	},
	{
		field: "account",
		label: COLUMN_PAYMENT.LABEL.ACCOUNT,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: "选填，如 中国建设银行 · 6217…",
		},
	},
	{
		field: "paidAt",
		label: COLUMN_PAYMENT.LABEL.PAID_AT,
		customRender: () => <ElDatePicker v-model={model.paidAt} type="datetime" placeholder="请选择付款时间" class="w-full" />,
	},
	{
		field: "remark",
		label: COLUMN_PAYMENT.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如付款事由",
		},
	},
]);

const rules = {
	supplierId: selected("请选择供应商"),
	amount: required("请填写付款金额"),
	method: required("请选择付款方式"),
	paidAt: required("请选择付款时间"),
};

const rowSchema = computed<TableSchema[]>(() => [
	{
		field: "payableId",
		label: "应付单",
		minWidth: 360,
		formatter: (row: { payableId: number; amount: number }, _column: unknown, _value: unknown, index: number) => (
			<Select
				modelValue={row.payableId}
				size="small"
				options={payableOptions(index)}
				placeholder="请选择该供应商未结清的应付单"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSelect(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "invoiceType",
		label: "发票类型",
		minWidth: 110,
		formatter: (row: { payableId: number }) => payableOf(row.payableId)?.invoiceType ?? "-",
	},
	{
		field: "bankAccount",
		label: "收款账户",
		minWidth: 240,
		formatter: (row: { payableId: number }) => {
			const target = payableOf(row.payableId);

			if (target === undefined) return "-";

			return [target.bankName, target.bankAccount].filter((value) => value !== "").join(" · ") || "-";
		},
	},
	{
		field: "balance",
		label: "未付余额",
		minWidth: 130,
		formatter: (row: { payableId: number }) => {
			const target = payableOf(row.payableId);

			return target === undefined ? "-" : formatMoney(balanceOf(target));
		},
	},
	{
		field: "amount",
		label: "本次核销金额",
		minWidth: 180,
		formatter: (row: { payableId: number; amount: number }) => (
			<ElInputNumber
				v-model={row.amount}
				min={0}
				max={maxOf(row.payableId)}
				precision={2}
				size="small"
				disabled={row.payableId === 0}
			/>
		),
	},
]);

/**
 * 查询应付单
 *
 * @param payableId 应付单主键
 *
 * @returns 应付单，未选择时返回 undefined
 */
function payableOf(payableId: number): Payable | undefined {
	return payables.find((item) => item.id === payableId);
}

/**
 * 计算某行可核销上限
 *
 * @param payableId 应付单主键
 *
 * @returns 未付余额，未选择时为 0
 */
function maxOf(payableId: number): number {
	const target = payableOf(payableId);

	return target === undefined ? 0 : balanceOf(target);
}

/**
 * 生成某行可选的应付单：排除其他行已选中的单据，避免重复核销
 *
 * @param rowIndex 当前行下标
 *
 * @returns 下拉选项
 */
function payableOptions(rowIndex: number): { value: number; label: string }[] {
	const used = new Set(rows.value.filter((_, index) => index !== rowIndex).map((row) => row.payableId));

	return supplierPayables.value
		.filter((row) => !used.has(row.id))
		.map((row) => ({
			value: row.id,
			label: `${row.code} · 到期 ${formatDate(row.dueDate, "YYYY-MM-DD")} · 未付 ${formatMoney(balanceOf(row))}`,
		}));
}

/**
 * 选择应付单：默认按未付余额全额核销，减少手工输入
 *
 * @param row 核销行
 * @param payableId 应付单主键
 *
 * @returns 无内容
 */
function handleSelect(row: { payableId: number; amount: number }, payableId: number): void {
	row.payableId = payableId;
	row.amount = maxOf(payableId);
}

/**
 * 提交登记付款
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const items = rows.value.filter((row) => row.payableId !== 0);

	if (items.length === 0) {
		warning("请至少添加一行核销明细！");

		return;
	}

	if (items.some((row) => !(row.amount > 0))) {
		warning("每行核销金额必须大于 0！");

		return;
	}

	if (difference.value !== 0) {
		warning("已分配金额与付款金额不一致，请先调整核销明细！");

		return;
	}

	const supplier = payables.find((row) => row.supplierId === model.supplierId);
	const { code, message } = await createPayment(
		{
			supplierId: model.supplierId,
			supplierName: supplier?.supplierName ?? "",
			method: model.method,
			account: model.account,
			paidAt: model.paidAt,
			remark: model.remark,
		},
		items.map((row) => ({ id: row.payableId, amount: toRaw(row.amount) })),
	);

	if (code === HTTP_CODE.CREATED) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

// 切换供应商后原有核销行不再适用，需清空避免跨供应商串付
watch(
	() => model.supplierId,
	() => {
		rows.value = [{ payableId: 0, amount: 0 }];
	},
);

watch(
	() => showDialog.value,
	(open) => {
		if (!open) {
			Object.assign(model, initialPayment());
			rows.value = [];
		}
	},
);

defineExpose<CommonExpose<Payment>>({
	/**
	 * 打开登记付款弹窗并重置表单
	 */
	open: () => {
		Object.assign(model, initialPayment());
		rows.value = [{ payableId: 0, amount: 0 }];
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`登记${MENU_PATH[MENU_KEY.PAYMENT]}`" width="1100px" height="640px" @submit="handleSubmit">
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:cash-minus" />
					<span class="font-semibold">付款信息</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">核销明细（{{ rows.length }}）</span>
						<span class="text-sm" :class="difference === 0 ? 'text-success' : 'text-danger'">
							已分配 {{ formatMoney(allocated) }} / 待分配 {{ formatMoney(difference) }}
						</span>
					</div>
					<div class="flex-center-x gap-2">
						<Button size="small" label="按已分配填入" @click="model.amount = allocated" />
						<Button
							type="primary"
							size="small"
							:label="BUTTON_ATTR.ADD.TEXT"
							:icon="BUTTON_ATTR.ADD.ICON"
							@click="rows.push({ payableId: 0, amount: 0 })"
						/>
					</div>
				</div>

				<ElAlert
					type="info"
					:closable="false"
					show-icon
					title="一张付款单可核销同一供应商的多张应付；每行核销金额不得超过该应付未付余额，且核销合计必须等于付款金额"
				/>

				<Table :schema="rowSchema" :data="rows" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							:disabled="rows.length <= 1"
							text
							@click="rows.splice(Number($index), 1)"
						/>
					</template>
				</Table>
			</div>
		</div>
	</Dialog>
</template>
