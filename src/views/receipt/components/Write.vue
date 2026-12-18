<script setup lang="tsx">
import type { ReceiptWriteProps } from "./types";

import type { ReceiptHeader } from "./helpers";

import { uniq } from "es-toolkit/array";

import { COLUMN_RECEIPT, initialReceipt } from "./helpers";

const { error, success, warning } = useMessage();
const { receivables } = defineProps<ReceiptWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<ReceiptHeader>(initialReceipt());
const rows = ref<{ receivableId: number; amount: number }[]>([]);

/**
 * 计算应收未收余额
 *
 * @param row 应收单
 *
 * @returns 未收金额（元）
 */
function balanceOf(row: Receivable): number {
	return roundAmount(row.amount - row.receivedAmount);
}

/** 可核销应收：未收余额大于 0 且未结清 */
const openReceivables = computed<Receivable[]>(() =>
	receivables.filter((row) => row.state !== FINANCE_INFO.RECEIVABLE.STATE[2] && balanceOf(row) > 0),
);

/** 客户下拉：只列仍有未收余额的客户，去重避免重复项 */
const customerOptions = computed(() =>
	uniq(openReceivables.value.map((row) => row.customerName)).map((name) => ({ value: name, label: name })),
);

/** 当前客户下可核销的应收单 */
const customerReceivables = computed<Receivable[]>(() =>
	openReceivables.value.filter((row) => row.customerName === model.customerName),
);

/** 已分配金额：各行核销金额之和 */
const allocated = computed<number>(() =>
	roundAmount(rows.value.reduce((sum, row) => sum + (row.receivableId === 0 ? 0 : roundAmount(row.amount)), 0)),
);

/** 待分配金额：收款金额与已分配金额的差额，必须为 0 才能提交 */
const difference = computed<number>(() => roundAmount(model.amount - allocated.value));

const schema = computed<FormSchema[]>(() => [
	{
		field: "customerName",
		label: COLUMN_RECEIPT.LABEL.CUSTOMER,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: customerOptions.value,
			placeholder: "请选择有未收余额的客户",
			clearable: false,
			filterable: true,
		},
	},
	{
		field: "amount",
		label: COLUMN_RECEIPT.LABEL.AMOUNT,
		customRender: () => <ElInputNumber v-model={model.amount} min={0} precision={2} class="w-full" />,
	},
	{
		field: "method",
		label: COLUMN_RECEIPT.LABEL.METHOD,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(FINANCE_INFO.METHOD),
			clearable: false,
		},
	},
	{
		field: "account",
		label: COLUMN_RECEIPT.LABEL.ACCOUNT,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: "选填，如 中国建设银行 · 6217…",
		},
	},
	{
		field: "receivedAt",
		label: COLUMN_RECEIPT.LABEL.RECEIVED_AT,
		customRender: () => <ElDatePicker v-model={model.receivedAt} type="datetime" placeholder="请选择收款时间" class="w-full" />,
	},
	{
		field: "remark",
		label: COLUMN_RECEIPT.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如回款备注",
		},
	},
]);

const rules = {
	customerName: required("请选择客户"),
	amount: required("请填写收款金额"),
	method: required("请选择收款方式"),
	receivedAt: required("请选择收款时间"),
};

const rowSchema = computed<TableSchema[]>(() => [
	{
		field: "receivableId",
		label: "应收单",
		minWidth: 380,
		formatter: (row: { receivableId: number; amount: number }, _column: unknown, _value: unknown, index: number) => (
			<Select
				modelValue={row.receivableId}
				size="small"
				options={receivableOptions(index)}
				placeholder="请选择该客户未结清的应收单"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSelect(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "dueDate",
		label: "到期日",
		minWidth: 130,
		formatter: (row: { receivableId: number }) => {
			const target = receivables.find((item) => item.id === row.receivableId);

			return target === undefined ? "-" : formatDate(target.dueDate, "YYYY-MM-DD");
		},
	},
	{
		field: "balance",
		label: "未收余额",
		minWidth: 130,
		formatter: (row: { receivableId: number }) => {
			const target = receivables.find((item) => item.id === row.receivableId);

			return target === undefined ? "-" : formatMoney(balanceOf(target));
		},
	},
	{
		field: "amount",
		label: "本次核销金额",
		minWidth: 180,
		formatter: (row: { receivableId: number; amount: number }) => (
			<ElInputNumber
				v-model={row.amount}
				min={0}
				max={maxOf(row.receivableId)}
				precision={2}
				size="small"
				disabled={row.receivableId === 0}
			/>
		),
	},
]);

/**
 * 计算某行可核销上限
 *
 * @param receivableId 应收单主键
 *
 * @returns 未收余额，未选择时为 0
 */
function maxOf(receivableId: number): number {
	const target = receivables.find((item) => item.id === receivableId);

	return target === undefined ? 0 : balanceOf(target);
}

/**
 * 生成某行可选的应收单：排除其他行已选中的单据，避免重复核销
 *
 * @param rowIndex 当前行下标
 *
 * @returns 下拉选项
 */
function receivableOptions(rowIndex: number): { value: number; label: string }[] {
	const used = new Set(rows.value.filter((_, index) => index !== rowIndex).map((row) => row.receivableId));

	return customerReceivables.value
		.filter((row) => !used.has(row.id))
		.map((row) => ({
			value: row.id,
			label: `${row.code} · 到期 ${formatDate(row.dueDate, "YYYY-MM-DD")} · 未收 ${formatMoney(balanceOf(row))}`,
		}));
}

/**
 * 选择应收单：默认按未收余额全额核销，减少手工输入
 *
 * @param row 核销行
 * @param receivableId 应收单主键
 *
 * @returns 无内容
 */
function handleSelect(row: { receivableId: number; amount: number }, receivableId: number): void {
	row.receivableId = receivableId;
	row.amount = maxOf(receivableId);
}

/**
 * 提交登记收款
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const items = rows.value.filter((row) => row.receivableId !== 0);

	if (items.length === 0) {
		warning("请至少添加一行核销明细！");

		return;
	}

	if (items.some((row) => !(row.amount > 0))) {
		warning("每行核销金额必须大于 0！");

		return;
	}

	if (difference.value !== 0) {
		warning("已分配金额与收款金额不一致，请先调整核销明细！");

		return;
	}

	const { code, message } = await createReceipt(
		{
			customerName: model.customerName,
			method: model.method,
			account: model.account,
			receivedAt: model.receivedAt,
			remark: model.remark,
		},
		items.map((row) => ({ id: row.receivableId, amount: toRaw(row.amount) })),
	);

	if (code === HTTP_CODE.CREATED) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

// 切换客户后原有核销行不再适用，需清空避免跨客户串户
watch(
	() => model.customerName,
	() => {
		rows.value = [{ receivableId: 0, amount: 0 }];
	},
);

watch(
	() => showDialog.value,
	(open) => {
		if (!open) {
			Object.assign(model, initialReceipt());
			rows.value = [];
		}
	},
);

defineExpose<CommonExpose<Receipt>>({
	/**
	 * 打开登记收款弹窗并重置表单
	 */
	open: () => {
		Object.assign(model, initialReceipt());
		rows.value = [{ receivableId: 0, amount: 0 }];
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`登记${MENU_PATH[MENU_KEY.RECEIPT]}`" width="1100px" height="640px" @submit="handleSubmit">
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:cash-plus" />
					<span class="font-semibold">收款信息</span>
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
							@click="rows.push({ receivableId: 0, amount: 0 })"
						/>
					</div>
				</div>

				<ElAlert
					type="info"
					:closable="false"
					show-icon
					title="一张收款单可核销同一客户的多张应收；每行核销金额不得超过该应收未收余额，且核销合计必须等于收款金额"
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
