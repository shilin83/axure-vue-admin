<script setup lang="tsx" generic="T extends Inquiry">
import type { WriteProps } from "./types";

import {
	COLUMN_INQUIRY,
	INITIAL_INQUIRY,
	INITIAL_INQUIRY_ITEM,
	createInquiry,
	fetchInquiryItems,
	updateInquiry,
} from "./helpers";

const { error, success, warning } = useMessage();
const { goods, skus, quotes, suppliers } = defineProps<WriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<T>(Object.assign({}, INITIAL_INQUIRY as T));
const itemList = ref<InquiryItem[]>([]);
const isEdit = computed<boolean>(() => model.id !== 0);

/** 仅「合作」状态供应商可被邀约 */
const supplierOptions = computed(() =>
	suppliers
		.filter((supplier) => supplier.state === SUPPLIER_INFO.STATE[1])
		.map((supplier) => ({
			id: supplier.id,
			label: supplier.name,
			value: supplier.id,
		})),
);

const goodsOptions = computed(() =>
	goods
		.filter((item) => item.status !== false)
		.map((item) => ({
			id: item.id,
			label: item.name,
			value: item.id,
		})),
);

const rules = {
	title: required(),
	deadline: [
		required("请选择报价截止时间"),
		{
			validator: (_: unknown, value: Date, callback: (error?: Error | string) => void) => {
				if (value !== undefined && dayjs(value).isBefore(dayjs())) {
					callback(new Error("报价截止时间不能早于当前时间"));
				} else {
					callback();
				}
			},
			trigger: "change",
		},
	],
	supplierIds: array("请至少选择一家合作供应商"),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_INQUIRY.KEY.TITLE,
		label: COLUMN_INQUIRY.LABEL.TITLE,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_INQUIRY.KEY.DEADLINE,
		label: COLUMN_INQUIRY.LABEL.DEADLINE,
		customRender: () => (
			<ElDatePicker
				v-model={model.deadline}
				type="datetime"
				placeholder="请选择报价截止时间"
				disabledDate={(date: Date) => dayjs(date).isBefore(dayjs(), "day")}
				class="w-full"
			/>
		),
	},
	{
		field: COLUMN_INQUIRY.KEY.SUPPLIERS,
		label: COLUMN_INQUIRY.LABEL.SUPPLIERS,
		customRender: () => (
			<Select v-model={model.supplierIds} multiple options={supplierOptions.value} placeholder="请选择合作供应商" />
		),
	},
	{
		field: COLUMN_INQUIRY.KEY.REMARK,
		label: COLUMN_INQUIRY.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
		},
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: "goodsId",
		label: "平台商品",
		minWidth: 240,
		formatter: (row: InquiryItem) => (
			<Select
				modelValue={row.goodsId}
				size="small"
				options={goodsOptions.value}
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleGoodsChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "skuId",
		label: "规格",
		minWidth: 200,
		formatter: (row: InquiryItem) => (
			<Select
				modelValue={row.skuId}
				size="small"
				options={skuOptions(row.goodsId)}
				disabled={row.goodsId === 0}
				placeholder="请先选择商品"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSkuChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: "unit",
		label: "单位",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "quantity",
		label: "询价数量",
		minWidth: 140,
		formatter: (row: InquiryItem) => <ElInputNumber v-model={row.quantity} min={1} precision={0} size="small" />,
	},
	{
		field: "expectDate",
		label: "期望到货日",
		minWidth: 180,
		formatter: (row: InquiryItem) => (
			<ElDatePicker v-model={row.expectDate} type="date" size="small" placeholder="选填" />
		),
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
 * 切换商品后重置规格并带出该商品的首个 SKU 信息
 *
 * @param row 询价明细行
 * @param goodsId 商品主键
 *
 * @returns 无内容
 */
function handleGoodsChange(row: InquiryItem, goodsId: number): void {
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
 * @param row 询价明细行
 * @param skuId SKU 主键
 *
 * @returns 无内容
 */
function handleSkuChange(row: InquiryItem, skuId: number): void {
	const sku = skus.find((item) => item.id === skuId);

	row.skuId = skuId;
	row.spec = sku?.spec ?? "";
	row.unit = sku?.unit ?? "";
}

/**
 * 校验商品行：商品与规格必选、数量为正整数、同一 SKU 不重复
 *
 * @returns 校验通过返回 true
 */
function validateItems(): boolean {
	if (itemList.value.length === 0) {
		warning("请至少添加一行询价商品！");
		return false;
	}

	const seen = new Set<number>();

	for (const [index, item] of itemList.value.entries()) {
		if (item.goodsId === 0) {
			warning(`第 ${index + 1} 行：请选择平台商品`);
			return false;
		}
		if (item.skuId === 0) {
			warning(`第 ${index + 1} 行：请选择商品规格`);
			return false;
		}
		if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
			warning(`第 ${index + 1} 行：询价数量必须为正整数`);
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
 * 提交询价单（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;
	if (!validateItems()) return;

	if (isEdit.value && quotes.some((quote) => quote.inquiryId === model.id)) {
		error("已收到供应商报价，不能再编辑询价单！");
		return;
	}

	const data = toRaw(model) as T;
	const items = itemList.value.map((item) => ({ ...item, inquiryId: data.id }));
	const { code, message } = isEdit.value ? await updateInquiry(data, items) : await createInquiry(data, items);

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
			Object.assign(model, INITIAL_INQUIRY);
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
		Object.assign(model, INITIAL_INQUIRY);

		if (row === undefined) {
			itemList.value = [{ ...INITIAL_INQUIRY_ITEM }];
			return;
		}

		Object.assign(model, row, {
			supplierIds: [...row.supplierIds],
		});
		itemList.value = await fetchInquiryItems(row.id);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? BUTTON_ATTR.EDIT.TEXT : BUTTON_ATTR.ADD.TEXT"
		width="1000px"
		height="600px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">基础信息</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">询价商品（{{ itemList.length }}）</span>
					</div>
					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						@click="itemList.push({ ...INITIAL_INQUIRY_ITEM })"
					/>
				</div>

				<Table :schema="itemSchema" :data="itemList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							:disabled="itemList.length <= 1"
							@click="itemList.splice($index, 1)"
							text
						/>
					</template>
				</Table>
			</div>
		</div>
	</Dialog>
</template>
