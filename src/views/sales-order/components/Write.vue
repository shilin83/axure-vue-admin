<script setup lang="tsx">
import type { SalesOrderWriteProps } from "./types";

import {
	COLUMN_SALES_ORDER,
	COLUMN_SALES_ORDER_ITEM,
	INITIAL_SALES_ORDER,
	INITIAL_SALES_ORDER_ITEM,
	createSalesOrder,
	fetchSalesOrderItems,
	updateSalesOrder,
} from "./helpers";

const { error, success, warning } = useMessage();
const { customers, skuOptions } = defineProps<SalesOrderWriteProps>();
const showDialog = ref<boolean>(false);
const model = reactive<SalesOrder>({ ...INITIAL_SALES_ORDER });
const itemList = ref<SalesOrderItem[]>([]);
const isEdit = computed<boolean>(() => model.id !== 0);

/** 仅启用状态的客户可下单 */
const customerOptions = computed(() =>
	customers
		.filter((customer) => customer.status !== false)
		.map((customer) => ({ id: customer.id, label: customer.name, value: customer.id })),
);

/** 选品下拉：商品名 + 规格，按商品名排序 */
const skuSelectOptions = computed(() =>
	skuOptions.map((option) => ({
		id: option.skuId,
		label: `${option.name} ${option.spec}`,
		value: option.skuId,
	})),
);

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_SALES_ORDER.KEY.CUSTOMER,
		label: COLUMN_SALES_ORDER.LABEL.CUSTOMER,
		customRender: () => (
			<Select
				modelValue={model.customerId}
				options={customerOptions.value}
				placeholder="请选择客户"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleCustomerChange(Number(value ?? 0))}
			/>
		),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.ORDER_AT,
		label: COLUMN_SALES_ORDER.LABEL.ORDER_AT,
		customRender: () => (
			<ElDatePicker v-model={model.orderAt} type="date" placeholder="请选择下单日期" class="w-full" />
		),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.EXPECT_DATE,
		label: COLUMN_SALES_ORDER.LABEL.EXPECT_DATE,
		customRender: () => (
			<ElDatePicker
				v-model={model.expectDate}
				type="date"
				placeholder="请选择期望发货日"
				disabledDate={(date: Date) => dayjs(date).isBefore(dayjs(model.orderAt), "day")}
				class="w-full"
			/>
		),
	},
	{
		field: COLUMN_SALES_ORDER.KEY.REMARK,
		label: COLUMN_SALES_ORDER.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: { type: "textarea", rows: 2 },
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.NAME,
		label: "商品",
		minWidth: 260,
		formatter: (row: SalesOrderItem) => (
			<Select
				modelValue={row.skuId}
				size="small"
				options={skuSelectOptions.value}
				placeholder="选择商品"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSkuChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.SPEC,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.SPEC,
		minWidth: 140,
		formatter: (row: SalesOrderItem) => row.spec || "-",
	},
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.UNIT,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.UNIT,
		minWidth: 80,
		formatter: (row: SalesOrderItem) => row.unit || "-",
	},
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.QUANTITY,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.QUANTITY,
		minWidth: 140,
		formatter: (row: SalesOrderItem) => <ElInputNumber v-model={row.quantity} min={1} precision={0} size="small" />,
	},
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.PRICE,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.PRICE,
		minWidth: 140,
		formatter: (row: SalesOrderItem) => (
			<ElInputNumber v-model={row.price} min={0} precision={2} size="small" controls={false} />
		),
	},
	{
		field: COLUMN_SALES_ORDER_ITEM.KEY.AMOUNT,
		label: COLUMN_SALES_ORDER_ITEM.LABEL.AMOUNT,
		minWidth: 120,
		formatter: (row: SalesOrderItem) => `¥ ${roundAmount(row.quantity * row.price).toFixed(2)}`,
	},
];

/** 订单总额：明细行取整后累加再取整，与后端口径一致 */
const totalAmount = computed<number>(() =>
	roundAmount(itemList.value.reduce((sum, row) => sum + roundAmount(row.quantity * row.price), 0)),
);

/**
 * 切换客户：同步带出客户名称快照
 *
 * @param customerId 客户主键
 *
 * @returns 无内容
 */
function handleCustomerChange(customerId: number): void {
	const customer = customers.find((item) => item.id === customerId);

	model.customerId = customerId;
	model.customerName = customer?.name ?? "";
}

/**
 * 选择商品 SKU：带出商品快照与销售价（销售价允许改）
 *
 * @param row 明细行
 * @param skuId SKU 主键
 *
 * @returns 无内容
 */
function handleSkuChange(row: SalesOrderItem, skuId: number): void {
	const option = skuOptions.find((item) => item.skuId === skuId);

	if (option === undefined) return;

	row.goodsId = option.goodsId;
	row.skuId = option.skuId;
	row.name = option.name;
	row.spec = option.spec;
	row.unit = option.unit;
	row.price = option.salePrice;
}

/**
 * 前端校验：客户必选、明细至少一行且数量/单价合法；后端兜底强校验
 *
 * @returns 校验通过返回 true
 */
function validateForm(): boolean {
	if (model.customerId === 0) {
		warning("请选择客户！");
		return false;
	}

	if (itemList.value.length === 0) {
		warning("请至少添加一行商品明细！");
		return false;
	}

	const seen = new Set<number>();

	for (const [index, item] of itemList.value.entries()) {
		if (item.skuId === 0) {
			warning(`第 ${index + 1} 行：请选择商品！`);
			return false;
		}
		if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
			warning(`第 ${index + 1} 行：销售数量必须为正整数！`);
			return false;
		}
		if (!(item.price > 0)) {
			warning(`第 ${index + 1} 行：销售单价必须大于 0！`);
			return false;
		}
		if (seen.has(item.skuId)) {
			warning(`第 ${index + 1} 行：同一商品不能重复添加！`);
			return false;
		}

		seen.add(item.skuId);
	}

	return true;
}

/**
 * 提交销售订单（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (!validateForm()) return;

	const fn = isEdit.value ? updateSalesOrder : createSalesOrder;
	const { code, message } = await fn(toRaw(model), toRaw(itemList.value));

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
			Object.assign(model, INITIAL_SALES_ORDER);
			itemList.value = [];
		}
	},
);

defineExpose<CommonExpose<SalesOrder>>({
	/**
	 * 打开弹窗；传入行数据时为编辑并加载明细，否则重置为新增状态
	 */
	open: async (row?: SalesOrder) => {
		showDialog.value = true;
		Object.assign(model, INITIAL_SALES_ORDER);
		model.orderAt = new Date();
		model.expectDate = dayjs().add(3, "day").toDate();
		itemList.value = [];

		if (row === undefined) {
			// 新增时默认带一行空明细，必须用对象副本避免继承上次的值
			itemList.value = [{ ...INITIAL_SALES_ORDER_ITEM }];
			return;
		}

		Object.assign(model, row);
		itemList.value = await fetchSalesOrderItems(row.id);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? `编辑${MENU_PATH[MENU_KEY.SALES_ORDER]}` : `新增${MENU_PATH[MENU_KEY.SALES_ORDER]}`"
		width="1100px"
		height="600px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">订单信息</span>
				</div>
				<Form :model="model" :schema="schema" label-width="100px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex items-center justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">商品明细（{{ itemList.length }}）</span>
					</div>
					<Button text label="+ 添加商品" @click="itemList.push({ ...INITIAL_SALES_ORDER_ITEM })" />
				</div>
				<Table :schema="itemSchema" :data="itemList" :pagination="false" size="small" :operation-width="80">
					<template #operation="{ $index }">
						<Button text label="删除" @click="itemList.splice($index, 1)" />
					</template>
				</Table>
				<div class="flex justify-end text-16px font-semibold">
					订单总额：<span class="ml-1 text-danger">¥ {{ totalAmount.toFixed(2) }}</span>
				</div>
			</div>
		</div>
	</Dialog>
</template>
