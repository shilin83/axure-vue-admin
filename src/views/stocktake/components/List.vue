<script setup lang="ts">
import type { StocktakeProps } from "./types";

import Tag from "@/components/Tag/Tag.vue";

import Check from "./Check.vue";
import Detail from "./Detail.vue";
import Write from "./Write.vue";
import { COLUMN_STOCKTAKE, STOCKTAKE_TAG, auditStocktake, rejectStocktake } from "./helpers";

const { error, success } = useMessage();
const { data, items, shelves, slots } = defineProps<StocktakeProps>();
const keyword = ref<string>("");
const writeRef = ref<CommonExpose<Stocktake>>();
const checkRef = ref<CommonExpose<Stocktake>>();
const detailRef = ref<CommonExpose<Stocktake>>();

/** 关键字统一转小写，空串表示不过滤 */
const text = computed<string>(() => keyword.value.trim().toLowerCase());

/** 盘点汇总：单据数、待盘点数、待审核数、差异库位数与差异数量 */
const summary = computed(() => ({
	total: data.length,
	pending: data.filter((row) => row.state === STOCKTAKE_INFO.STATE[0]).length,
	auditing: data.filter((row) => row.state === STOCKTAKE_INFO.STATE[1]).length,
	diffCount: data.reduce((sum, row) => sum + row.diffCount, 0),
	diffQuantity: data.reduce((sum, row) => sum + row.diffQuantity, 0),
}));

/** 按盘点单号、货架编码、货架名称过滤 */
const filteredData = computed<Stocktake[]>(() => {
	if (text.value === "") return data;

	return data.filter((row) => [row.code, row.shelfCode, row.shelfName].some((field) => field.toLowerCase().includes(text.value)));
});

const schema: TableSchema[] = [
	{
		field: COLUMN_STOCKTAKE.KEY.CODE,
		label: COLUMN_STOCKTAKE.LABEL.CODE,
		minWidth: 150,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.SHELF_LABEL,
		label: COLUMN_STOCKTAKE.LABEL.SHELF_LABEL,
		minWidth: 200,
		formatter: (row: Stocktake) => `${row.shelfCode} · ${row.shelfName}`,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.STATE,
		label: COLUMN_STOCKTAKE.LABEL.STATE,
		minWidth: 110,
		formatter: (row: Stocktake) => h(Tag, { type: STOCKTAKE_TAG[row.state], content: row.state }),
		filterMethod: (value: StocktakeState, row: Stocktake) => row.state === value,
		filters: Object.values(STOCKTAKE_INFO.STATE).map((value) => ({
			value,
			text: value,
		})),
	},
	{
		field: COLUMN_STOCKTAKE.KEY.LINES,
		label: COLUMN_STOCKTAKE.LABEL.LINES,
		minWidth: 130,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.DIFF_COUNT,
		label: COLUMN_STOCKTAKE.LABEL.DIFF_COUNT,
		minWidth: 120,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.DIFF_QUANTITY,
		label: COLUMN_STOCKTAKE.LABEL.DIFF_QUANTITY,
		minWidth: 120,
		formatter: (row: Stocktake) => `${row.diffQuantity}`,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.OPERATOR,
		label: COLUMN_STOCKTAKE.LABEL.OPERATOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_STOCKTAKE.KEY.AUDITOR,
		label: COLUMN_STOCKTAKE.LABEL.AUDITOR,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: Stocktake) => row.auditorName || "-",
	},
	{
		field: COLUMN_STOCKTAKE.KEY.AUDITED_AT,
		label: COLUMN_STOCKTAKE.LABEL.AUDITED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Stocktake) => (row.auditedAt === undefined ? "-" : formatDate(row.auditedAt)),
	},
	{
		field: COLUMN_STOCKTAKE.KEY.CREATED_AT,
		label: COLUMN_STOCKTAKE.LABEL.CREATED_AT,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Stocktake) => (row.createdAt === undefined ? "-" : formatDate(row.createdAt)),
	},
];

/**
 * 审核通过：按实盘数量回写库位与库存
 *
 * @param row 盘点单
 *
 * @returns 无内容
 */
async function handleAudit(row: Stocktake): Promise<void> {
	try {
		await useMessageBox().confirm("审核通过后将按实盘数量调整库位与平台库存，确定通过吗？");
	} catch {
		return;
	}

	const { code, message } = await auditStocktake(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}

/**
 * 退回重盘：状态回到待盘点
 *
 * @param row 盘点单
 *
 * @returns 无内容
 */
async function handleReject(row: Stocktake): Promise<void> {
	try {
		await useMessageBox().confirm("退回后盘点单回到「待盘点」，可重新录入实盘数量，确定退回吗？");
	} catch {
		return;
	}

	const { code, message } = await rejectStocktake(row.id);

	if (code === HTTP_CODE.NO_CONTENT) success(message);
	else error(message);
}
/**
 * 导出当前筛选的盘点单为 Excel
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "盘点管理",
			sheetName: "盘点管理",
			columns: [
				{ header: "盘点单号", key: "code", width: 22 },
				{ header: "货架", key: "shelfName", width: 24 },
				{ header: "状态", key: "state", width: 12 },
				{ header: "差异行数", key: "diffCount", width: 12 },
				{ header: "创建时间", key: "createdAt", width: 22 },
			],
			rows: filteredData.value.map((row) => ({
				code: row.code,
				shelfName: row.shelfName,
				state: row.state,
				diffCount: row.diffCount,
				createdAt: row.createdAt === undefined ? "" : formatDate(row.createdAt),
			})),
		});
	} catch {
		error("导出失败，请重试！");
	}
}
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:clipboard-check-outline" />
				<span>盘点管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Input v-model="keyword" :delay="DEBOUNCE_TIME" placeholder="盘点单号 / 货架" class="max-w-60" />
				<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.STOCKTAKE_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">盘点单数</span>
				<span class="text-2xl font-semibold">{{ summary.total }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">待盘点 / 待审核</span>
				<span class="text-2xl font-semibold text-warning">
					{{ summary.pending }}
					<span class="text-sm text-gray-400">/ {{ summary.auditing }}</span>
				</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">差异库位数</span>
				<span class="text-2xl font-semibold">{{ summary.diffCount }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">差异数量合计</span>
				<span class="text-2xl font-semibold text-danger">{{ summary.diffQuantity }}</span>
			</div>
		</section>

		<section class="rounded-lg bg-white p-5">
			<Table :schema="schema" :data="filteredData" :operation-width="360">
				<template #operation="{ row }">
					<Button
						type="success"
						:label="BUTTON_ATTR.DETAIL.TEXT"
						:icon="BUTTON_ATTR.DETAIL.ICON"
						@click="detailRef?.open(row as Stocktake)"
					/>
					<Button
						v-if="row.state === STOCKTAKE_INFO.STATE[0]"
						type="primary"
						v-perm="PERMISSION_CODE.STOCKTAKE_ADD"
						label="录入盘点"
						icon="mdi:clipboard-edit-outline"
						@click="checkRef?.open(row as Stocktake)"
					/>
					<template v-if="row.state === STOCKTAKE_INFO.STATE[1]">
						<Button
							type="primary"
							v-perm="PERMISSION_CODE.STOCKTAKE_AUDIT"
							label="审核通过"
							icon="mdi:check-decagram-outline"
							@click="handleAudit(row as Stocktake)"
						/>
						<Button
							type="warning"
							v-perm="PERMISSION_CODE.STOCKTAKE_AUDIT"
							label="退回重盘"
							icon="mdi:backup-restore"
							@click="handleReject(row as Stocktake)"
						/>
					</template>
				</template>
			</Table>
		</section>
	</div>

	<Write ref="writeRef" :shelves="shelves" :slots="slots" />
	<Check ref="checkRef" />
	<Detail ref="detailRef" :items="items" />
</template>
