<script setup lang="tsx">
import type { DictKey, DictTab } from "./types";

const activeKey = ref<DictKey>("category");

const schema: TableSchema[] = [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: "label",
		label: "标签",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
];

const tabs: DictTab[] = [
	{
		field: "category",
		label: "商品分类",
		items: dictOptions(DICT_DATA.CATEGORY),
	},
	{
		field: "unit",
		label: "计量单位",
		items: dictOptions(DICT_DATA.UNIT),
	},
	{
		field: "bank",
		label: "银行名称",
		items: dictOptions(DICT_DATA.BANK),
	},
	{
		field: "invoice",
		label: "发票类型",
		items: dictOptions(DICT_DATA.INVOICE),
	},
	{
		field: "settle",
		label: "结算方式",
		items: dictOptions(DICT_DATA.SETTLE),
	},
];

/**
 * 导出全部字典项为 Excel
 *
 * 字典为系统内置常量，导出用于交付评审时与各业务表单下拉逐项核对。
 *
 * @returns 无内容
 */
async function handleExport(): Promise<void> {
	try {
		await exportExcel({
			fileName: "数据字典",
			sheetName: "数据字典",
			columns: [
				{ header: "字典类型", key: "type", width: 22 },
				{ header: "字典项", key: "label", width: 32 },
			],
			rows: tabs.flatMap((tab) => tab.items.map((item) => ({ type: tab.label, label: item.label }))),
		});
	} catch {
		useMessage().error("导出失败，请重试！");
	}
}

/** 由字典配置生成标签页结构，标签内展示对应条目数量 */
const tabSchema = computed<TabSchema[]>(() =>	tabs.map((tab) => ({
		name: tab.field,
		label: () => (
			<span class="flex-center-x gap-1">
				<span>{tab.label}</span>
				<Tag size="small" type="info" content={tab.items.length} round />
			</span>
		),
		render: () => <Table data={tab.items} schema={schema} pagination={false} />,
	})),
);
</script>

<template>
	<Layout :active="MENU_KEY.DICTIONARY">
		<div class="flex-y gap-5 p-5">
			<section class="rounded-lg bg-white px-5 py-4">
				<div class="mb-4 flex items-start justify-between gap-4">
					<p class="text-sm text-gray-500">
						字典数据为系统内置标准值（商品分类、计量单位、银行、发票类型、结算方式），业务表单下拉统一取用；
						本页仅作查阅，如需调整请修改 DICT_DATA 常量配置。
					</p>
					<Button :label="'导出'" :icon="'mdi:download'" @click="handleExport" />
				</div>
				<Tabs v-model="activeKey" :schema="tabSchema" />
			</section>
		</div>
	</Layout>
</template>
