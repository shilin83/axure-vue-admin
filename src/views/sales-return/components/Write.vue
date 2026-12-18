<script setup lang="tsx">
import type { ReturnLine, SalesReturnWriteProps } from "./types";

import { COLUMN_RETURN_LINE, buildReturnableLines, createSalesReturn } from "./helpers";

const { error, success, warning } = useMessage();
const { orders, returns, items, slots } = defineProps<SalesReturnWriteProps>();
const showDialog = ref<boolean>(false);
const orderId = ref<number>(0);
const reason = ref<string>("");
const lines = ref<ReturnLine[]>([]);

/** 可选来源订单：仅已完成且已生成出库单的销售订单有货可退 */
const orderOptions = computed(() =>
	orders
		.filter((order) => order.state === SALES_ORDER_INFO.STATE[4] && order.outboundId !== undefined)
		.map((order) => ({ id: order.id, value: order.id, label: `${order.code} · ${order.customerName}` })),
);

/** 退货总额：按行取整后累加再取整，与应收冲减口径一致 */
const totalAmount = computed<number>(() =>
	roundAmount(lines.value.reduce((sum, row) => sum + roundAmount(row.quantity * row.price), 0)),
);

/**
 * 计算某行的回库库位选项：仅启用库位，且空闲或已存放同一 SKU
 *
 * @param line 退货登记行
 *
 * @returns 库位下拉选项
 */
function slotOptionsOf(line: ReturnLine) {
	return slots
		.filter((slot) => slot.status !== false && (slot.skuId === undefined || slot.skuId === line.skuId))
		.map((slot) => ({
			id: slot.id,
			value: slot.id,
			label:
				slot.skuId === undefined
					? `${slot.code} · 空闲库位`
					: `${slot.code} · ${slot.name ?? ""} 现存 ${slot.quantity}${slot.unit ?? ""}`,
		}));
}

/**
 * 切换来源订单：加载可退明细，退货数量与回库库位重置
 *
 * @param value 订单主键
 *
 * @returns 无内容
 */
async function handleOrderChange(value: Arrayable<string | number> | undefined): Promise<void> {
	const id = Number(value ?? 0);

	orderId.value = id;
	lines.value = [];

	if (id === 0) return;

	const order = orders.find((item) => item.id === id);

	if (order === undefined) return;

	const rows = await buildReturnableLines(order, returns, items);

	lines.value = rows.filter((row) => row.available > 0).map((row) => ({ ...row, quantity: 0, slotId: 0 }));

	if (lines.value.length === 0) warning("该订单商品已全部退货，无可退数量！");
}

const lineSchema: TableSchema[] = [
	{
		field: COLUMN_RETURN_LINE.KEY.NAME,
		label: COLUMN_RETURN_LINE.LABEL.NAME,
		minWidth: 220,
	},
	{
		field: COLUMN_RETURN_LINE.KEY.SPEC,
		label: COLUMN_RETURN_LINE.LABEL.SPEC,
		minWidth: 160,
	},
	{
		field: COLUMN_RETURN_LINE.KEY.UNIT,
		label: COLUMN_RETURN_LINE.LABEL.UNIT,
		minWidth: 80,
	},
	{
		field: COLUMN_RETURN_LINE.KEY.SHIPPED,
		label: COLUMN_RETURN_LINE.LABEL.SHIPPED,
		minWidth: 90,
	},
	{
		field: COLUMN_RETURN_LINE.KEY.RETURNED,
		label: COLUMN_RETURN_LINE.LABEL.RETURNED,
		minWidth: 90,
	},
	{
		field: COLUMN_RETURN_LINE.KEY.AVAILABLE,
		label: COLUMN_RETURN_LINE.LABEL.AVAILABLE,
		minWidth: 90,
		formatter: (row: ReturnLine) => <span class="font-semibold text-success">{row.available}</span>,
	},
	{
		field: COLUMN_RETURN_LINE.KEY.QUANTITY,
		label: COLUMN_RETURN_LINE.LABEL.QUANTITY,
		minWidth: 150,
		formatter: (row: ReturnLine) => (
			// 退货数量上限收敛为可退数量，避免前端就能录入超退数量
			<ElInputNumber v-model={row.quantity} min={0} max={row.available} precision={0} size="small" />
		),
	},
	{
		field: COLUMN_RETURN_LINE.KEY.SLOT,
		label: COLUMN_RETURN_LINE.LABEL.SLOT,
		minWidth: 300,
		formatter: (row: ReturnLine) => (
			<Select
				modelValue={row.slotId}
				size="small"
				options={slotOptionsOf(row)}
				placeholder="选择回库库位"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => (row.slotId = Number(value ?? 0))}
			/>
		),
	},
];

/**
 * 提交退货登记：校验退货数量、回库库位与原因后创建「待确认」退货单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (orderId.value === 0) {
		warning("请选择来源销售订单！");

		return;
	}

	const picked = lines.value.filter((row) => row.quantity > 0);

	if (picked.length === 0) {
		warning("请填写退货数量！");

		return;
	}

	if (picked.some((row) => row.slotId === 0)) {
		warning("请为每行退货商品选择回库库位！");

		return;
	}

	if (reason.value.trim() === "") {
		warning("请填写退货原因！");

		return;
	}

	const { code, message } = await createSalesReturn(
		orderId.value,
		picked.map((row) => ({ skuId: row.skuId, quantity: row.quantity, slotId: row.slotId })),
		reason.value,
	);

	if (code === HTTP_CODE.CREATED) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(showDialog, (open) => {
	if (open) return;

	orderId.value = 0;
	reason.value = "";
	lines.value = [];
});

defineExpose<CommonExpose<SalesReturn>>({
	/**
	 * 打开退货登记弹窗并重置表单
	 */
	open: () => {
		showDialog.value = true;
		orderId.value = 0;
		reason.value = "";
		lines.value = [];
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`新增${MENU_PATH[MENU_KEY.SALES_RETURN]}`" width="1180px" height="620px" @submit="handleSubmit">
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">退货信息</span>
				</div>
				<div class="grid grid-cols-2 gap-x-5">
					<div class="flex-y gap-1">
						<span class="text-sm text-gray-500">来源销售订单<span class="text-danger">*</span></span>
						<Select
							:model-value="orderId"
							:options="orderOptions"
							placeholder="请选择已完成的销售订单"
							:clearable="false"
							@update:model-value="handleOrderChange"
						/>
					</div>
					<div class="flex-y gap-1">
						<span class="text-sm text-gray-500">退货原因<span class="text-danger">*</span></span>
						<ElInput v-model="reason" placeholder="如：外观划痕、七天无理由退货" maxlength="200" show-word-limit />
					</div>
				</div>
			</div>

			<div class="flex-y gap-2">
				<div class="flex items-center justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">可退商品（{{ lines.length }}）</span>
					</div>
					<div class="text-15px font-semibold">
						退货总额：<span class="ml-1 text-danger">¥ {{ totalAmount.toFixed(2) }}</span>
					</div>
				</div>

				<ElAlert
					type="info"
					:closable="false"
					show-icon
					title="退货数量不得超过可退数量（已出库 − 已退，含待确认）；回库库位只能选择空闲或已存放同一商品的库位。确认退货后商品回库并冲减来源应收，若实收超过净应收将标记需线下退款"
				/>

				<Table :schema="lineSchema" :data="lines" :pagination="false" size="small" />
			</div>
		</div>
	</Dialog>
</template>
