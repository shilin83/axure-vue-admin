<script setup lang="tsx">
import { confirmReturnOrder } from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const order = ref<ReturnOrder>();
/** 退货物流：仅到货退回需要填写，短收差异货物未入库无需物流 */
const model = reactive({ carrier: "", trackingNo: "" });

/** 是否到货退回：实物退回需生成报损出库单并扣减库存 */
const isArrival = computed<boolean>(() => order.value?.source === RETURN_INFO.SOURCE[1]);

/**
 * 提交确认：到货退回校验物流后生成报损出库单并扣减库存，短收差异仅更新单据
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (order.value === undefined) return;

	if (isArrival.value && (model.carrier.trim() === "" || model.trackingNo.trim() === "")) {
		error("请填写退货物流公司与运单号！");
		return;
	}

	const { code, message } = await confirmReturnOrder(
		order.value.id,
		isArrival.value ? { carrier: model.carrier, trackingNo: model.trackingNo } : undefined,
	);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(showDialog, (open) => {
	if (!open) Object.assign(model, { carrier: "", trackingNo: "" });
});

defineExpose<CommonExpose<ReturnOrder>>({
	/**
	 * 打开确认退货弹窗
	 */
	open: (row?: ReturnOrder) => {
		showDialog.value = true;
		if (row !== undefined) order.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="确认退货" width="520px" @submit="handleSubmit">
		<div v-if="order !== undefined" class="flex-y gap-4">
			<div class="grid-(~ cols-2) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">退货单号</span>
					<span class="font-medium">{{ order.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">退货来源</span>
					<span class="font-medium">{{ order.source }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">商品</span>
					<span class="font-medium">{{ order.name }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">退货数量</span>
					<span class="font-semibold text-danger">{{ order.quantity }} {{ order.unit }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">退货金额</span>
					<span class="font-semibold">{{ formatMoney(order.amount ?? 0) }}</span>
				</div>
			</div>

			<ElAlert
				v-if="isArrival"
				title="到货退回将生成报损出库单并扣减库存与库位，同时按退货金额红字冲销来源订单应付，请填写退货物流凭证"
				type="warning"
				:closable="false"
				show-icon
			/>
			<ElAlert v-else title="短收差异货物未入库，确认仅更新单据，不扣减库存" type="info" :closable="false" show-icon />

			<template v-if="isArrival">
				<div class="flex-y gap-1">
					<span class="text-sm text-gray-500">退货物流公司<span class="text-danger">*</span></span>
					<ElInput v-model="model.carrier" placeholder="如：顺丰速运" />
				</div>
				<div class="flex-y gap-1">
					<span class="text-sm text-gray-500">退货运单号<span class="text-danger">*</span></span>
					<ElInput v-model="model.trackingNo" placeholder="如：SF1234567890" />
				</div>
			</template>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
