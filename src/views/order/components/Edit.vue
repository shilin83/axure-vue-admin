<script setup lang="tsx">
import type { OrderEditProps } from "./types";

import { COLUMN_ORDER_ITEM, updateOrder } from "./helpers";

const { error, success } = useMessage();
const { items } = defineProps<OrderEditProps>();
const showDialog = ref<boolean>(false);
const order = ref<PurchaseOrder>();
/** 明细副本：仅数量与单价可编辑，避免直接修改 props 中的持久化数据 */
const rows = ref<PurchaseOrderItem[]>([]);
/** 期望到货日 */
const expectDate = ref<Date>(dayjs().add(7, "day").toDate());

/** 订单总额：按最新数量与单价实时合计 */
const totalAmount = computed<number>(() => rows.value.reduce((sum, row) => sum + row.quantity * row.price, 0));

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_ORDER_ITEM.KEY.NAME,
		label: COLUMN_ORDER_ITEM.LABEL.NAME,
		minWidth: 240,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.SPEC,
		label: COLUMN_ORDER_ITEM.LABEL.SPEC,
		minWidth: 180,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.UNIT,
		label: COLUMN_ORDER_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.QUANTITY,
		label: COLUMN_ORDER_ITEM.LABEL.QUANTITY,
		minWidth: 150,
		formatter: (row: PurchaseOrderItem) => <ElInputNumber v-model={row.quantity} min={1} precision={0} size="small" />,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.PRICE,
		label: COLUMN_ORDER_ITEM.LABEL.PRICE,
		minWidth: 160,
		formatter: (row: PurchaseOrderItem) => (
			<ElInputNumber v-model={row.price} min={0.01} precision={2} size="small" />
		),
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.AMOUNT,
		label: COLUMN_ORDER_ITEM.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: PurchaseOrderItem) => <span>¥{(row.quantity * row.price).toFixed(2)}</span>,
	},
];

/**
 * 提交编辑：仅待确认订单可保存，数量与单价校验通过后覆盖式重建明细
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (order.value === undefined) return;

	const invalid = rows.value.some(
		(row) => !Number.isInteger(row.quantity) || row.quantity <= 0 || row.price <= 0,
	);

	if (invalid) {
		error("商品数量必须为正整数，采购单价必须大于 0！");
		return;
	}

	const { code, message } = await updateOrder(order.value.id, expectDate.value, rows.value);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<PurchaseOrder>>({
	/**
	 * 打开编辑弹窗：复制订单与明细，数量与单价在本地副本上编辑
	 */
	open: (row?: PurchaseOrder) => {
		showDialog.value = true;
		if (row === undefined) return;

		order.value = row;
		expectDate.value = row.expectDate;
		rows.value = items.filter((item) => item.orderId === row.id).map((item) => ({ ...item }));
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="编辑采购订单" width="960px" height="600px" @submit="handleSubmit">
		<div v-if="order !== undefined" class="flex-y gap-4">
			<div class="grid-(~ cols-2) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">订单编码</span>
					<span class="font-medium">{{ order.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">供应商</span>
					<span class="font-medium">{{ order.supplierName }}</span>
				</div>
			</div>

			<ElAlert
				title="仅「待确认」订单可编辑，供应商确认后价格与数量将锁定；保存后明细实收数量重置为 0"
				type="info"
				:closable="false"
				show-icon
			/>

			<div class="flex-center-x gap-2 text-sm">
				<span class="text-gray-400">期望到货日</span>
				<ElDatePicker
					v-model="expectDate"
					type="date"
					placeholder="请选择期望到货日"
					:disabledDate="(date: Date) => dayjs(date).isBefore(dayjs(), 'day')"
					class="w-60"
				/>
			</div>

			<Table :schema="itemSchema" :data="rows" :pagination="false" size="small" />

			<div class="flex-center-x justify-end gap-2 text-sm">
				<span class="text-gray-400">订单总额</span>
				<span class="text-lg font-semibold text-primary">¥{{ totalAmount.toFixed(2) }}</span>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
