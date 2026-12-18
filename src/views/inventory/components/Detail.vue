<script setup lang="ts">
import type { ShelfSlotLine, StockBatchLine, StockFlowLine } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import { fetchShelfSlots, fetchSkuBatches, fetchStockFlow } from "./helpers";

const { error } = useMessage();
const showDialog = ref<boolean>(false);
const loading = ref<boolean>(false);
const activeTab = ref<string>("shelf");
const skuId = ref<number>(0);
const name = ref<string>("");
const slots = ref<ShelfSlotLine[]>([]);
const flows = ref<StockFlowLine[]>([]);
const batches = ref<StockBatchLine[]>([]);

/** 在架库位数量合计，与库存台账的当前库存互为校验 */
const slotTotal = computed<number>(() => slots.value.reduce((sum, item) => sum + item.quantity, 0));

/** 库位分布列 */
const slotSchema: TableSchema[] = [
	{
		field: "slotCode",
		label: "库位编码",
		minWidth: 160,
	},
	{
		field: "quantity",
		label: "数量",
		minWidth: 120,
	},
];

/** 出入库流水列 */
const flowSchema: TableSchema[] = [
	{
		field: "time",
		label: "时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: StockFlowLine) => formatDate(row.time),
	},
	{
		field: "direction",
		label: "方向",
		minWidth: 100,
		formatter: (row: StockFlowLine) =>
			h(Tag, { type: row.direction === "入库" ? "success" : "warning", content: row.direction }),
	},
	{
		field: "code",
		label: "单据号",
		minWidth: 160,
	},
	{
		field: "type",
		label: "业务类型",
		minWidth: 120,
	},
	{
		field: "quantity",
		label: "数量",
		minWidth: 100,
	},
];

/** 批次明细列：仅展示已入库批次，按到期日升序 */
const batchSchema: TableSchema[] = [
	{
		field: "batchNo",
		label: "批次号",
		minWidth: 150,
	},
	{
		field: "inboundCode",
		label: "来源入库单",
		minWidth: 160,
	},
	{
		field: "quantity",
		label: "入库数量",
		minWidth: 110,
	},
	{
		field: "productionDate",
		label: "生产日期",
		minWidth: 130,
		formatter: (row: StockBatchLine) =>
			row.productionDate === undefined ? "-" : formatDate(row.productionDate, "YYYY-MM-DD"),
	},
	{
		field: "expiryDate",
		label: "到期日",
		minWidth: 150,
		formatter: (row: StockBatchLine) =>
			row.expiryDate === undefined
				? "-"
				: h(
						Tag,
						{ type: isExpiringSoon(row.expiryDate) ? "danger" : "info", content: formatDate(row.expiryDate, "YYYY-MM-DD") },
					),
	},
];

/**
 * 加载当前 SKU 的库位分布与出入库流水
 *
 * @returns 无内容
 */
async function loadDetail(): Promise<void> {
	loading.value = true;

	try {
		const [slotLines, flowLines, batchLines] = await Promise.all([
			fetchShelfSlots(skuId.value),
			fetchStockFlow(skuId.value),
			fetchSkuBatches(skuId.value),
		]);

		slots.value = slotLines;
		flows.value = flowLines;
		batches.value = batchLines;
	} catch {
		error("库存明细加载失败，请稍后重试！");
	} finally {
		loading.value = false;
	}
}

// 仅在弹窗打开后才查询明细，避免列表渲染时为每一行预取数据
watch(showDialog, async (visible) => {
	if (!visible) {
		activeTab.value = "shelf";
		slots.value = [];
		flows.value = [];
		batches.value = [];

		return;
	}

	await loadDetail();
});

defineExpose<CommonExpose<Inventory>>({
	/**
	 * 打开库存明细弹窗
	 */
	open: (row?: Inventory) => {
		if (row === undefined) return;

		skuId.value = row.skuId;
		name.value = row.name;
		showDialog.value = true;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" :title="`库存明细 · ${name}`" width="900px" height="60vh">
		<div v-loading="loading" class="flex-y min-h-50 gap-4">
			<ElTabs v-model="activeTab">
				<ElTabPane label="库位分布" name="shelf">
					<div class="flex-y gap-3">
						<div class="flex-center-x gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
							<Icon icon="mdi:warehouse" />
							<span>在架库位 {{ slots.length }} 个 · 数量合计 {{ slotTotal }}</span>
						</div>

						<Table v-if="slots.length > 0" :schema="slotSchema" :data="slots" :pagination="false" size="small" />
						<ElEmpty v-else description="暂无在架库位" :image-size="80" />
					</div>
				</ElTabPane>

				<ElTabPane label="批次明细" name="batch">
					<div class="flex-y gap-3">
						<div class="flex-center-x gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
							<Icon icon="mdi:calendar-clock" />
							<span>共 {{ batches.length }} 个已入库批次 · 按到期日升序，临期批次以红色标记</span>
						</div>

						<Table v-if="batches.length > 0" :schema="batchSchema" :data="batches" :pagination="false" size="small" />
						<ElEmpty v-else description="暂无已入库批次" :image-size="80" />
					</div>
				</ElTabPane>

				<ElTabPane label="出入库流水" name="flow">
					<div class="flex-y gap-3">
						<div class="flex-center-x gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
							<Icon icon="mdi:swap-vertical" />
							<span>共 {{ flows.length }} 条流水 · 按时间倒序</span>
						</div>

						<Table v-if="flows.length > 0" :schema="flowSchema" :data="flows" :pagination="false" size="small" />
						<ElEmpty v-else description="暂无出入库流水" :image-size="80" />
					</div>
				</ElTabPane>
			</ElTabs>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
