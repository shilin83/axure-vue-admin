<script setup lang="tsx">
import type { ReturnProps } from "./types";

import { createReturnOrder } from "./helpers";

const { error, success } = useMessage();
const { orders, stockIns, data: returns } = defineProps<ReturnProps>();

const showDialog = ref<boolean>(false);
const selectedOrderId = ref<number>();
const reason = ref<string>("");

/** 到货退回录入行：按 SKU 聚合已入库、已退、可退与本批退回数量 */
interface ReturnWriteRow {
	skuId: number;
	name: string;
	spec: string;
	unit: string;
	inboundQuantity: number;
	returnedQuantity: number;
	available: number;
	quantity: number;
}

const rows = ref<ReturnWriteRow[]>([]);

/** 可选来源订单：仅已收货或已完成的订单才有已入库明细；按创建时间倒序展示最新订单 */
const orderOptions = computed<PurchaseOrder[]>(() =>
	orders
		.filter((order) => order.state === ORDER_INFO.STATE[3] || order.state === ORDER_INFO.STATE[4])
		// 客户端排序：purchaseOrders 无 createdAt 索引，不能走 Dexie orderBy；createdAt 为 Date，用 getTime() 比较
		.slice()
		.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)),
);

/** 本批退回合计 */
const returnTotal = computed<number>(() => rows.value.reduce((sum, row) => sum + row.quantity, 0));

/**
 * 根据所选订单重建录入行：按 SKU 聚合入库数量，扣减已退数量得到可退上限
 */
function rebuildRows(): void {
	if (selectedOrderId.value === undefined) {
		rows.value = [];
		return;
	}

	const map = new Map<number, ReturnWriteRow>();

	for (const stockIn of stockIns) {
		if (stockIn.orderId !== selectedOrderId.value) continue;

		const existing = map.get(stockIn.skuId);

		if (existing !== undefined) {
			existing.inboundQuantity += stockIn.quantity;
		} else {
			map.set(stockIn.skuId, {
				skuId: stockIn.skuId,
				name: stockIn.name,
				spec: stockIn.spec,
				unit: stockIn.unit,
				inboundQuantity: stockIn.quantity,
				returnedQuantity: 0,
				available: 0,
				quantity: 0,
			});
		}
	}

	// 已退数量 = 该订单下所有退货单（含短收差异与到货退回）对应 SKU 的数量合计
	for (const ret of returns) {
		if (ret.orderId !== selectedOrderId.value) continue;

		const row = map.get(ret.skuId);

		if (row !== undefined) row.returnedQuantity += ret.quantity;
	}

	const list = [...map.values()];

	list.forEach((row) => {
		// 可退下限兜底为 0，避免历史数据异常导致负数
		row.available = Math.max(0, row.inboundQuantity - row.returnedQuantity);
		row.quantity = 0;
	});

	rows.value = list;
}

/** 切换来源订单时重建行并清空原因 */
function handleOrderChange(): void {
	reason.value = "";
	rebuildRows();
}

const itemSchema: TableSchema[] = [
	{ field: "name", label: "商品名称", minWidth: 220 },
	{ field: "spec", label: "规格", minWidth: 160 },
	{ field: "unit", label: "单位", minWidth: TABLE_COLUMN.WIDTH.DEFAULT },
	{ field: "inboundQuantity", label: "已入库", minWidth: 100 },
	{ field: "returnedQuantity", label: "已退", minWidth: 100 },
	{ field: "available", label: "可退", minWidth: 100 },
	{
		field: "quantity",
		label: "本批退回",
		minWidth: 160,
		formatter: (row: ReturnWriteRow) => (
			<ElInputNumber v-model={row.quantity} min={0} max={row.available} precision={0} size="small" />
		),
	},
];

/**
 * 提交到货退回：校验数量与原因后调用创建，成功后关闭弹窗
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (selectedOrderId.value === undefined) {
		error("请选择来源订单！");
		return;
	}

	const invalid = rows.value.some(
		(row) => !Number.isInteger(row.quantity) || row.quantity < 0 || row.quantity > row.available,
	);

	if (invalid) {
		error("退回数量必须为 0 到可退数量之间的整数！");
		return;
	}

	if (returnTotal.value <= 0) {
		error("请填写退回数量！");
		return;
	}

	if (reason.value.trim() === "") {
		error("请填写退回原因！");
		return;
	}

	const { code, message } = await createReturnOrder(
		selectedOrderId.value,
		rows.value.map((row) => ({ skuId: row.skuId, quantity: Number(row.quantity) })),
		reason.value,
	);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose>({
	/**
	 * 打开录入弹窗：重置来源订单、行与原因
	 */
	open: () => {
		showDialog.value = true;
		selectedOrderId.value = undefined;
		reason.value = "";
		rows.value = [];
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="登记到货退回" width="900px" height="560px" @submit="handleSubmit">
		<div class="flex-y gap-4">
			<div class="flex-center-x gap-3">
				<span class="text-sm text-gray-500">来源订单</span>
				<ElSelect
					v-model="selectedOrderId"
					placeholder="请选择已收货/已完成的采购订单"
					class="w-80"
					@change="handleOrderChange"
				>
					<ElOption
						v-for="order in orderOptions"
						:key="order.id"
						:label="`${order.code} - ${order.supplierName}`"
						:value="order.id"
					/>
				</ElSelect>
			</div>

			<Table v-if="selectedOrderId !== undefined" :schema="itemSchema" :data="rows" :pagination="false" size="small" />

			<ElAlert
				v-if="selectedOrderId !== undefined && rows.length === 0"
				title="该订单暂无已入库明细，无法登记到货退回"
				type="info"
				:closable="false"
				show-icon
			/>

			<div class="flex-y gap-2">
				<span class="text-sm text-gray-500">
					退回原因<span class="text-danger">*</span>（到货退回货物已入库，确认退货时将自动扣减对应库存与库位）
				</span>
				<ElInput
					v-model="reason"
					type="textarea"
					:rows="3"
					maxlength="200"
					show-word-limit
					placeholder="请填写退回原因，如：到货抽检不合格、外包装破损"
				/>
			</div>

			<div class="flex-center-x justify-end gap-2 text-sm">
				<span class="text-gray-400">本批退回合计</span>
				<span class="font-semibold text-danger">{{ returnTotal }}</span>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
