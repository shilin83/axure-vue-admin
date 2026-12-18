<script setup lang="tsx" generic="T extends Goods">
import {
	COLUMN_GOODS,
	COLUMN_SKU,
	INITIAL_GOODS,
	INITIAL_SKU,
	assignedGoods,
	fetchSku,
	saveGoodsWithSku,
} from "./helpers";

const { error, success, warning } = useMessage();
const showDialog = ref<boolean>(false);
const isEdit = ref<boolean>(false);
const formRef = ref<FormExpose>();
const skuList = ref<Sku[]>([]);
const model = reactive<T>(Object.assign({}, INITIAL_GOODS as T));

const rules = {
	name: required(),
	brand: required(),
	image: required(),
	category: selected(),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_GOODS.KEY.CATEGORY,
		label: COLUMN_GOODS.LABEL.CATEGORY,
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: dictOptions(DICT_DATA.CATEGORY),
		},
	},
	{
		field: COLUMN_GOODS.KEY.NAME,
		label: COLUMN_GOODS.LABEL.NAME,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_GOODS.KEY.BRAND,
		label: COLUMN_GOODS.LABEL.BRAND,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_GOODS.KEY.DESC,
		label: COLUMN_GOODS.LABEL.DESC,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
		},
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		component: COMPONENT_NAME.SWITCH,
		componentProps: {
			/** 已分配给 SKU 的商品不允许停用 */
			beforeChange: isEdit.value
				? async () => {
						if ((await assignedGoods()).includes(model.id)) {
							warning("已分配给 SKU，不能停用！");
							return false;
						}
						return true;
					}
				: undefined,
		},
	},
	{
		field: COLUMN_GOODS.KEY.IMAGE,
		label: COLUMN_GOODS.LABEL.IMAGE,
		component: COMPONENT_NAME.UPLOAD,
	},
]);

const tableSchema: TableSchema[] = [
	{
		field: COLUMN_SKU.KEY.SPEC,
		label: COLUMN_SKU.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Sku) => <Input v-model={row.spec} size="small" placeholder="如：256GB 黑色" />,
	},
	{
		field: COLUMN_SKU.KEY.UNIT,
		label: COLUMN_SKU.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Sku) => <Select v-model={row.unit} size="small" options={dictOptions(DICT_DATA.UNIT)} />,
	},
	{
		field: COLUMN_SKU.KEY.SALE_PRICE,
		label: COLUMN_SKU.LABEL.SALE_PRICE,
		minWidth: 130,
		formatter: (row: Sku) => (
			<ElInputNumber v-model={row.salePrice} size="small" min={0} precision={2} controls={false} class="w-full" />
		),
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Sku) => <Switch v-model={row.status} size="small" />,
	},
];

/**
 * 提交表单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;
	if (!validateSkus()) return;

	const skus =
		skuList.value.length === 0
			? []
			: skuList.value.map((sku) => ({
					...sku,
				}));

	const { code, message } = await saveGoodsWithSku(toRaw(model), skus);
	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * SKU 表单校验
 *
 * @returns 校验通过返回 true
 */
function validateSkus(): boolean {
	if (skuList.value.length === 0) return true;

	const seen = new Set<string>();

	for (const [index, sku] of skuList.value.entries()) {
		if (sku.spec.trim() === "") {
			warning(`第 ${index + 1} 行：请填写规格`);
			return false;
		}
		if (sku.unit === "") {
			warning(`第 ${index + 1} 行：请选择单位`);
			return false;
		}
		if (!(sku.salePrice > 0)) {
			warning(`第 ${index + 1} 行：请填写大于 0 的销售价`);
			return false;
		}

		const key = `${sku.spec.trim()}|${sku.unit}`;
		if (seen.has(key)) {
			warning(`第 ${index + 1} 行：规格与单位组合重复`);
			return false;
		}

		seen.add(key);
	}

	return true;
}

watch(
	() => showDialog.value,
	(open) => {
		if (!open) {
			isEdit.value = false;
			skuList.value = [];
			Object.assign(model, INITIAL_GOODS);
		}
	},
);

defineExpose<CommonExpose<T>>({
	/**
	 * 打开弹窗；传入行数据时加载该商品及其 SKU，否则保持新增状态
	 */
	open: (row?: T) => {
		showDialog.value = true;

		if (row !== undefined) {
			isEdit.value = true;
			Object.assign(model, row);
			fetchSku(row.id).then((items) => (skuList.value = items));
		}
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? BUTTON_ATTR.EDIT.TEXT : BUTTON_ATTR.ADD.TEXT"
		width="800px"
		height="600px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:package-variant" />
					<span class="font-semibold">基础信息</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">SKU 规格（{{ skuList.length }}）</span>
					</div>
					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						@click="
							skuList.push({
								...INITIAL_SKU,
							})
						"
					/>
				</div>

				<Table :schema="tableSchema" :data="skuList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							@click="skuList.splice($index, 1)"
							text
						/>
					</template>
				</Table>
			</div>
		</div>
	</Dialog>
</template>
