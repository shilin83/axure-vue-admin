<script setup lang="tsx" generic="T extends SupplierGoods">
import type { MyGoodsProps } from "./types";

import Write from "./Write.vue";
import { COLUMN_SUPPLIER_GOODS, toggleSupplierGoodsStatus } from "./helpers";

const { error, success } = useMessage();
const { data, supplierId } = defineProps<MyGoodsProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<T>>();
const categories = Object.values(DICT_DATA.CATEGORY).filter((value) => value !== "");

const schema: TableSchema[] = [
	{
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
		sortable: true,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.CODE,
		label: COLUMN_SUPPLIER_GOODS.LABEL.CODE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.NAME,
		label: COLUMN_SUPPLIER_GOODS.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.CATEGORY,
		label: COLUMN_SUPPLIER_GOODS.LABEL.CATEGORY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		filterMethod: (value: CategoryName, row: T) => row.category === value,
		filters: categories.map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.SPEC,
		label: COLUMN_SUPPLIER_GOODS.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.UNIT,
		label: COLUMN_SUPPLIER_GOODS.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.SUPPLY_PRICE,
		label: COLUMN_SUPPLIER_GOODS.LABEL.SUPPLY_PRICE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		sortable: true,
		formatter: (row: T) => `¥${row.supplyPrice.toFixed(2)}`,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.TAX_RATE,
		label: COLUMN_SUPPLIER_GOODS.LABEL.TAX_RATE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: T) => `${row.taxRate}%`,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.MIN_ORDER,
		label: COLUMN_SUPPLIER_GOODS.LABEL.MIN_ORDER,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.LEAD_TIME,
		label: COLUMN_SUPPLIER_GOODS.LABEL.LEAD_TIME,
		minWidth: 140,
		sortable: true,
		formatter: (row: T) => `${row.leadTime} 天`,
	},
	{
		field: COLUMN_SUPPLIER_GOODS.KEY.STOCK,
		label: COLUMN_SUPPLIER_GOODS.LABEL.STOCK,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		sortable: true,
	},
	{
		field: TABLE_COLUMN.KEY.STATUS,
		label: TABLE_COLUMN.LABEL.STATUS,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		filters: filterStatus(),
		filterMethod: (value: boolean, row: T) => row.status === value,
		formatter: (row: T) => (
			<Switch modelValue={row.status} onUpdate:modelValue={(value?: boolean) => handleToggle(row, value)} />
		),
	},
	{
		field: TABLE_COLUMN.KEY.CREATED_AT,
		label: TABLE_COLUMN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
];

/** 按货号或商品名称关键字过滤商品列表 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	if (text === "") return data;

	return data.filter((item) => [item.code, item.name].some((field) => field.toLowerCase().includes(text)));
});

/**
 * 切换商品启用状态
 *
 * @param row 商品数据
 * @param status 目标状态
 *
 * @returns 无内容
 */
async function handleToggle(row: T, status?: boolean): Promise<void> {
	if (status === undefined) return;

	const { code, message } = await toggleSupplierGoodsStatus(row.id, status);

	if (code === HTTP_CODE.NO_CONTENT) {
		success(message);
	} else {
		error(message);
	}
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<Button
				type="primary"
				:label="BUTTON_ATTR.ADD.TEXT"
				:icon="BUTTON_ATTR.ADD.ICON"
				@click="writeRef?.open()"
			/>

			<Input
				v-model="keyword"
				:delay="DEBOUNCE_TIME"
				:placeholder="`${COLUMN_SUPPLIER_GOODS.LABEL.CODE} / ${COLUMN_SUPPLIER_GOODS.LABEL.NAME}`"
				class="max-w-50"
			/>
		</div>

		<Table :schema="schema" :data="filteredData">
			<template #operation="{ row }">
				<Button
					type="primary"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					@click="writeRef?.open(row as T)"
				/>
			</template>
		</Table>
	</div>

	<Write :ref="COMPONENT_REF.WRITE" :supplierId="supplierId" />
</template>
