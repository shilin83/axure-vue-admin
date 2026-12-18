<script setup lang="tsx">
import type { InboundWriteProps } from "./types";

import {
	COLUMN_INBOUND,
	COLUMN_INBOUND_ITEM,
	INITIAL_INBOUND,
	INITIAL_INBOUND_ITEM,
	createInbound,
	fetchInboundItems,
	updateInbound,
} from "./helpers";

const { error, success, warning } = useMessage();
const { shelves, slots, goods, skus } = defineProps<InboundWriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<Inbound>({ ...INITIAL_INBOUND });
const itemList = ref<StockIn[]>([]);
const isEdit = computed<boolean>(() => model.id !== 0);

/** 启用货架的编码集合：停用货架的库位不允许入库 */
const enabledShelfCodes = computed<Set<string>>(
	() => new Set(shelves.filter((item) => item.status !== false).map((item) => item.code)),
);

/** 可选库位：仅启用货架下的启用库位 */
const slotOptions = computed(() =>
	slots
		.filter((slot) => slot.status !== false && enabledShelfCodes.value.has(slot.shelfCode))
		.map((slot) => ({
			id: slot.id,
			value: slot.id,
			label: `${slot.code} · ${slot.skuId === undefined ? "空闲" : `${slot.name} ${slot.spec}`}`,
		})),
);

const schema = computed<FormSchema[]>(() => [
	{
		field: "type",
		label: COLUMN_INBOUND.LABEL.TYPE,
		customRender: () => <span class="text-sm text-gray-500">{INBOUND_INFO.TYPE[1]}（采购入库由收货自动生成）</span>,
	},
	{
		field: COLUMN_INBOUND.KEY.REMARK,
		label: COLUMN_INBOUND.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
			placeholder: "选填，如补货来源、验收说明",
		},
	},
]);

const itemSchema: TableSchema[] = [
	{
		field: COLUMN_INBOUND_ITEM.KEY.SLOT,
		label: COLUMN_INBOUND_ITEM.LABEL.SLOT,
		minWidth: 260,
		formatter: (row: StockIn) => (
			<Select
				modelValue={row.slotId ?? 0}
				size="small"
				options={slotOptions.value}
				placeholder="请选择库位"
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSlotChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.SPEC,
		label: "入库商品",
		minWidth: 280,
		formatter: (row: StockIn) => (
			<Select
				modelValue={row.skuId}
				size="small"
				options={skuOptionsOf(row)}
				disabled={row.slotId === undefined || lockedSku(row)}
				placeholder={row.slotId === undefined ? "请先选择库位" : "请选择商品规格"}
				onUpdate:modelValue={(value?: Arrayable<string | number>) => handleSkuChange(row, Number(value ?? 0))}
			/>
		),
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.UNIT,
		label: COLUMN_INBOUND_ITEM.LABEL.UNIT,
		minWidth: TABLE_COLUMN.WIDTH.DEFAULT,
	},
	{
		field: COLUMN_INBOUND_ITEM.KEY.QUANTITY,
		label: COLUMN_INBOUND_ITEM.LABEL.QUANTITY,
		minWidth: 150,
		formatter: (row: StockIn) => <ElInputNumber v-model={row.quantity} min={1} precision={0} size="small" />,
	},
];

/**
 * 判断某行库位是否已占用（占用时 SKU 锁定为库位商品）
 *
 * @param row 入库明细行
 *
 * @returns 库位已占用返回 true
 */
function lockedSku(row: StockIn): boolean {
	const slot = slots.find((item) => item.id === row.slotId);

	return slot?.skuId !== undefined;
}

/**
 * 计算某行可选 SKU：库位已占用时锁定该库位商品，空闲时按货架绑定品类筛选
 *
 * @param row 入库明细行
 *
 * @returns SKU 下拉选项
 */
function skuOptionsOf(row: StockIn): Array<{ id: number; value: number; label: string }> {
	const slot = slots.find((item) => item.id === row.slotId);

	if (slot === undefined) return [];

	if (slot.skuId !== undefined) {
		return [{ id: slot.skuId, value: slot.skuId, label: `${slot.name ?? ""} ${slot.spec ?? ""}` }];
	}

	const shelf = shelves.find((item) => item.id === slot.shelfId);

	if (shelf === undefined) return [];

	const goodsIds = goods.filter((item) => item.category === shelf.category && item.status !== false).map((item) => item.id);

	return skus
		.filter((item) => goodsIds.includes(item.goodsId))
		.map((item) => ({
			id: item.id,
			value: item.id,
			label: `${goods.find((goodsItem) => goodsItem.id === item.goodsId)?.name ?? ""} ${item.spec}`,
		}));
}

/**
 * 切换库位：同步库位编码快照，已占用库位直接带出商品快照
 *
 * @param row 入库明细行
 * @param slotId 库位主键
 *
 * @returns 无内容
 */
function handleSlotChange(row: StockIn, slotId: number): void {
	const slot = slots.find((item) => item.id === slotId);

	row.slotId = slot?.id;
	row.slotCode = slot?.code;

	if (slot?.skuId !== undefined) {
		row.goodsId = slot.goodsId ?? 0;
		row.skuId = slot.skuId;
		row.name = slot.name ?? "";
		row.spec = slot.spec ?? "";
		row.unit = slot.unit ?? "";

		return;
	}

	row.goodsId = 0;
	row.skuId = 0;
	row.name = "";
	row.spec = "";
	row.unit = "";
}

/**
 * 切换 SKU：带出商品与规格单位快照
 *
 * @param row 入库明细行
 * @param skuId SKU 主键
 *
 * @returns 无内容
 */
function handleSkuChange(row: StockIn, skuId: number): void {
	const sku = skus.find((item) => item.id === skuId);

	if (sku === undefined) return;

	row.goodsId = sku.goodsId;
	row.skuId = sku.id;
	row.name = goods.find((item) => item.id === sku.goodsId)?.name ?? "";
	row.spec = sku.spec;
	row.unit = sku.unit;
}

/**
 * 提交入库单（新增或编辑）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	if (itemList.value.length === 0) {
		warning("请至少添加一行入库明细！");

		return;
	}

	const data = toRaw(model) as Inbound;
	const { code, message } = isEdit.value
		? await updateInbound(data, toRaw(itemList.value))
		: await createInbound(data, toRaw(itemList.value));

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(
	() => showDialog.value,
	(open) => {
		if (!open) {
			Object.assign(model, INITIAL_INBOUND);
			itemList.value = [];
		}
	},
);

defineExpose<CommonExpose<Inbound>>({
	/**
	 * 打开弹窗；传入行数据时为编辑，否则重置为新增状态
	 */
	open: async (row?: Inbound) => {
		showDialog.value = true;
		Object.assign(model, INITIAL_INBOUND);

		if (row === undefined) {
			itemList.value = [{ ...INITIAL_INBOUND_ITEM }];

			return;
		}

		Object.assign(model, row);
		itemList.value = await fetchInboundItems(row.id);
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? `编辑${MENU_PATH[MENU_KEY.INBOUND]}` : `新增${MENU_PATH[MENU_KEY.INBOUND]}`"
		width="1100px"
		height="560px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:file-document-outline" />
					<span class="font-semibold">入库信息</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" label-width="110px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:format-list-bulleted" />
						<span class="font-semibold">入库明细（{{ itemList.length }}）</span>
					</div>
					<Button
						type="primary"
						size="small"
						:label="BUTTON_ATTR.ADD.TEXT"
						:icon="BUTTON_ATTR.ADD.ICON"
						@click="itemList.push({ ...INITIAL_INBOUND_ITEM, receivedAt: currentDate() })"
					/>
				</div>

				<ElAlert
					type="info"
					:closable="false"
					show-icon
					title="库位已占用时 SKU 锁定为该库位商品，确认入库后累加数量；同一库位不可重复入库"
				/>

				<Table :schema="itemSchema" :data="itemList" :pagination="false" size="small">
					<template #operation="{ $index }">
						<Button
							type="danger"
							size="small"
							:label="BUTTON_ATTR.DELETE.TEXT"
							:disabled="itemList.length <= 1"
							text
							@click="itemList.splice(Number($index), 1)"
						/>
					</template>
				</Table>
			</div>
		</div>
	</Dialog>
</template>
