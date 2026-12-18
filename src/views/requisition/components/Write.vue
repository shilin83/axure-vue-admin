<script setup lang="tsx" generic="T extends Requisition">
import type { RequisitionWriteProps } from "./types";

import {
	COLUMN_REQUISITION,
	COLUMN_REQUISITION_ITEM,
	INITIAL_REQUISITION,
	INITIAL_REQUISITION_ITEM,
	calcItemAmount,
	createRequisition,
	fetchRequisitionItems,
	updateRequisition,
} from "./helpers";

const { error, success, warning } = useMessage();
const { suppliers, goods, skus } = defineProps<RequisitionWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_REQUISITION as T));
const itemList = ref<RequisitionItem[]>([]);
const isEdit = computed<boolean>(() => model.id !== 0);

/** 是否存在询价定标来源的商品行：存在时禁止再追加手工行，避免混入非中标供应商 */
const hasSourcedItem = computed<boolean>(() => itemList.value.some((item) => item.inquiryId !== undefined));

/** 仅「合作」状态供应商可作为建议供应商 */
const supplierOptions = computed(() =>
	suppliers
		.filter((supplier) => supplier.state === SUPPLIER_INFO.STATE[1])
		.map((supplier) => ({
			id: supplier.id,
			label: supplier.name,
			value: supplier.id,
		})),
);

/**
 * 按供应商经营品类筛选可选平台商品
 *
 * @param supplierId 供应商主键
 *
 * @returns 商品下拉选项，未选供应商时为空
 */
function goodsOptionsOf(supplierId: number): Array<{ id: number; label: string; value: number }> {
	const supplier = suppliers.find((item) => item.id === supplierId);

	if (supplier === undefined) return [];

	return goods
		.filter((item) => item.status !== false && supplier.categories.includes(item.category))
		.map((item) => ({
			id: item.id,
			label: item.name,
			value: item.id,
		}));
}

/** 申请预估总额，随商品行实时汇总 */
const estimatedAmount = computed<number>(() =>
	itemList.value.reduce((sum, item) => sum + calcItemAmount(item.quantity, item.price), 0),
);

const rules = {
	title: required(),
	expectDate: [
		required("请选择期望到货日"),
		{
			validator: (_: unknown, value: Date, callback: (error?: Error | string) => void) => {
				if (value !== undefined && dayjs(value).isBefore(dayjs(), "day")) {
					callback(new Error("期望到货日不能早于当前日期"));
				} else {
					callback();
				}
			},
			trigger: "change",
		},
	],
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_REQUISITION.KEY.TITLE,
		label: COLUMN_REQUISITION.LABEL.TITLE,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_REQUISITION.KEY.EXPECT_DATE,
		label: COLUMN_REQUISITION.LABEL.EXPECT_DATE,
		customRender: () => (
			<ElDatePicker
				v-model={model.expectDate}
				type="date"
				placeholder="请选择期望到货日"
				disabledDate={(date: Date) => dayjs(date).isBefore(dayjs(), "day")}
				class="w-full"
			/>
		),
	},
	{
		field: COLUMN_REQUISITION.KEY.REMARK,
		label: COLUMN_REQUISITION.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
		},
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: "supplierId",
		label: COLUMN_REQUISITION_ITEM.LABEL.SUPPLIER,
		minWidth: 240,
		formatter: (row: RequisitionItem) => (
			<Select
				modelValue={row.supplierId}
				size="small"
				options={supplierOptions.value}
				placeholder="请选择合作供应商"
				disabled={row.inquiryId !== undefined}
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSupplierChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "inquiryCode",
		label: "来源询价",
		minWidth: 160,
		formatter: (row: RequisitionItem) => row.inquiryCode || "手工采购",
	},
	{
		field: "goodsId",
		label: "平台商品",
		minWidth: 260,
		formatter: (row: RequisitionItem) => (
			<Select
				modelValue={row.goodsId}
				size="small"
				options={goodsOptionsOf(row.supplierId)}
				disabled={row.supplierId === 0 || row.inquiryId !== undefined}
				placeholder={row.supplierId === 0 ? "请先选择供应商" : "请选择平台商品"}
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleGoodsChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "skuId",
		label: "规格",
		minWidth: 220,
		formatter: (row: RequisitionItem) => (
			<Select
				modelValue={row.skuId}
				size="small"
				options={skuOptions(row.goodsId)}
				disabled={row.goodsId === 0 || row.inquiryId !== undefined}
				placeholder="请先选择商品"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSkuChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "unit",
		label: COLUMN_REQUISITION_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "quantity",
		label: COLUMN_REQUISITION_ITEM.LABEL.QUANTITY,
		minWidth: 140,
		formatter: (row: RequisitionItem) => <ElInputNumber v-model={row.quantity} min={1} precision={0} size="small" />,
	},
	{
		field: "price",
		label: COLUMN_REQUISITION_ITEM.LABEL.PRICE,
		minWidth: 170,
		formatter: (row: RequisitionItem) => (
			<ElInputNumber
				v-model={row.price}
				min={0.01}
				precision={2}
				size="small"
				disabled={row.inquiryId !== undefined}
			/>
		),
	},
	{
		field: "amount",
		label: COLUMN_REQUISITION_ITEM.LABEL.AMOUNT,
		minWidth: 140,
		formatter: (row: RequisitionItem) => `¥${calcItemAmount(row.quantity, row.price).toFixed(2)}`,
	},
];

/**
 * 按商品主键筛选可选 SKU
 *
 * @param goodsId 商品主键
 *
 * @returns SKU 下拉选项
 */
function skuOptions(goodsId: number): Array<{ id: number; label: string; value: number }> {
	return skus
		.filter((sku) => sku.goodsId === goodsId)
		.map((sku) => ({
			id: sku.id,
			label: sku.spec,
			value: sku.id,
		}));
}

/**
 * 切换建议供应商后同步供应商名称快照；新供应商不经营当前商品品类时清空商品行
 *
 * @param row 申请明细行
 * @param supplierId 供应商主键
 *
 * @returns 无内容
 */
function handleSupplierChange(row: RequisitionItem, supplierId: number): void {
	const supplier = suppliers.find((item) => item.id === supplierId);
	const goodsItem = goods.find((item) => item.id === row.goodsId);

	row.supplierId = supplierId;
	row.supplierName = supplier?.name ?? "";

	if (goodsItem !== undefined && !(supplier?.categories.includes(goodsItem.category) ?? false)) {
		row.goodsId = 0;
		row.skuId = 0;
		row.name = "";
		row.spec = "";
		row.unit = "";
		row.price = 0;
	}
}

/**
 * 切换商品后重置规格并带出该商品的首个 SKU 信息
 *
 * @param row 申请明细行
 * @param goodsId 商品主键
 *
 * @returns 无内容
 */
function handleGoodsChange(row: RequisitionItem, goodsId: number): void {
	row.goodsId = goodsId;
	row.name = goods.find((item) => item.id === goodsId)?.name ?? "";

	const sku = skus.find((item) => item.goodsId === goodsId);

	row.skuId = sku?.id ?? 0;
	row.spec = sku?.spec ?? "";
	row.unit = sku?.unit ?? "";
}

/**
 * 切换规格后同步规格与单位快照
 *
 * @param row 申请明细行
 * @param skuId SKU 主键
 *
 * @returns 无内容
 */
function handleSkuChange(row: RequisitionItem, skuId: number): void {
	const sku = skus.find((item) => item.id === skuId);

	row.skuId = skuId;
	row.spec = sku?.spec ?? "";
	row.unit = sku?.unit ?? "";
}

/**
 * 校验商品行：供应商、商品、规格必选，数量为正整数，单价大于 0，同一 SKU 不重复
 *
 * @returns 校验通过返回 true
 */
function validateItems(): boolean {
	if (itemList.value.length === 0) {
		warning("请至少添加一行申请商品！");
		return false;
	}

	const seen = new Set<number>();

	for (const [index, item] of itemList.value.entries()) {
		if (item.supplierId === 0) {
			warning(`第 ${index + 1} 行：请选择建议供应商`);
			return false;
		}
		if (item.goodsId === 0) {
			warning(`第 ${index + 1} 行：请选择平台商品`);
			return false;
		}

		const supplier = suppliers.find((supplier) => supplier.id === item.supplierId);
		const goodsItem = goods.find((goods) => goods.id === item.goodsId);

		if (goodsItem === undefined || !(supplier?.categories.includes(goodsItem.category) ?? false)) {
			warning(`第 ${index + 1} 行：所选供应商未经营该商品品类`);
			return false;
		}
		if (item.skuId === 0) {
			warning(`第 ${index + 1} 行：请选择商品规格`);
			return false;
		}
		if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
			warning(`第 ${index + 1} 行：申请数量必须为正整数`);
			return false;
		}
		if (!(item.price > 0)) {
			warning(`第 ${index + 1} 行：预估单价必须大于 0`);
			return false;
		}
		if (seen.has(item.skuId)) {
			warning(`第 ${index + 1} 行：同一商品规格不能重复`);
			return false;
		}

		seen.add(item.skuId);
	}

	return true;
}

/**
 * 提交采购申请（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;
	if (!validateItems()) return;

	const data = toRaw(model) as T;
	const items = itemList.value.map((item) => ({
		...item,
		requisitionId: data.id,
		amount: calcItemAmount(item.quantity, item.price),
	}));
	const { code, message } = isEdit.value
		? await updateRequisition(data, items)
		: await createRequisition(data, items);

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
			Object.assign(model, INITIAL_REQUISITION);
			itemList.value = [];
		}
	},
);

defineExpose<CommonExpose<T>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: async (row?: T) => {
		showDialog.value = true;
		Object.assign(model, INITIAL_REQUISITION);

		if (row === undefined) {
			itemList.value = [{ ...INITIAL_REQUISITION_ITEM }];
			return;
		}

		Object.assign(model, row);
		itemList.value = await fetchRequisitionItems(row.id);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? BUTTON_ATTR.EDIT.TEXT : BUTTON_ATTR.ADD.TEXT"
		width="1100px"
		height="620px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">申请信息</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">申请商品（{{ itemList.length }}）</span>
					</div>
					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						:disabled="hasSourcedItem"
						@click="!hasSourcedItem && itemList.push({ ...INITIAL_REQUISITION_ITEM })"
					/>
				</div>

				<ElAlert
					v-if="hasSourcedItem"
					type="warning"
					:closable="false"
					show-icon
					title="该申请由询价定标生成：供应商、商品、规格与单价已锁定，仅可调整申请数量"
				/>

				<Table :schema="itemSchema" :data="itemList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							:disabled="itemList.length <= 1 || itemList[Number($index)]?.inquiryId !== undefined"
							@click="itemList.splice(Number($index), 1)"
							text
						/>
					</template>
				</Table>
			</div>

			<div class="flex-center-x justify-end gap-2 text-sm">
				<span class="text-gray-400">预估金额</span>
				<span class="text-lg text-red-500 font-semibold">¥{{ estimatedAmount.toFixed(2) }}</span>
			</div>
		</div>
	</Dialog>
</template>
