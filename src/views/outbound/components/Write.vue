<script setup lang="tsx">
import type { OutboundWriteProps } from "./types";

import {
	COLUMN_OUTBOUND,
	COLUMN_OUTBOUND_ITEM,
	INITIAL_OUTBOUND,
	INITIAL_OUTBOUND_ITEM,
	TARGET_PLACEHOLDER,
	createOutbound,
	fetchOutboundItems,
	updateOutbound,
} from "./helpers";

const { error, success, warning } = useMessage();
const { slots, customers } = defineProps<OutboundWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<Outbound>({ ...INITIAL_OUTBOUND });
const itemList = ref<OutboundItem[]>([]);
const isEdit = computed<boolean>(() => model.id !== 0);

/** 可出库库位：仅已占用且数量大于 0 的启用库位 */
const slotOptions = computed(() =>
	slots
		.filter((slot) => slot.status !== false && slot.skuId !== undefined && slot.quantity > 0)
		.map((slot) => ({
			id: slot.id,
			value: slot.id,
			label: `${slot.code} · ${slot.name ?? ""} ${slot.spec ?? ""} · 可出 ${slot.quantity}${slot.unit ?? ""}`,
		})),
);

/** 客户下拉选项：仅启用状态的客户档案 */
const customerOptions = computed(() =>
	customers
		.filter((customer) => customer.status !== false)
		.map((customer) => ({
			id: customer.id,
			value: customer.id,
			label: customer.name,
		})),
);

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_OUTBOUND.KEY.TYPE,
		label: COLUMN_OUTBOUND.LABEL.TYPE,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(OUTBOUND_INFO.TYPE),
			clearable: false,
		},
	},
	{
		// 销售出库的出库对象即客户，必须从客户主档选择，出库单才能通过 customerId 关联客户与应收
		field: model.type === OUTBOUND_INFO.TYPE[0] ? COLUMN_OUTBOUND.KEY.CUSTOMER : COLUMN_OUTBOUND.KEY.TARGET,
		label: model.type === OUTBOUND_INFO.TYPE[0] ? COLUMN_OUTBOUND.LABEL.CUSTOMER : COLUMN_OUTBOUND.LABEL.TARGET,
		component: model.type === OUTBOUND_INFO.TYPE[0] ? COMPONENT_NAME.SELECT : COMPONENT_NAME.INPUT,
		componentProps:
			model.type === OUTBOUND_INFO.TYPE[0]
				? {
						options: customerOptions.value,
						filterable: true,
						clearable: false,
						placeholder: "请选择客户",
					}
				: {
						placeholder: TARGET_PLACEHOLDER[model.type] ?? "请输入出库对象",
					},
	},
	{
		field: COLUMN_OUTBOUND.KEY.REMARK,
		label: COLUMN_OUTBOUND.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如发货单号、领用事由",
		},
	},
]);

const rules = computed(() =>
	model.type === OUTBOUND_INFO.TYPE[0] ? { customerId: required("请选择客户") } : { target: required("请填写出库对象") },
);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.SLOT,
		label: COLUMN_OUTBOUND_ITEM.LABEL.SLOT,
		minWidth: 320,
		formatter: (row: OutboundItem) => (
			<Select
				modelValue={row.slotId}
				size="small"
				options={slotOptions.value}
				placeholder="请选择有库存的库位"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSlotChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.NAME,
		label: COLUMN_OUTBOUND_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: OutboundItem) => row.name || "-",
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.SPEC,
		label: COLUMN_OUTBOUND_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: OutboundItem) => row.spec || "-",
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.AVAILABLE,
		label: COLUMN_OUTBOUND_ITEM.LABEL.AVAILABLE,
		minWidth: 140,
		formatter: (row: OutboundItem) => `${availableOf(row)}`,
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.QUANTITY,
		label: COLUMN_OUTBOUND_ITEM.LABEL.QUANTITY,
		minWidth: 160,
		formatter: (row: OutboundItem) => (
			// 未选库位时上限收敛为 1，避免 ElInputNumber 出现 max < min 导致渲染中断
			<ElInputNumber v-model={row.quantity} min={1} max={Math.max(1, availableOf(row))} precision={0} size="small" />
		),
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.PRICE,
		label: COLUMN_OUTBOUND_ITEM.LABEL.PRICE,
		minWidth: 160,
		formatter: (row: OutboundItem) =>
			// 仅销售出库需要录价，领用/报损不产生应收账款
			model.type === OUTBOUND_INFO.TYPE[0] ? (
				<ElInputNumber v-model={row.price} min={0} precision={2} size="small" />
			) : (
				<span class="text-gray-400">-</span>
			),
	},
	{
		field: COLUMN_OUTBOUND_ITEM.KEY.AMOUNT,
		label: COLUMN_OUTBOUND_ITEM.LABEL.AMOUNT,
		minWidth: 120,
		formatter: (row: OutboundItem) =>
			model.type === OUTBOUND_INFO.TYPE[0] ? `¥ ${roundAmount(row.quantity * row.price).toFixed(2)}` : "-",
	},
];

/** 出库金额合计：销售出库将作为应收金额来源 */
const totalAmount = computed<number>(() => {
	if (model.type !== OUTBOUND_INFO.TYPE[0]) return 0;

	return roundAmount(itemList.value.reduce((sum, row) => sum + roundAmount(row.quantity * row.price), 0));
});

/**
 * 计算某行库位的可出库数量
 *
 * @param row 出库明细行
 *
 * @returns 库位当前数量，未选库位时为 0
 */
function availableOf(row: OutboundItem): number {
	return slots.find((item) => item.id === row.slotId)?.quantity ?? 0;
}

/**
 * 切换库位：带出库位上的商品快照，并把出库数量收敛到可出范围
 *
 * @param row 出库明细行
 * @param slotId 库位主键
 *
 * @returns 无内容
 */
function handleSlotChange(row: OutboundItem, slotId: number): void {
	const slot = slots.find((item) => item.id === slotId);

	if (slot === undefined || slot.skuId === undefined) {
		Object.assign(row, { ...INITIAL_OUTBOUND_ITEM, id: row.id });

		return;
	}

	row.goodsId = slot.goodsId ?? 0;
	row.skuId = slot.skuId;
	row.name = slot.name ?? "";
	row.spec = slot.spec ?? "";
	row.unit = slot.unit ?? "";
	row.slotId = slot.id;
	row.slotCode = slot.code;
	row.quantity = Math.min(Math.max(1, row.quantity), slot.quantity);
}

/**
 * 提交出库单（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	if (itemList.value.length === 0) {
		warning("请至少添加一行出库明细！");

		return;
	}

	const data = toRaw(model) as Outbound;

	// 销售出库以客户主档为准：出库对象快照取客户名称，同时保留 customerId 主键关联；
	// 非销售出库不涉及客户，清掉可能残留的客户主键
	if (data.type === OUTBOUND_INFO.TYPE[0]) {
		const customer = customers.find((row) => row.id === data.customerId);

		if (customer === undefined) {
			warning("请选择客户！");

			return;
		}

		data.target = customer.name;
		data.customerId = customer.id;
		model.target = customer.name;
	} else {
		data.customerId = undefined;
	}

	const { code, message } = isEdit.value
		? await updateOutbound(data, toRaw(itemList.value))
		: await createOutbound(data, toRaw(itemList.value));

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
			Object.assign(model, INITIAL_OUTBOUND);
			itemList.value = [];
		}
	},
);

defineExpose<CommonExpose<Outbound>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: async (row?: Outbound) => {
		showDialog.value = true;
		Object.assign(model, INITIAL_OUTBOUND);

		if (row === undefined) {
			itemList.value = [{ ...INITIAL_OUTBOUND_ITEM }];

			return;
		}

		Object.assign(model, row);
		itemList.value = await fetchOutboundItems(row.id);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? `编辑${MENU_PATH[MENU_KEY.OUTBOUND]}` : `新增${MENU_PATH[MENU_KEY.OUTBOUND]}`"
		width="1100px"
		height="560px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">出库信息</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">出库明细（{{ itemList.length }}）</span>
						<span v-if="model.type === OUTBOUND_INFO.TYPE[0]" class="text-sm text-primary">
							金额合计 ¥ {{ totalAmount.toFixed(2) }}
						</span>
					</div>
					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						@click="itemList.push({ ...INITIAL_OUTBOUND_ITEM })"
					/>
				</div>

				<ElAlert
					type="info"
					:closable="false"
					show-icon
					title="仅可出库有库存的库位，出库数量不得超过该库位当前数量；同一库位不可重复出库；销售出库必须填写大于 0 的销售单价，确认出库后自动生成应收账款"
				/>

				<Table :schema="itemSchema" :data="itemList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							:disabled="itemList.length <= 1"
							text
							@click="itemList.splice(Number($index), 1)"
						/>
					</template>
				</Table>
			</div>
		</div>
	</Dialog>
</template>
