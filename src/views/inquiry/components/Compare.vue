<script setup lang="tsx" generic="T extends Inquiry">
import type { CompareProps } from "./types";

import {
	COLUMN_INQUIRY,
	COLUMN_INQUIRY_ITEM,
	INQUIRY_TAG,
	awardInquiry,
} from "./helpers";

const { error, success } = useMessage();
const { items, quotes, quoteItems, suppliers } = defineProps<CompareProps>();
const showDialog = ref<boolean>(false);
const inquiry = ref<T>();

/** 供应商主键 → 名称 */
const supplierMap = computed(() => new Map(suppliers.map((supplier) => [supplier.id, supplier.name])));

/** 当前询价单的商品明细 */
const inquiryItems = computed<InquiryItem[]>(() =>
	inquiry.value === undefined ? [] : items.filter((item) => item.inquiryId === inquiry.value?.id),
);

/** 当前询价单已收到的报价 */
const inquiryQuotes = computed<Quote[]>(() =>
	inquiry.value === undefined ? [] : quotes.filter((quote) => quote.inquiryId === inquiry.value?.id),
);

const itemSchema = computed<TableSchema[]>(() => [
	{
		type: "index",
		field: TABLE_COLUMN.KEY.ID,
		label: TABLE_COLUMN.LABEL.ID,
		minWidth: TABLE_COLUMN.WIDTH.ID,
	},
	{
		field: COLUMN_INQUIRY_ITEM.KEY.NAME,
		label: COLUMN_INQUIRY_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INQUIRY_ITEM.KEY.SPEC,
		label: COLUMN_INQUIRY_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_INQUIRY_ITEM.KEY.UNIT,
		label: COLUMN_INQUIRY_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_INQUIRY_ITEM.KEY.QUANTITY,
		label: COLUMN_INQUIRY_ITEM.LABEL.QUANTITY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		sortable: true,
	},
	{
		field: COLUMN_INQUIRY_ITEM.KEY.EXPECT_DATE,
		label: COLUMN_INQUIRY_ITEM.LABEL.EXPECT_DATE,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: InquiryItem) => (row.expectDate === null ? "-" : formatDate(row.expectDate, "YYYY-MM-DD")),
	},
]);

const quoteSchema: TableSchema[] = [
	{
		field: "supplierName",
		label: "供应商",
		minWidth: 200,
	},
	{
		field: "totalAmount",
		label: "报价总额（元）",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		sortable: true,
		formatter: (row: Recordable) => `¥${Number(row.totalAmount).toFixed(2)}`,
	},
	{
		field: "quotedAt",
		label: "报价时间",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: Recordable) => formatDate(row["quotedAt"] as Date),
	},
];

/** 比价明细矩阵：行 = 询价明细，列 = 各供应商单价 / 交期 / 小计 */
const matrixSchema = computed<TableSchema[]>(() => {
	const base: TableSchema[] = [
		{
			field: COLUMN_INQUIRY_ITEM.KEY.NAME,
			label: COLUMN_INQUIRY_ITEM.LABEL.NAME,
			minWidth: TABLE_COLUMN.WIDTH.DATE,
		},
		{
			field: COLUMN_INQUIRY_ITEM.KEY.SPEC,
			label: COLUMN_INQUIRY_ITEM.LABEL.SPEC,
			minWidth: TABLE_COLUMN.WIDTH.DATE,
		},
		{
			field: COLUMN_INQUIRY_ITEM.KEY.QUANTITY,
			label: COLUMN_INQUIRY_ITEM.LABEL.QUANTITY,
			minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		},
	];

	const supplierColumns = inquiryQuotes.value.flatMap((quote) => {
		const name = supplierMap.value.get(quote.supplierId) ?? "未知供应商";

		return [
			{
				field: `price_${quote.supplierId}`,
				label: `${name}（单价）`,
				minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
			},
			{
				field: `lead_${quote.supplierId}`,
				label: `${name}（交期）`,
				minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
			},
			{
				field: `sub_${quote.supplierId}`,
				label: `${name}（小计）`,
				minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
			},
		];
	});

	return [...base, ...supplierColumns];
});

/** 报价汇总表数据（补充供应商名称） */
const quoteRows = computed(() =>
	inquiryQuotes.value.map((quote) => ({
		...quote,
		supplierName: supplierMap.value.get(quote.supplierId) ?? "未知供应商",
	})),
);

/** 当前询价单是否已过报价截止时间：过期后不再提供定标入口 */
const isExpired = computed(() => inquiry.value !== undefined && dayjs(inquiry.value.deadline).isBefore(dayjs()));

const matrixRows = computed(() => {
	return inquiryItems.value.map((item) => {
		const row: Recordable<any> = {
			id: item.id,
			name: item.name,
			spec: item.spec,
			quantity: item.quantity,
		};

		for (const quote of inquiryQuotes.value) {
			const detail = quoteItems.find(
				(quoteItem) => quoteItem.quoteId === quote.id && quoteItem.inquiryItemId === item.id,
			);

			row[`price_${quote.supplierId}`] = detail === undefined ? "-" : `¥${detail.unitPrice.toFixed(2)}`;
			row[`lead_${quote.supplierId}`] = detail === undefined ? "-" : `${detail.leadTime} 天`;
			row[`sub_${quote.supplierId}`] =
				detail === undefined ? "-" : `¥${(detail.unitPrice * item.quantity).toFixed(2)}`;
		}

		return row;
	});
});

/**
 * 采纳某家供应商报价并完成定标
 *
 * @param supplierId 供应商主键
 *
 * @returns 无内容
 */
async function handleAward(supplierId: number): Promise<void> {
	if (inquiry.value === undefined) return;

	const name = supplierMap.value.get(supplierId) ?? "该供应商";

	try {
		await useMessageBox().confirm(`确定采纳「${name}」的报价并完成定标吗？定标后不可变更。`);
	} catch {
		return;
	}

	const { code, message } = await awardInquiry(inquiry.value.id, supplierId);

	if (code === HTTP_CODE.NO_CONTENT) {
		success(message);
		showDialog.value = false;
	} else {
		error(message);
	}
}

defineExpose<CommonExpose<T>>({
	/**
	 * 打开询价详情 / 比价弹窗
	 */
	open: (row?: T) => {
		showDialog.value = true;
		if (row !== undefined) inquiry.value = row;
	},
});
</script>

<template>
	<Dialog v-model="showDialog" title="询价详情与比价" width="1100px" height="640px">
		<div v-if="inquiry !== undefined" class="flex-y gap-5">
			<div class="grid-(~ cols-3) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">{{ COLUMN_INQUIRY.LABEL.CODE }}</span>
					<span class="font-medium">{{ inquiry.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">{{ COLUMN_INQUIRY.LABEL.STATE }}</span>
					<Tag :type="INQUIRY_TAG[inquiry.state]" :content="inquiry.state" />
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">{{ COLUMN_INQUIRY.LABEL.DEADLINE }}</span>
					<span class="font-medium">{{ formatDate(inquiry.deadline) }}</span>
				</div>
				<div class="flex-center-x col-span-2 gap-2">
					<span class="text-gray-400">{{ COLUMN_INQUIRY.LABEL.SUPPLIERS }}</span>
					<span class="font-medium">
						{{ inquiry.supplierIds.map((id) => supplierMap.get(id) ?? "未知供应商").join("、") }}
					</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">{{ COLUMN_INQUIRY.LABEL.REMARK }}</span>
					<span class="font-medium">{{ inquiry.remark || "-" }}</span>
				</div>
				<div v-if="inquiry.cancelReason !== undefined" class="flex-center-x col-span-2 gap-2">
					<span class="text-gray-400">取消原因</span>
					<span class="font-medium">{{ inquiry.cancelReason }}</span>
				</div>
				<div v-if="inquiry.closedAt !== undefined" class="flex-center-x gap-2">
					<span class="text-gray-400">关闭时间</span>
					<span class="font-medium">{{ formatDate(inquiry.closedAt) }}</span>
				</div>
				<div v-if="inquiry.awardSupplierId !== undefined" class="flex-center-x col-span-3 gap-2">
					<span class="text-gray-400">中标结果</span>
					<Tag
						type="success"
						:content="`${supplierMap.get(inquiry.awardSupplierId) ?? '未知供应商'} · ¥${(inquiry.awardAmount ?? 0).toFixed(2)}`"
					/>
				</div>
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:format-list-bulleted" />
					<span class="font-semibold">询价商品（{{ inquiryItems.length }}）</span>
				</div>
				<Table :schema="itemSchema" :data="inquiryItems" :pagination="false" size="small" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:scale-balance" />
					<span class="font-semibold">报价汇总（{{ inquiryQuotes.length }}）</span>
				</div>

				<ElEmpty v-if="inquiryQuotes.length === 0" description="暂无报价，等待供应商提交" :image-size="80" />

				<Table v-else :schema="quoteSchema" :data="quoteRows" :pagination="false" size="small">
					<template #operation="{ row }">
						<Button
							v-if="inquiry?.state === INQUIRY_INFO.STATE[0] && !isExpired"
							type="warning"
							v-perm="PERMISSION_CODE.INQUIRY_AWARD"
							:label="BUTTON_ATTR.AWARD.TEXT"
							:icon="BUTTON_ATTR.AWARD.ICON"
							@click="handleAward(row.supplierId)"
						/>
						<Tag v-else-if="inquiry?.state === INQUIRY_INFO.STATE[0]" type="info" content="已截止" />
						<Tag
							v-else-if="inquiry?.awardSupplierId === row.supplierId"
							type="success"
							content="已中标"
						/>
					</template>
				</Table>
			</div>

			<div v-if="inquiryQuotes.length > 0" class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:table-compare" />
					<span class="font-semibold">比价明细</span>
				</div>
				<Table :schema="matrixSchema" :data="matrixRows" :pagination="false" size="small" />
			</div>
		</div>

		<template #footer>
			<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
		</template>
	</Dialog>
</template>
