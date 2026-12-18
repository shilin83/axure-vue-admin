<script setup lang="tsx">
import type { ShipProps } from "./types";

import { COLUMN_MY_ORDERS, fetchOrderItems, shipOrder } from "./helpers";

/** 发货行：订单明细 + 本批发货数量 */
type ShipRow = PurchaseOrderItem & { batch: number };

const { error, success } = useMessage();
const { supplierId } = defineProps<ShipProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const order = ref<PurchaseOrder>();
/** 本批发货行：默认发齐各明细剩余可发数量，可下调做部分发货 */
const rows = ref<ShipRow[]>([]);
const model = reactive({
	carrier: "",
	trackingNo: "",
	estimatedArrival: dayjs().add(3, "day").toDate(),
});

const rules = {
	carrier: required("请填写物流公司"),
	trackingNo: required("请填写运单号"),
	estimatedArrival: required("请选择预计到货日"),
};

/** 某明细本批最多可发数量 = 订单数量 - 累计已发 */
const remainingOf = (row: ShipRow): number => row.quantity - row.shippedQuantity;

const itemSchema: TableSchema[] = [
	{ field: "name", label: "商品名称", minWidth: 220 },
	{ field: "spec", label: "规格", minWidth: 160 },
	{ field: "unit", label: "单位", minWidth: 80 },
	{ field: "quantity", label: "订单数量", minWidth: 100 },
	{ field: "shippedQuantity", label: "已发", minWidth: 90 },
	{
		field: "batch",
		label: "本批发货",
		minWidth: 150,
		formatter: (row: ShipRow) => (
			<ElInputNumber v-model={row.batch} min={0} max={remainingOf(row)} precision={0} size="small" />
		),
	},
];

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_MY_ORDERS.KEY.CARRIER,
		label: COLUMN_MY_ORDERS.LABEL.CARRIER,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.TRACKING_NO,
		label: COLUMN_MY_ORDERS.LABEL.TRACKING_NO,
		component: COMPONENT_NAME.INPUT,
	},
	{
		field: COLUMN_MY_ORDERS.KEY.ESTIMATED_ARRIVAL,
		label: COLUMN_MY_ORDERS.LABEL.ESTIMATED_ARRIVAL,
		customRender: () => (
			<ElDatePicker
				v-model={model.estimatedArrival}
				type="date"
				placeholder="请选择预计到货日"
				disabledDate={(date: Date) => dayjs(date).isBefore(dayjs(), "day")}
				class="w-full"
			/>
		),
	},
]);

/**
 * 提交发货：逐行校验本批数量，生成发货批次并累加已发；全部发齐置已发货，否则部分发货
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined || order.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const invalid = rows.value.some(
		(row) => !Number.isInteger(row.batch) || row.batch < 0 || row.batch > remainingOf(row),
	);

	if (invalid) {
		error("本批数量必须为 0 到剩余可发数量之间的整数！");
		return;
	}

	if (!rows.value.some((row) => row.batch > 0)) {
		error("请填写本批发货数量！");
		return;
	}

	const { code, message } = await shipOrder(
		order.value.id,
		supplierId,
		{
			carrier: model.carrier,
			trackingNo: model.trackingNo,
			estimatedArrival: model.estimatedArrival,
		},
		rows.value.map((row) => ({ id: row.id, quantity: Number(row.batch) })),
	);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(showDialog, (open) => {
	if (!open) {
		formRef.value?.clearValidate();
		Object.assign(model, {
			carrier: "",
			trackingNo: "",
			estimatedArrival: dayjs().add(3, "day").toDate(),
		});
	}
});

defineExpose<CommonExpose<PurchaseOrder>>({
	/**
	 * 打开发货弹窗：加载订单明细，本批数量默认等于剩余可发数量
	 */
	open: async (row?: PurchaseOrder) => {
		showDialog.value = true;
		if (row === undefined) return;

		order.value = row;
		const details = await fetchOrderItems(row.id);
		rows.value = details.map((item) => ({ ...item, batch: item.quantity - item.shippedQuantity }));
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="订单发货" width="900px" height="620px" @submit="handleSubmit">
		<div v-if="order !== undefined" class="flex-y gap-4">
			<div class="grid-(~ cols-2) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">订单编码</span>
					<span class="font-medium">{{ order.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">期望到货日</span>
					<span class="font-medium">{{ formatDate(order.expectDate, "YYYY-MM-DD") }}</span>
				</div>
			</div>

			<ElAlert
				title="支持分批发货：本批数量可小于剩余可发，未发齐时订单为「部分发货」，可再次发货"
				type="info"
				:closable="false"
				show-icon
			/>

			<Table :schema="itemSchema" :data="rows" :pagination="false" size="small" />

			<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="110px" />
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
