<script setup lang="ts">
import type { InboundProps, InboundTab } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import Detail from "./Detail.vue";
import Write from "./Write.vue";
import {
	COLUMN_INBOUND,
	COLUMN_RETURN_ORDER,
	INBOUND_TAG,
	confirmInbound,
	deleteInbound,
} from "./helpers";

const { error, success } = useMessage();
const { data, items, returnOrders, shelves, slots, goods, skus } = defineProps<InboundProps>();
const keyword = ref<string>("");
const activeKey = ref<InboundTab>("inbound");
const writeRef = ref<CommonExpose<Inbound>>();
const detailRef = ref<CommonExpose<Inbound>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 入库汇总：单据数、待入库数、本月入库数量、退货单数 */
const summary = computed(() => {
	const monthIds = new Set(
		data
			.filter(
				(row) =>
					row.state === INBOUND_INFO.STATE[1] &&
					row.inboundAt !== undefined &&
					dayjs(row.inboundAt).isSame(dayjs(), "month"),
			)
			.map((row) => row.id),
	);

	return {
		total: data.length,
		pending: data.filter((row) => row.state === INBOUND_INFO.STATE[0]).length,
		monthQuantity: items
			.filter((item) => monthIds.has(item.inboundId))
			.reduce((sum, item) => sum + item.quantity, 0),
		returnCount: returnOrders.length,
	};
});

/** 按单号、供应商、来源单号、商品名称过滤入库单 */
const filteredData = computed<Inbound[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) => {
		const names = items.filter((item) => item.inboundId === row.id).map((item) => item.name);

		return [row.code, row.supplierName ?? "", row.orderCode ?? "", ...names].some((field) =>
			field.toLowerCase().includes(text.value),
		);
	});
});

/** 按退货单号、订单编码、供应商、商品、原因过滤退货单 */
const filteredReturnOrders = computed<ReturnOrder[]>(() => {
	if (text.value === "") return returnOrders;

	return returnOrders.filter((row) =>
		[row.code, row.orderCode, row.supplierName, row.name, row.reason].some((field) =>
			field.toLowerCase().includes(text.value),
		),
	);
});

const inboundSchema: TableSchema[] = [
	{
		field: COLUMN_INBOUND.KEY.CODE,
		label: COLUMN_INBOUND.LABEL.CODE,
		minWidth: 150,
	},
	{
		field: COLUMN_INBOUND.KEY.TYPE,
		label: COLUMN_INBOUND.LABEL.TYPE,
		minWidth: 120,
	},
	{
		field: COLUMN_INBOUND.KEY.STATE,
		label: COLUMN_INBOUND.LABEL.STATE,
		minWidth: 110,
		formatter: (row: Inbound) => h(Tag, { type: INBOUND_TAG[row.state], content: row.state }),
		filterMethod: (value: InboundState, row: Inbound) => row.state === value,
		filters: Object.values(INBOUND_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_INBOUND.KEY.SOURCE,
		label: COLUMN_INBOUND.LABEL.SOURCE,
		minWidth: 220,
		formatter: (row: Inbound) => row.supplierName || row.orderCode || "-",
	},
	{
		field: COLUMN_INBOUND.KEY.LINES,
		label: COLUMN_INBOUND.LABEL.LINES,
		minWidth: 110,
		formatter: (row: Inbound) => `${lineCount(row.id)}`,
	},
	{
		field: COLUMN_INBOUND.KEY.QUANTITY,
		label: COLUMN_INBOUND.LABEL.QUANTITY,
		minWidth: 120,
		formatter: (row: Inbound) => `${totalQuantity(row.id)}`,
	},
	{
		field: COLUMN_INBOUND.KEY.OPERATOR,
		label: COLUMN_INBOUND.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_INBOUND.KEY.INBOUND_AT,
		label: COLUMN_INBOUND.LABEL.INBOUND_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Inbound) => (row.inboundAt === undefined ? "-" : formatDate(row.inboundAt)),
	},
	{
		field: COLUMN_INBOUND.KEY.CREATED_AT,
		label: COLUMN_INBOUND.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Inbound) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
];

const returnSchema: TableSchema[] = [
	{
		field: COLUMN_RETURN_ORDER.KEY.CODE,
		label: COLUMN_RETURN_ORDER.LABEL.CODE,
		minWidth: 150,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.ORDER_CODE,
		label: COLUMN_RETURN_ORDER.LABEL.ORDER_CODE,
		minWidth: 150,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.SUPPLIER,
		label: COLUMN_RETURN_ORDER.LABEL.SUPPLIER,
		minWidth: 200,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.NAME,
		label: COLUMN_RETURN_ORDER.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.SPEC,
		label: COLUMN_RETURN_ORDER.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.QUANTITY,
		label: COLUMN_RETURN_ORDER.LABEL.QUANTITY,
		minWidth: 120,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.REASON,
		label: COLUMN_RETURN_ORDER.LABEL.REASON,
		minWidth: 240,
	},
	{
		field: COLUMN_RETURN_ORDER.KEY.CREATED_AT,
		label: COLUMN_RETURN_ORDER.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: ReturnOrder) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
];

/**
 * 统计入库单的商品行数
 *
 * @param inboundId 入库单主键
 *
 * @returns 商品行数
 */
function lineCount(inboundId: number): number {
	return items.filter((item) => item.inboundId === inboundId).length;
}

/**
 * 统计入库单的入库数量
 *
 * @param inboundId 入库单主键
 *
 * @returns 数量合计
 */
function totalQuantity(inboundId: number): number {
	return items.filter((item) => item.inboundId === inboundId).reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * 确认入库：二次确认后写入库位与库存
 *
 * @param row 入库单
 *
 * @returns 无内容
 */
async function handleConfirm(row: Inbound): Promise<void> {
	try {
		await useMessageBox().confirm("确认入库后将累加对应库位数量与平台库存，确定入库吗？");
	} catch {
		return;
	}

	const { code, message } = await confirmInbound(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 删除入库单：仅待入库可删除
 *
 * @param row 入库单
 *
 * @returns 无内容
 */
async function handleDelete(row: Inbound): Promise<void> {
	try {
		await useMessageBox().confirm(`删除后不可恢复，确定删除入库单 ${row.code} 吗？`);
	} catch {
		return;
	}

	const { code, message } = await deleteInbound(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
/**
 * 导出当前筛选的入库单为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "入库单",
			sheetName: "入库单",
			columns: [
				{ header: "入库单号", key: "code", width: 22 },
				{ header: "入库类型", key: "type", width: 14 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "供应商", key: "supplierName", width: 26 },
				{ header: "来源单号", key: "orderCode", width: 22 },
				{ header: "入库时间", key: "inboundAt", width: 22 },
				{ header: "操作人", key: "operatorName", width: 14 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				type: row.type,
				state: row.state,
				supplierName: row.supplierName ?? "",
				orderCode: row.orderCode ?? "",
				inboundAt: row.inboundAt === undefined ? "" : formatDate(row.inboundAt),
				operatorName: row.operatorName,
			})),
		});

		success("导出成功！");
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:package-down" />
				<span>入库管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Input
					v-model="keyword"
					:delay="DEBOUNCE_TIME"
					placeholder="单号 / 供应商 / 商品名称"
					class="max-w-60"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.INBOUND_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">入库单数</span>
				<span class="text-2xl font-semibold">{{ summary.total }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">待入库单数</span>
				<span class="text-2xl font-semibold text-warning">{{ summary.pending }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">本月入库数量</span>
				<span class="text-2xl font-semibold text-primary">{{ summary.monthQuantity }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">退货单数</span>
				<span class="text-2xl font-semibold text-danger">{{ summary.returnCount }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white px-5 py-4">
			<ElTabs v-model="activeKey" type="border-card">
				<ElTabPane name="inbound">
					<template #label>
						<span class="flex-center-x gap-1">
							<span>入库单</span>
							<Tag size="small" type="info" :content="filteredData.length" round />
						</span>
					</template>

					<Table :schema="inboundSchema" :data="filteredData" :operation-width="360">
						<template #operation="{ row }">
							<Button
								type="success"
								:label="BUTTON_ATTR.DETAIL.TEXT"
								:icon="BUTTON_ATTR.DETAIL.ICON"
								@click="detailRef?.open(row as Inbound)"
							/>
							<template v-if="row.state === INBOUND_INFO.STATE[0]">
								<Button
									type="primary"
									v-perm="PERMISSION_CODE.INBOUND_CONFIRM"
									label="确认入库"
									icon="mdi:package-check"
									@click="handleConfirm(row as Inbound)"
								/>
								<Button
									type="warning"
									v-perm="PERMISSION_CODE.INBOUND_ADD"
									:label="BUTTON_ATTR.EDIT.TEXT"
									:icon="BUTTON_ATTR.EDIT.ICON"
									@click="writeRef?.open(row as Inbound)"
								/>
								<Button
									type="danger"
									v-perm="PERMISSION_CODE.INBOUND_ADD"
									label="删除"
									icon="mdi:trash-can-outline"
									@click="handleDelete(row as Inbound)"
								/>
							</template>
						</template>
					</Table>
				</ElTabPane>

				<ElTabPane name="returnOrder">
					<template #label>
						<span class="flex-center-x gap-1">
							<span>退货单</span>
							<Tag size="small" type="info" :content="filteredReturnOrders.length" round />
						</span>
					</template>

					<Table :schema="returnSchema" :data="filteredReturnOrders" />
				</ElTabPane>
			</ElTabs>
		</section>
	</div>

	<Write ref="writeRef" :shelves="shelves" :slots="slots" :goods="goods" :skus="skus" />
	<Detail ref="detailRef" :items="items" />
</template>
