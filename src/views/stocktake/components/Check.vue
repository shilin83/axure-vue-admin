<script setup lang="tsx">
import {
	COLUMN_STOCKTAKE_ITEM,
	fetchStocktakeItems,
	saveStocktake,
	submitStocktake,
} from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const stocktake = ref<Stocktake>();
const list = ref<StocktakeItem[]>([]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.SLOT,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.SLOT,
		minWidth: 130,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.POSITION,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.POSITION,
		minWidth: 110,
		formatter: (row: StocktakeItem) => `${row.slotLayer}-${row.slotColumn}`,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.NAME,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StocktakeItem) => row.name ?? "-",
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.SPEC,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StocktakeItem) => row.spec ?? "-",
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.UNIT,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: StocktakeItem) => row.unit ?? "-",
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.BOOK,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.BOOK,
		minWidth: 110,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.ACTUAL,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.ACTUAL,
		minWidth: 150,
		formatter: (row: StocktakeItem) => <ElInputNumber v-model={row.actualQuantity} min={0} precision={0} size="small" />,
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.DIFF,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.DIFF,
		minWidth: 100,
		formatter: (row: StocktakeItem) => {
			const diff = row.actualQuantity - row.bookQuantity;

			return <span class={diff === 0 ? "text-gray-400" : "text-red-500 font-semibold"}>{diff === 0 ? "0" : diff}</span>;
		},
	},
	{
		field: COLUMN_STOCKTAKE_ITEM.KEY.REASON,
		label: COLUMN_STOCKTAKE_ITEM.LABEL.REASON,
		minWidth: 260,
		formatter: (row: StocktakeItem) =>
			row.actualQuantity === row.bookQuantity ? (
				<span class="text-gray-400">-</span>
			) : (
				<Input v-model={row.reason} size="small" placeholder="请填写差异原因" />
			),
	},
];

/**
 * 保存实盘录入（状态保持待盘点）
 *
 * @returns 无内容
 */
async function handleSave(): Promise<void> {
	if (stocktake.value === undefined) return;

	const { code, message } = await saveStocktake(stocktake.value.id, toRaw(list.value));

	if (code !== HTTP_CODE.NO_CONTENT) {
		error(message);

		return;
	}

	success(message);
	list.value = await fetchStocktakeItems(stocktake.value.id);
}

/**
 * 提交审核：提交后进入待审核，由审核人确认调整
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (stocktake.value === undefined) return;

	try {
		await useMessageBox().confirm("提交后进入待审核，审核通过将按实盘数量调整库位与库存，确定提交吗？");
	} catch {
		return;
	}

	const { code, message } = await submitStocktake(stocktake.value.id, toRaw(list.value));

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<Stocktake>>({
	/**
	 * 打开实盘录入弹窗，按盘点单加载明细
	 */
	open: async (row?: Stocktake) => {
		if (row === undefined) return;

		stocktake.value = row;
		list.value = await fetchStocktakeItems(row.id);
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`录入盘点 · ${stocktake?.code ?? ''}`" width="1100px" height="560px">
		<div class="flex-y gap-3">
			<ElAlert
				type="info"
				:closable="false"
				show-icon
				title="实盘数量默认等于账面数量；存在差异时必须填写差异原因，提交审核后由审核人确认调整"
			/>

			<Table :schema="itemSchema" :data="list" :pagination="false" size="small" />
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
			<Button type="warning" label="保存录入" icon="mdi:content-save-outline" @click="handleSave" />
			<Button type="primary" label="提交审核" icon="mdi:send-check-outline" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
