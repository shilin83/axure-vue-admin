<script setup lang="ts">
import type { OrderReorderProps } from "./types";

import { reorderRejectedOrder } from "./helpers";

const { error, success } = useMessage();
const { suppliers } = defineProps<OrderReorderProps>();
const showDialog = ref<boolean>(false);
const order = ref<PurchaseOrder>();
const supplierId = ref<number>(0);

/** 可选供应商：仅「合作」状态可承接重新下单 */
const supplierOptions = computed(() =>
	suppliers
		.filter((supplier) => supplier.state === SUPPLIER_INFO.STATE[1])
		.map((supplier) => ({ id: supplier.id, label: supplier.name, value: supplier.id })),
);

/**
 * 提交重新下单：需选择目标供应商，确认后按原订单明细生成新订单
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (order.value === undefined) return;

	if (supplierId.value === 0) {
		error("请选择重新下单的供应商！");
		return;
	}

	try {
		await useMessageBox().confirm("将按原订单明细与单价重新生成一张采购订单，确定提交吗？");
	} catch {
		return;
	}

	const { code, message } = await reorderRejectedOrder(order.value.id, supplierId.value);

	if (code === HTTP_CODE.CREATED) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<PurchaseOrder>>({
	/**
	 * 打开重新下单弹窗：默认沿用原订单供应商，若该供应商已非合作状态则需重新选择
	 */
	open: (row?: PurchaseOrder) => {
		showDialog.value = true;
		if (row === undefined) return;

		order.value = row;
		supplierId.value = supplierOptions.value.some((item) => item.value === row.supplierId) ? row.supplierId : 0;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="订单重新下单" width="560px" @submit="handleSubmit">
		<div v-if="order !== undefined" class="flex-y gap-4">
			<div class="flex-y gap-2 rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">原订单编码</span>
					<span class="font-medium">{{ order.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">来源申请</span>
					<span class="font-medium">{{ order.requisitionCode || "-" }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">原供应商</span>
					<span class="font-medium">{{ order.supplierName }}</span>
				</div>
				<div class="flex-y gap-1">
					<span class="text-gray-400">拒绝原因</span>
					<span class="text-danger">{{ order.rejectReason || "-" }}</span>
				</div>
			</div>

			<div class="flex-y gap-2">
				<span class="text-sm text-gray-500">重新下单供应商<span class="text-danger">*</span></span>
				<Select v-model="supplierId" :options="supplierOptions" placeholder="请选择「合作」状态的供应商" />
				<span class="text-xs text-gray-400">新订单为「待确认」状态，原订单保留拒绝记录用于履约统计</span>
			</div>

			<div class="flex-center-x justify-between text-sm">
				<span class="text-gray-400">订单金额</span>
				<span class="font-semibold text-primary">¥{{ order.totalAmount.toFixed(2) }}</span>
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
			<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
		</template>
	</Dialog>
</template>
