<script setup lang="tsx">
import type { OrderReceiveProps } from "./types";

import { COLUMN_ORDER_ITEM, receiveOrder } from "./helpers";

const { error, success } = useMessage();
const { items } = defineProps<OrderReceiveProps>();
const showDialog = ref<boolean>(false);
const order = ref<PurchaseOrder>();
const rows = ref<PurchaseOrderItem[]>([]);
const diffReason = ref<string>("");
/** 是否将剩余未收数量按短收结案：勾选后剩余生成退货单并置订单为已收货 */
const closeRemaining = ref<boolean>(false);

/** 取某明细的历史已收数量（来自 props，持久化值，不随本批输入变化） */
const originalReceivedOf = (id: number): number => items.find((item) => item.id === id)?.receivedQuantity ?? 0;

/** 某明细本批最多可收数量 = 已发数量 - 已收，避免接收供应商尚未发出的货物 */
const remainingOf = (row: PurchaseOrderItem): number => Math.max(0, row.shippedQuantity - originalReceivedOf(row.id));

/** 本批接收合计 */
const receivedTotal = computed<number>(() => rows.value.reduce((sum, row) => sum + row.receivedQuantity, 0));

/** 历史已收合计 */
const alreadyReceivedTotal = computed<number>(() =>
	rows.value.reduce((sum, row) => sum + originalReceivedOf(row.id), 0),
);

/** 订单数量合计 */
const orderTotal = computed<number>(() => rows.value.reduce((sum, row) => sum + row.quantity, 0));

/** 收完本批后仍剩余的数量：大于 0 时可继续下一批收货，或勾选结案转短收 */
const remainingAfterBatch = computed<number>(() =>
	rows.value.reduce((sum, row) => sum + row.quantity - originalReceivedOf(row.id) - row.receivedQuantity, 0),
);

/** 结案且存在剩余时，必须填写差异原因 */
const needsDiffReason = computed<boolean>(() => closeRemaining.value && remainingAfterBatch.value > 0);

/** 期望到货日展示文本 */
const expectDateText = computed<string>(() =>
	order.value === undefined ? "-" : formatDate(order.value.expectDate, "YYYY-MM-DD"),
);

/** 供应商承诺的预计到货日展示文本 */
const estimatedArrivalText = computed<string>(() => {
	const value = order.value?.estimatedArrival;

	return value === null || value === undefined ? "-" : formatDate(value, "YYYY-MM-DD");
});

/** 供应商承诺到货日晚于期望到货日时提示交付风险 */
const promiseDelayed = computed<boolean>(() => {
	const estimated = order.value?.estimatedArrival;

	if (order.value === undefined || estimated === null || estimated === undefined) return false;

	return dayjs(estimated).isAfter(dayjs(order.value.expectDate), "day");
});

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
		label: "订单数量",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "alreadyReceived",
		label: "已收",
		minWidth: 100,
		formatter: (row: PurchaseOrderItem) => <span>{originalReceivedOf(row.id)}</span>,
	},
	{
		field: COLUMN_ORDER_ITEM.KEY.RECEIVED,
		label: "本批接收",
		minWidth: 160,
		formatter: (row: PurchaseOrderItem) => (
			<ElInputNumber v-model={row.receivedQuantity} min={0} max={remainingOf(row)} precision={0} size="small" />
		),
	},
];

/**
 * 提交收货登记：本批数量为 0 到剩余可收之间的整数；结案且有剩余时必须填写原因
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (order.value === undefined) return;

	const invalid = rows.value.some(
		(row) =>
			!Number.isInteger(row.receivedQuantity) ||
			row.receivedQuantity < 0 ||
			row.receivedQuantity > remainingOf(row),
	);

	if (invalid) {
		error("本批数量必须为 0 到剩余可收数量之间的整数！");
		return;
	}

	if (receivedTotal.value === 0 && !closeRemaining.value) {
		error("请填写本批收货数量，或勾选「剩余按短收结案」！");
		return;
	}

	if (needsDiffReason.value && diffReason.value.trim() === "") {
		error("存在短收差异，请填写差异原因！");
		return;
	}

	// 本批全 0 且结案属于整单拒收结案，需二次确认避免误操作
	if (receivedTotal.value === 0) {
		try {
			await useMessageBox().confirm("本次本批数量全部为 0 且结案，剩余数量将全部生成退货单，确定提交吗？");
		} catch {
			return;
		}
	}

	const { code, message } = await receiveOrder(
		order.value.id,
		rows.value.map((row) => ({
			id: row.id,
			receivedQuantity: Number(row.receivedQuantity),
		})),
		diffReason.value,
		closeRemaining.value,
	);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<PurchaseOrder>>({
	/**
	 * 打开收货弹窗：本批数量默认等于已发未收数量，用户可改为部分收货
	 */
	open: (row?: PurchaseOrder) => {
		showDialog.value = true;
		if (row === undefined) return;

		diffReason.value = "";
		closeRemaining.value = false;
		order.value = row;
		rows.value = items
			.filter((item) => item.orderId === row.id)
			.map((item) => ({
				...item,
				// 本批默认收齐已发未收：已发 - 已收；未发货数量不进入本批收货
				receivedQuantity: Math.max(0, item.shippedQuantity - item.receivedQuantity),
			}));
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="订单收货登记" width="960px" height="620px" @submit="handleSubmit">
		<div v-if="order !== undefined" class="flex-y gap-4">
			<div class="grid-(~ cols-3) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">订单编码</span>
					<span class="font-medium">{{ order.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">供应商</span>
					<span class="font-medium">{{ order.supplierName }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">物流公司</span>
					<span class="font-medium">{{ order.carrier || "-" }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">物流单号</span>
					<span class="font-medium">{{ order.trackingNo || "-" }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">期望到货日</span>
					<span class="font-medium">{{ expectDateText }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">预计到货日</span>
					<span class="font-medium">{{ estimatedArrivalText }}</span>
				</div>
			</div>

			<ElAlert
				v-if="promiseDelayed"
				title="供应商预计到货日晚于期望到货日，请关注交付时效"
				type="warning"
				:closable="false"
				show-icon
			/>

			<Table :schema="itemSchema" :data="rows" :pagination="false" size="small" />

			<div v-if="remainingAfterBatch > 0" class="flex-center-x gap-2 text-sm">
				<ElCheckbox v-model="closeRemaining">
					剩余按短收结案（不再补货，剩余 {{ remainingAfterBatch }} 件将生成退货单）
				</ElCheckbox>
			</div>

			<div v-if="needsDiffReason" class="flex-y gap-2">
				<span class="text-sm text-gray-500">
					存在短收差异<span class="text-danger">*</span>：剩余数量将自动生成退货单
				</span>
				<ElInput
					v-model="diffReason"
					type="textarea"
					:rows="3"
					maxlength="200"
					show-word-limit
					placeholder="请填写差异原因，如：供应商少发、外包装破损部分拒收"
				/>
			</div>

			<div class="flex-center-x justify-between text-sm">
				<span class="text-gray-400">本批数量可小于剩余可收，未结案的剩余可在下次收货时继续登记</span>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">已收 / 本批 / 订单</span>
					<span class="font-semibold text-primary"
						>{{ alreadyReceivedTotal }} / {{ receivedTotal }} / {{ orderTotal }}</span
					>
				</div>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
