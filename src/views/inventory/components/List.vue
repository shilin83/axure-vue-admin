<script setup lang="tsx">
import type { InventoryProps } from "./types";

import Detail from "./Detail.vue";
import Freeze from "./Freeze.vue";
import Safety from "./Safety.vue";
import { COLUMN_INVENTORY, isStockWarning } from "./helpers";

const { inventories, slots, stockIns, inbounds } = defineProps<InventoryProps>();
const keyword = ref<string>("");
const warningOnly = ref<string>("all");
const writeRef = ref<CommonExpose<Inventory>>();
const detailRef = ref<CommonExpose<Inventory>>();
const freezeRef = ref<CommonExpose<Inventory>>();

/** 预警筛选选项 */
const WARNING_OPTIONS: SelectOption[] = [
	{ value: "all", label: "全部库存" },
	{ value: "warning", label: "仅看预警" },
];

/**
 * 汇总某个 SKU 的全部库位编码
 *
 * @param skuId SKU 主键
 *
 * @returns 库位编码字符串，无摆放时返回 -
 */
function slotCodes(skuId: number): string {
	const codes = slots.filter((item) => item.skuId === skuId).map((item) => item.code);

	return codes.length === 0 ? "-" : codes.join("、");
}

/**
 * 统计某个 SKU 的未上架数量
 *
 * 库存恒等式：当前库存 = Σ 库位数量 + 未上架数量。未上架是已入账但尚未分配库位的部分，
 * 既不能直接出库，也需要在货架管理中补上架。
 *
 * @param row 库存台账行
 *
 * @returns 未上架数量（不为负）
 */
function unplacedOf(row: Inventory): number {
	const placed = slots.filter((item) => item.skuId === row.skuId).reduce((sum, item) => sum + item.quantity, 0);

	return Math.max(0, row.quantity - placed);
}

/** 已入库的入库单主键集合：待入库批次尚未计入库存，不参与效期统计 */
const stockedInboundIds = computed<Set<number>>(
	() =>
		new Set(
			inbounds.filter((item) => item.state === INBOUND_INFO.STATE[1]).map((item) => item.id),
		),
);

/**
 * 取某个 SKU 已入库批次中的最近到期日
 *
 * @param skuId SKU 主键
 *
 * @returns 最近到期日，无批次时返回 undefined
 */
function nearestExpiryOf(skuId: number): Optional<Date> {
	const times = stockIns
		.filter((item) => item.skuId === skuId && stockedInboundIds.value.has(item.inboundId))
		.map((item) => item.expiryDate)
		.filter((item): item is Date => item !== undefined)
		.map((item) => item.getTime());

	return times.length === 0 ? undefined : new Date(Math.min(...times));
}

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 库存统计：在库 SKU、当前库存、可用库存、冻结数量、预占数量、累计入库、累计出库、预警 SKU */
const summary = computed(() => ({
	skuCount: inventories.length,
	quantity: inventories.reduce((sum, row) => sum + row.quantity, 0),
	available: inventories.reduce((sum, row) => sum + availableQuantity(row), 0),
	frozen: inventories.reduce((sum, row) => sum + (row.frozenQuantity ?? 0), 0),
	reserved: inventories.reduce((sum, row) => sum + (row.reservedQuantity ?? 0), 0),
	inbound: inventories.reduce((sum, row) => sum + row.totalInbound, 0),
	outbound: inventories.reduce((sum, row) => sum + row.totalOutbound, 0),
	warning: inventories.filter((row) => isStockWarning(row)).length,
}));

/** 按关键字与预警状态过滤库存台账 */
const filteredInventories = computed<Inventory[]>(() => {
	const rows = warningOnly.value === "warning" ? inventories.filter((row) => isStockWarning(row)) : inventories;

	if (text.value === "") return rows;

	return rows.filter((row) =>
		[row.name, row.spec].some((field) => field.toLowerCase().includes(text.value)),
	);
});

const schema: TableSchema[] = [
	{
		field: COLUMN_INVENTORY.KEY.NAME,
		label: COLUMN_INVENTORY.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INVENTORY.KEY.SPEC,
		label: COLUMN_INVENTORY.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INVENTORY.KEY.UNIT,
		label: COLUMN_INVENTORY.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_INVENTORY.KEY.QUANTITY,
		label: COLUMN_INVENTORY.LABEL.QUANTITY,
		minWidth: 120,
	},
	{
		field: COLUMN_INVENTORY.KEY.AVAILABLE,
		label: COLUMN_INVENTORY.LABEL.AVAILABLE,
		minWidth: 110,
		formatter: (row: Inventory) => String(availableQuantity(row)),
	},
	{
		field: COLUMN_INVENTORY.KEY.FROZEN,
		label: COLUMN_INVENTORY.LABEL.FROZEN,
		minWidth: 110,
		formatter: (row: Inventory) =>
			row.frozenQuantity > 0 ? <Tag type="warning" content={String(row.frozenQuantity)} /> : "0",
	},
	{
		field: COLUMN_INVENTORY.KEY.RESERVED,
		label: COLUMN_INVENTORY.LABEL.RESERVED,
		minWidth: 110,
		// 预占由销售订单「已确认」写入，代表已承诺给客户、但尚未出库的数量
		formatter: (row: Inventory) =>
			row.reservedQuantity > 0 ? <Tag type="primary" content={String(row.reservedQuantity)} /> : "0",
	},
	{
		field: COLUMN_INVENTORY.KEY.UNPLACED,
		label: COLUMN_INVENTORY.LABEL.UNPLACED,
		minWidth: 110,
		formatter: (row: Inventory) => String(unplacedOf(row)),
	},
	{
		field: COLUMN_INVENTORY.KEY.EXPIRY,
		label: COLUMN_INVENTORY.LABEL.EXPIRY,
		minWidth: 150,
		formatter: (row: Inventory) => {
			const expiry = nearestExpiryOf(row.skuId);

			if (expiry === undefined) return "-";

			return (
				<div class="flex-center-x gap-1">
					<span>{formatDate(expiry, "YYYY-MM-DD")}</span>
					{isExpiringSoon(expiry) ? <Tag type="danger" content="临期" /> : null}
				</div>
			);
		},
	},
	{
		field: COLUMN_INVENTORY.KEY.SAFETY_STOCK,
		label: COLUMN_INVENTORY.LABEL.SAFETY_STOCK,
		minWidth: 110,
	},
	{
		field: COLUMN_INVENTORY.KEY.STATE,
		label: COLUMN_INVENTORY.LABEL.STATE,
		minWidth: 110,
		formatter: (row: Inventory) =>
			isStockWarning(row) ? <Tag type="danger" content="预警" /> : <Tag type="success" content="正常" />,
	},
	{
		field: COLUMN_INVENTORY.KEY.TOTAL_INBOUND,
		label: COLUMN_INVENTORY.LABEL.TOTAL_INBOUND,
		minWidth: 120,
	},
	{
		field: COLUMN_INVENTORY.KEY.TOTAL_OUTBOUND,
		label: COLUMN_INVENTORY.LABEL.TOTAL_OUTBOUND,
		minWidth: 120,
	},
	{
		field: COLUMN_INVENTORY.KEY.SLOTS,
		label: COLUMN_INVENTORY.LABEL.SLOTS,
		minWidth: 160,
		formatter: (row: Inventory) => slotCodes(row.skuId),
	},
	{
		field: COLUMN_INVENTORY.KEY.UPDATED_AT,
		label: COLUMN_INVENTORY.LABEL.UPDATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Inventory) => (row.updatedAt === undefined ? "-" : formatDate(row.updatedAt)),
	},
];
/**
 * 导出当前筛选的库存台账为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "库存台账",
			sheetName: "库存台账",
			columns: [
				{ header: "商品名称", key: "name", width: 30 },
				{ header: "规格", key: "spec", width: 22 },
				{ header: "当前库存", key: "quantity", width: 12 },
				{ header: "可用库存", key: "available", width: 12 },
				{ header: "冻结数量", key: "frozen", width: 12 },
				{ header: "预占数量", key: "reserved", width: 12 },
				{ header: "未上架", key: "unplaced", width: 12 },
				{ header: "安全库存", key: "safetyStock", width: 12 },
				{ header: "库存水位", key: "level", width: 12 },
			],
			rows: filteredInventories.value.map((row) => ({
				name: row.name,
				spec: row.spec,
				quantity: row.quantity,
				available: availableQuantity(row),
				frozen: row.frozenQuantity ?? 0,
				reserved: row.reservedQuantity ?? 0,
				unplaced: unplacedOf(row),
				safetyStock: row.safetyStock,
				level: row.quantity <= row.safetyStock ? "预警" : "正常",
			})),
		});
	} catch {
		useMessage().error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:warehouse" />
				<span>库存管理</span>
			</div>

			<div class="flex-center-x gap-3">
				<Select v-model="warningOnly" :options="WARNING_OPTIONS" :clearable="false" class="w-32" />

				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="商品名称 / 规格" class="max-w-70" />
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
			</div>
		</section>

		<section class="grid-(~ cols-8) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">在库 SKU</span>
				<span class="text-2xl font-semibold">{{ summary.skuCount }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">当前库存</span>
				<span class="text-2xl font-semibold text-primary">{{ summary.quantity }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">可用库存</span>
				<span class="text-2xl font-semibold text-success">{{ summary.available }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">冻结数量</span>
				<span class="text-2xl font-semibold text-warning">{{ summary.frozen }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">预占数量</span>
				<span class="text-2xl font-semibold text-primary">{{ summary.reserved }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">累计入库</span>
				<span class="text-2xl font-semibold">{{ summary.inbound }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">累计出库</span>
				<span class="text-2xl font-semibold text-danger">{{ summary.outbound }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">预警 SKU</span>
				<span class="text-2xl font-semibold text-warning">{{ summary.warning }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white p-5">
			<Table :schema="schema" :data="filteredInventories" :operation-width="380">
				<template #operation="{ row }">
					<Button
						type="success"
						v-perm="PERMISSION_CODE.INVENTORY"
						label="库存明细"
						icon="mdi:database-search"
						@click="detailRef?.open(row as Inventory)"
					/>
					<Button
						type="primary"
						v-perm="PERMISSION_CODE.INVENTORY"
						label="设置安全库存"
						icon="mdi:shield-alert-outline"
						@click="writeRef?.open(row as Inventory)"
					/>
					<Button
						type="warning"
						v-perm="PERMISSION_CODE.INVENTORY_FREEZE"
						label="冻结/解冻"
						icon="mdi:snowflake"
						@click="freezeRef?.open(row as Inventory)"
					/>
				</template>
			</Table>
		</section>

		<Safety :ref="COMPONENT_REF.WRITE" />
		<Freeze ref="freezeRef" />
		<Detail :ref="COMPONENT_REF.DETAIL" />
	</div>
</template>
