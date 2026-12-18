<script setup lang="tsx">
import type { SalesReturnProps } from "./types";

import Confirm from "./Confirm.vue";
import Write from "./Write.vue";
import { COLUMN_SALES_RETURN, deleteSalesReturn, receivableOffsetText, refundText } from "./helpers";
import Tag from "@/components/Tag/Tag.vue";

const { data, items, orders, slots, receivables } = defineProps<SalesReturnProps>();
const { error, success } = useMessage();
const keyword = ref<string>("");
const state = ref<string>("");
const writeRef = ref<CommonExpose<SalesReturn>>();
const confirmRef = ref<CommonExpose<SalesReturn>>();

/** 状态筛选项 */
const stateOptions = computed(() => SALES_RETURN_INFO.STATE.map((item) => ({ id: item, label: item, value: item })));

/** 汇总：退货单数、待确认数、已退货金额、需线下退款金额 */
const summary = computed(() => ({
	total: data.length,
	pending: data.filter((row) => row.state === SALES_RETURN_INFO.STATE[0]).length,
	amount: roundAmount(
		data.filter((row) => row.state === SALES_RETURN_INFO.STATE[1]).reduce((sum, row) => sum + row.amount, 0),
	),
	refund: roundAmount(data.reduce((sum, row) => sum + (row.refundAmount ?? 0), 0)),
}));

const schema: TableSchema[] = [
	{
		field: COLUMN_SALES_RETURN.KEY.CODE,
		label: COLUMN_SALES_RETURN.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_SALES_RETURN.KEY.ORDER,
		label: COLUMN_SALES_RETURN.LABEL.ORDER,
		minWidth: 160,
	},
	{
		field: COLUMN_SALES_RETURN.KEY.CUSTOMER,
		label: COLUMN_SALES_RETURN.LABEL.CUSTOMER,
		minWidth: 180,
	},
	{
		field: COLUMN_SALES_RETURN.KEY.AMOUNT,
		label: COLUMN_SALES_RETURN.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: SalesReturn) => <span class="font-semibold">{formatMoney(row.amount)}</span>,
	},
	{
		field: COLUMN_SALES_RETURN.KEY.OFFSET,
		label: COLUMN_SALES_RETURN.LABEL.OFFSET,
		minWidth: 220,
		formatter: (row: SalesReturn) => (
			<span class={row.offsetAmount ? "text-success font-medium" : "text-gray-400"}>{receivableOffsetText(row)}</span>
		),
	},
	{
		field: COLUMN_SALES_RETURN.KEY.REFUND,
		label: COLUMN_SALES_RETURN.LABEL.REFUND,
		minWidth: 170,
		formatter: (row: SalesReturn) => (
			<span class={row.needOfflineRefund ? "text-danger font-medium" : "text-gray-400"}>{refundText(row)}</span>
		),
	},
	{
		field: COLUMN_SALES_RETURN.KEY.STATE,
		label: COLUMN_SALES_RETURN.LABEL.STATE,
		minWidth: 110,
		formatter: (row: SalesReturn) => <Tag type={SALES_RETURN_STATE_TAG[row.state]} content={row.state} />,
	},
	{
		field: COLUMN_SALES_RETURN.KEY.REASON,
		label: COLUMN_SALES_RETURN.LABEL.REASON,
		minWidth: 240,
	},
	{
		field: COLUMN_SALES_RETURN.KEY.CREATED_AT,
		label: COLUMN_SALES_RETURN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: SalesReturn) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
	{
		field: COLUMN_SALES_RETURN.KEY.HANDLER,
		label: COLUMN_SALES_RETURN.LABEL.HANDLER,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: SalesReturn) => row.handlerName ?? "-",
	},
];

/** 按单号、来源订单、客户、原因关键字与状态过滤 */
const filtered = computed<SalesReturn[]>(() => {
	const text = keyword.value.trim().toLowerCase();

	return data.filter((row) => {
		if (state.value !== "" && row.state !== state.value) return false;
		if (text === "") return true;

		return [row.code, row.orderCode, row.customerName, row.reason].some((field) => field.toLowerCase().includes(text));
	});
});

/**
 * 确认退货：打开确认弹窗，预览回库与应收冲减结果
 *
 * @param row 退货单
 *
 * @returns 无内容
 */
function handleConfirm(row: SalesReturn): void {
	confirmRef.value?.open(row);
}

/**
 * 删除待确认退货单：删除后释放该单占用的可退额度
 *
 * 仅待确认单据可删；已退货单已回库并冲减应收，需走反向业务而不是删除。
 *
 * @param row 退货单
 *
 * @returns 无内容
 */
async function handleDelete(row: SalesReturn): Promise<void> {
	try {
		await useMessageBox().confirm(`删除后不可恢复，确定删除退货单 ${row.code} 吗？该单占用的可退额度将释放。`);
	} catch {
		return;
	}

	const { code, message } = await deleteSalesReturn(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
</script>

<template>
	<div class="flex-y m-5 gap-5">
		<div class="grid grid-cols-4 gap-5">
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">退货单数</div>
				<div class="text-24px mt-1 font-semibold">{{ summary.total }}</div>
			</div>
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">待确认</div>
				<div class="text-24px text-warning mt-1 font-semibold">{{ summary.pending }}</div>
			</div>
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">已退货金额</div>
				<div class="text-24px text-success mt-1 font-semibold">¥ {{ summary.amount.toFixed(2) }}</div>
			</div>
			<div class="rounded bg-white p-5 shadow-sm">
				<div class="text-13px text-gray-500">需线下退款</div>
				<div class="text-24px text-danger mt-1 font-semibold">¥ {{ summary.refund.toFixed(2) }}</div>
			</div>
		</div>
	</div>

	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<div class="flex-center-x gap-2">
				<Button
					v-perm="PERMISSION_CODE.SALES_RETURN_ADD"
					type="primary"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
				<Select v-model="state" :options="stateOptions" placeholder="全部状态" class="w-25!" />
			</div>
			<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="搜索退货单号 / 来源订单 / 客户" class="w-70" />
		</div>

		<Table :schema="schema" :data="filtered" :operation-width="170">
			<template #operation="{ row }">
				<Button
					v-if="row.state === SALES_RETURN_INFO.STATE[0]"
					v-perm="PERMISSION_CODE.SALES_RETURN_CONFIRM"
					type="primary"
					text
					label="确认退货"
					@click="handleConfirm(row as SalesReturn)"
				/>
				<Button
					v-if="row.state === SALES_RETURN_INFO.STATE[0]"
					v-perm="PERMISSION_CODE.SALES_RETURN_DELETE"
					type="danger"
					text
					:label="BUTTON_ATTR.DELETE.TEXT"
					@click="handleDelete(row as SalesReturn)"
				/>
				<span v-if="row.state !== SALES_RETURN_INFO.STATE[0]" class="text-sm text-gray-400">
					{{ row.handledAt === undefined ? "-" : formatDate(row.handledAt) }}
				</span>
			</template>
		</Table>
	</div>

	<Write ref="writeRef" :orders="orders" :returns="data" :items="items" :slots="slots" />
	<Confirm ref="confirmRef" :items="items" :receivables="receivables" />
</template>
