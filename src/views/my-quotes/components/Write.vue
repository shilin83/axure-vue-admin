<script setup lang="tsx">
import type { QuoteDraft, QuoteWriteArgs, QuoteWriteExpose } from "./types";

import { COLUMN_QUOTE_ITEM, deriveQuoteState, isExpired, saveQuote } from "./helpers";

const { error, success } = useMessage();
const showDialog = ref<boolean>(false);
const inquiry = ref<Inquiry>();
const items = ref<InquiryItem[]>([]);
const existing = ref<Optional<Quote>>();
const rows = ref<QuoteDraft[]>([]);
const supplierId = ref<number>(0);

/** 询价已结束、已截止或当前账号非邀约对象时只读 */
const readOnly = computed<boolean>(() => {
	if (inquiry.value === undefined) return true;
	if (!inquiry.value.supplierIds.includes(supplierId.value)) return true;
	if (inquiry.value.state !== INQUIRY_INFO.STATE[0]) return true;

	return isExpired(inquiry.value);
});

/** 只读原因提示 */
const readOnlyReason = computed<string>(() => {
	if (inquiry.value === undefined) return "";

	const state = deriveQuoteState(inquiry.value, existing.value, supplierId.value);

	if (!inquiry.value.supplierIds.includes(supplierId.value)) return "您未被邀请参与本次询价";
	if (state === "已取消") return "询价单已取消，无法继续报价";
	if (state === "中标") return "恭喜中标，本询价单已定标";
	if (state === "未中标") return "本询价单已定标，您的报价未被采纳";

	return "已超过报价截止时间，无法继续报价";
});

/** 询价明细主键 → 询价数量，用于计算小计 */
const quantityMap = computed(() => new Map(items.value.map((item) => [item.id, item.quantity])));

/** 报价总额 = Σ(单价 × 询价数量) */
const totalAmount = computed<number>(() =>
	rows.value.reduce((sum, row) => sum + row.unitPrice * (quantityMap.value.get(row.inquiryItemId) ?? 0), 0),
);

const schema = computed<TableSchema[]>(() => [
	{
		field: COLUMN_QUOTE_ITEM.KEY.NAME,
		label: COLUMN_QUOTE_ITEM.LABEL.NAME,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_QUOTE_ITEM.KEY.SPEC,
		label: COLUMN_QUOTE_ITEM.LABEL.SPEC,
		minWidth: TABLE_COLUMN.WIDTH.DATE,
	},
	{
		field: COLUMN_QUOTE_ITEM.KEY.UNIT,
		label: COLUMN_QUOTE_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_QUOTE_ITEM.KEY.QUANTITY,
		label: COLUMN_QUOTE_ITEM.LABEL.QUANTITY,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: "unitPrice",
		label: "含税单价（元）",
		minWidth: 160,
		formatter: (row: QuoteDraft) =>
			readOnly.value ? (
				`¥${row.unitPrice.toFixed(2)}`
			) : (
				<ElInputNumber v-model={row.unitPrice} min={0} precision={2} size="small" />
			),
	},
	{
		field: "leadTime",
		label: "供货周期（天）",
		minWidth: 160,
		formatter: (row: QuoteDraft) =>
			readOnly.value ? (
				`${row.leadTime} 天`
			) : (
				<ElInputNumber v-model={row.leadTime} min={1} max={365} precision={0} size="small" />
			),
	},
	{
		field: "remark",
		label: "备注",
		minWidth: TABLE_COLUMN.WIDTH.DATE,
		formatter: (row: QuoteDraft) =>
			readOnly.value ? (
				row.remark || "-"
			) : (
				<Input v-model={row.remark} size="small" placeholder="选填" />
			),
	},
	{
		field: "subtotal",
		label: "小计（元）",
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
		formatter: (row: QuoteDraft) => `¥${(row.unitPrice * row.quantity).toFixed(2)}`,
	},
]);

/**
 * 提交报价（新增或覆盖更新）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (inquiry.value === undefined || readOnly.value) return;

	const invalid = rows.value.some(
		(row) => !(row.unitPrice > 0) || !Number.isInteger(row.leadTime) || row.leadTime <= 0,
	);

	if (rows.value.length !== items.value.length || invalid) {
		error("请完整填写每一行的含税单价与供货周期！");
		return;
	}

	const { code, message } = await saveQuote(
		inquiry.value,
		supplierId.value,
		items.value,
		rows.value.map((row) => ({
			id: row.id,
			quoteId: row.quoteId,
			inquiryItemId: row.inquiryItemId,
			unitPrice: row.unitPrice,
			leadTime: row.leadTime,
			remark: row.remark,
			status: row.status,
		})),
	);

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

defineExpose<QuoteWriteExpose>({
	/**
	 * 打开报价弹窗：根据询价单状态、截止时间与已有报价决定是否可编辑
	 */
	open: (args: QuoteWriteArgs) => {
		showDialog.value = true;
		inquiry.value = args.inquiry;
		items.value = args.items;
		existing.value = args.quote;
		supplierId.value = args.supplierId;

		rows.value = args.items.map((item) => {
			const detail = args.quoteItems.find((quoteItem) => quoteItem.inquiryItemId === item.id);

			return {
				id: detail?.id ?? 0,
				quoteId: detail?.quoteId ?? 0,
				inquiryItemId: item.id,
				unitPrice: detail?.unitPrice ?? 0,
				leadTime: detail?.leadTime ?? 7,
				remark: detail?.remark ?? "",
				status: true,
				name: item.name,
				spec: item.spec,
				unit: item.unit,
				quantity: item.quantity,
			};
		});
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="readOnly ? '查看报价' : existing === undefined ? '填写报价' : '修改报价'"
		width="1000px"
		height="560px"
		@submit="handleSubmit"
	>
		<div v-if="inquiry !== undefined" class="flex-y gap-4">
			<div class="grid-(~ cols-3) gap-(x-5 y-2) rounded-lg bg-neutral-50 p-4 text-sm">
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">询价编码</span>
					<span class="font-medium">{{ inquiry.code }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">询价标题</span>
					<span class="font-medium">{{ inquiry.title }}</span>
				</div>
				<div class="flex-center-x gap-2">
					<span class="text-gray-400">报价截止</span>
					<span class="font-medium">{{ formatDate(inquiry.deadline) }}</span>
				</div>
			</div>

			<ElAlert v-if="readOnly" :title="readOnlyReason" type="warning" :closable="false" show-icon />

			<Table :schema="schema" :data="rows" :pagination="false" size="small" />

			<div class="flex-center-x justify-end gap-2 text-sm">
				<span class="text-gray-400">报价总额</span>
				<span class="text-lg text-red-500 font-semibold">¥{{ totalAmount.toFixed(2) }}</span>
			</div>
		</div>

		<template #footer>
			<template v-if="readOnly">
				<Button :label="BUTTON_ATTR.CLOSE.TEXT" @click="showDialog = false" />
			</template>
			<template v-else>
				<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />
				<Button type="primary" :label="BUTTON_ATTR.CONFIRM.TEXT" @click="handleSubmit" />
			</template>
		</template>
	</Dialog>
</template>
