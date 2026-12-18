<script setup lang="tsx">
import type { ReturnProps } from "./types";

import { COLUMN_RETURN, RETURN_TAG, closeReturnOrder, payableOffsetText } from "./helpers";

import Confirm from "./Confirm.vue";
import Write from "./Write.vue";

const { error, success } = useMessage();
const { data, orders, stockIns } = defineProps<ReturnProps>();
const keyword = ref<string>("");
const state = ref<string>("");
const writeRef = ref();
const confirmRef = ref();

/** 处理状态筛选项 */
const stateOptions = computed(() =>
	RETURN_INFO.STATE.map((item) => ({ id: item, label: item, value: item })),
);

const schema: TableSchema[] = [
	{
		field: COLUMN_RETURN.KEY.CODE,
		label: COLUMN_RETURN.LABEL.CODE,
		minWidth: 160,
	},
	{
		field: COLUMN_RETURN.KEY.ORDER,
		label: COLUMN_RETURN.LABEL.ORDER,
		minWidth: 160,
	},
	{
		field: COLUMN_RETURN.KEY.SUPPLIER,
		label: COLUMN_RETURN.LABEL.SUPPLIER,
		minWidth: 200,
	},
	{
		field: COLUMN_RETURN.KEY.NAME,
		label: COLUMN_RETURN.LABEL.NAME,
		minWidth: 220,
	},
	{
		field: COLUMN_RETURN.KEY.SPEC,
		label: COLUMN_RETURN.LABEL.SPEC,
		minWidth: 180,
	},
	{
		field: COLUMN_RETURN.KEY.QUANTITY,
		label: COLUMN_RETURN.LABEL.QUANTITY,
		minWidth: 110,
		formatter: (row: ReturnOrder) => <span class="font-semibold text-danger">{row.quantity}</span>,
	},
	{
		field: COLUMN_RETURN.KEY.AMOUNT,
		label: COLUMN_RETURN.LABEL.AMOUNT,
		minWidth: 130,
		formatter: (row: ReturnOrder) => <span class="font-semibold">{formatMoney(row.amount ?? 0)}</span>,
	},
	{
		field: COLUMN_RETURN.KEY.OFFSET,
		label: COLUMN_RETURN.LABEL.OFFSET,
		minWidth: 230,
		formatter: (row: ReturnOrder) => (
			<span class={row.offsetAmount ? "font-medium text-success" : "text-gray-400"}>{payableOffsetText(row)}</span>
		),
	},
	{
		field: COLUMN_RETURN.KEY.SOURCE,
		label: COLUMN_RETURN.LABEL.SOURCE,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_RETURN.KEY.REASON,
		label: COLUMN_RETURN.LABEL.REASON,
		minWidth: 240,
	},
	{
		field: COLUMN_RETURN.KEY.STATE,
		label: COLUMN_RETURN.LABEL.STATE,
		minWidth: 120,
		formatter: (row: ReturnOrder) => <Tag type={RETURN_TAG[row.state]} content={row.state} />,
	},
	{
		field: COLUMN_RETURN.KEY.CREATED_AT,
		label: COLUMN_RETURN.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: ReturnOrder) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
	{
		field: COLUMN_RETURN.KEY.HANDLER,
		label: COLUMN_RETURN.LABEL.HANDLER,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: ReturnOrder) => row.handlerName ?? "-",
	},
];

/** 按单号、来源订单、供应商、商品与关键字、处理状态过滤 */
const filteredData = computed(() => {
	const text = keyword.value.trim().toLowerCase();

	return data.filter((row) => {
		if (state.value !== "" && row.state !== state.value) return false;
		if (text === "") return true;

		return [row.code, row.orderCode, row.supplierName, row.name, row.spec].some((field) =>
			field.toLowerCase().includes(text),
		);
	});
});

/**
 * 确认退货：打开确认弹窗，到货退回需填写退货物流，短收差异直接确认
 *
 * @param row 退货单
 *
 * @returns 无内容
 */
function handleConfirm(row: ReturnOrder): void {
	confirmRef.value?.open(row);
}

/**
 * 关闭退货单：填写关闭说明后置为已关闭
 *
 * @param row 退货单
 *
 * @returns 无内容
 */
async function handleClose(row: ReturnOrder): Promise<void> {
	let remark = "";

	try {
		const { value } = await useMessageBox().prompt("请填写关闭说明，如：供应商已补发、让步接收", "关闭退货单");

		remark = value ?? "";
	} catch {
		return;
	}

	const { code, message } = await closeReturnOrder(row.id, remark);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
/**
 * 导出当前筛选的退货单为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "退货管理",
			sheetName: "退货管理",
			columns: [
				{ header: "退货单号", key: "code", width: 22 },
				{ header: "来源订单", key: "orderCode", width: 22 },
				{ header: "供应商", key: "supplierName", width: 30 },
				{ header: "商品名称", key: "name", width: 30 },
				{ header: "规格", key: "spec", width: 20 },
				{ header: "退货数量", key: "quantity", width: 12 },
				{ header: "差异原因", key: "reason", width: 24 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "生成时间", key: "createdAt", width: 22 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				orderCode: row.orderCode,
				supplierName: row.supplierName,
				name: row.name,
				spec: row.spec,
				quantity: row.quantity,
				reason: row.reason,
				state: row.state,
				createdAt: row.createdAt === undefined ? "" : formatDate(row.createdAt),
			})),
		});
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="m-5 rounded-lg bg-white p-5">
		<div class="flex-center-x mb-5 justify-between">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:package-variant-remove" />
				<span>退货管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.RETURN_HANDLE"
					label="新增退货"
					icon="mdi:plus"
					@click="writeRef?.open()"
				/>
				<Select v-model="state" :options="stateOptions" placeholder="全部状态" class="w-40" />
				<Input
					v-model="keyword"
					:delay="DEBOUNCE_TIME"
					placeholder="退货单号 / 来源订单 / 供应商 / 商品"
					class="max-w-70"
				/>
			</div>
		</div>

		<Table :schema="schema" :data="filteredData" :operation-width="260">
			<template #operation="{ row }">
				<Button
					v-if="row.state === RETURN_INFO.STATE[0]"
					type="primary"
					v-perm="PERMISSION_CODE.RETURN_HANDLE"
					label="确认退货"
					icon="mdi:check"
					@click="handleConfirm(row as ReturnOrder)"
				/>
				<!-- 仅短收差异可关闭：到货退回必须确认，关闭会绕过报损出库与应付冲销 -->
				<Button
					v-if="row.state === RETURN_INFO.STATE[0] && row.source === RETURN_INFO.SOURCE[0]"
					type="warning"
					v-perm="PERMISSION_CODE.RETURN_HANDLE"
					label="关闭"
					icon="mdi:close"
					@click="handleClose(row as ReturnOrder)"
				/>
				<span
					v-if="row.state === RETURN_INFO.STATE[0] && row.source === RETURN_INFO.SOURCE[1]"
					class="text-sm text-gray-400"
				>
					确认后退回并冲销应付
				</span>
				<span v-if="row.state === RETURN_INFO.STATE[2]" class="text-sm text-gray-400">
					{{ row.handledAt === undefined ? "已关闭" : formatDate(row.handledAt) }}
				</span>
			</template>
		</Table>

		<Write ref="writeRef" :data="data" :orders="orders" :stockIns="stockIns" />
		<Confirm ref="confirmRef" />
	</div>
</template>
