<script setup lang="tsx">
import type { ShelfGridProps, ShelfSlotModel } from "./types";

import { saveSlot, clearSlot, transferSlot, unshelveSlot } from "./helpers";

const { error, success, warning } = useMessage();
const { shelf, shelves, slots, inventories, goods } = defineProps<ShelfGridProps>();
const showDialog = ref<boolean>(false);
const showTransfer = ref<boolean>(false);
const targetSlotId = ref<number>(0);
const formRef = ref<FormExpose>();
const selected = ref<ShelfSlot>();
const model = reactive<ShelfSlotModel>({
	skuId: 0,
	quantity: 1,
});

/** 当前库位是否已占用：已占用仅允许调整数量，换货需先移出 */
const isOccupied = computed<boolean>(() => selected.value?.skuId !== undefined);

/**
 * 统计某个 SKU 在全部库位的摆放数量
 *
 * @param skuId SKU 主键
 * @param excludeSlotId 需要排除的库位主键
 *
 * @returns 已上架数量
 */
function placedOf(skuId: number, excludeSlotId: number = 0): number {
	return slots
		.filter((item) => item.skuId === skuId && item.id !== excludeSlotId)
		.reduce((sum, item) => sum + item.quantity, 0);
}

/** 网格行数据：按层号从高到低排列，第 1 行即最高层 */
const rows = computed(() => {
	const result: Array<{ layer: number; cells: ShelfSlot[] }> = [];
	const current = slots.filter((item) => item.shelfId === shelf.id);

	for (let layer = shelf.layers; layer >= 1; layer--) {
		result.push({
			layer,
			cells: current
				.filter((item) => item.layer === layer)
				.sort((prev, next) => prev.column - next.column),
		});
	}

	return result;
});

/** 当前货架的已占用库位数量 */
const occupiedCount = computed<number>(
	() => slots.filter((item) => item.shelfId === shelf.id && item.skuId !== undefined).length,
);

/** 可上架 SKU：仅展示与货架绑定品类一致且在库的规格 */
const skuOptions = computed<SelectOption[]>(() =>
	inventories
		.filter((item) => item.quantity > 0)
		.filter((item) => goods.find((entry) => entry.id === item.goodsId)?.category === shelf.category)
		.map((item) => ({
			label: `${item.name} / ${item.spec}（库存 ${item.quantity}${item.unit}，已上架 ${placedOf(item.skuId, selected.value?.id ?? 0)}${item.unit}）`,
			value: item.skuId,
		})),
);

/** 当前选中 SKU 的库存与可上架数量提示 */
const stockHint = computed<string>(() => {
	const inventory = inventories.find((item) => item.skuId === model.skuId);

	if (inventory === undefined) return "请选择需要上架的规格";

	const placed = placedOf(inventory.skuId, selected.value?.id ?? 0);

	return `库存 ${inventory.quantity}${inventory.unit}，其他库位已上架 ${placed}${inventory.unit}，本库位最多可放 ${inventory.quantity - placed}${inventory.unit}`;
});

const slotSchema = computed<FormSchema[]>(() => [
	{
		field: "skuId",
		label: "商品规格",
		component: COMPONENT_NAME.SELECT,
		componentProps: {
			options: skuOptions.value,
			disabled: isOccupied.value,
			placeholder: skuOptions.value.length > 0 ? "请选择在库 SKU" : "该品类暂无在库 SKU",
		},
	},
	{
		field: "quantity",
		label: "摆放数量",
		customRender: () => <ElInputNumber v-model={model.quantity} min={1} precision={0} class="w-full" />,
	},
]);

/**
 * 可调拨的目标库位：同品类货架、启用，且空闲或已存放同一 SKU
 *
 * 只允许同品类是为了守住货架绑定分类的约束；排除源库位避免自我调拨。
 */
const transferOptions = computed<SelectOption[]>(() => {
	const source = selected.value;

	if (source === undefined || source.skuId === undefined) return [];

	const category = goods.find((item) => item.id === source.goodsId)?.category;
	const shelfIds = new Set(
		shelves.filter((item) => item.category === category && item.status !== false).map((item) => item.id),
	);

	return slots
		.filter((item) => item.id !== source.id && item.status !== false && shelfIds.has(item.shelfId))
		.filter((item) => item.skuId === undefined || item.skuId === source.skuId)
		.map((item) => ({
			label:
				item.skuId === undefined
					? `${item.code}（空闲）`
					: `${item.code}（已有 ${item.quantity}${item.unit ?? ""}）`,
			value: item.id,
		}));
});

/**
 * 打开库位弹窗：已占用时回填当前 SKU 与数量
 *
 * @param slot 库位
 *
 * @returns 无内容
 */
function openSlot(slot: ShelfSlot): void {
	selected.value = slot;
	model.skuId = slot.skuId ?? 0;
	model.quantity = slot.quantity > 0 ? slot.quantity : 1;
	showDialog.value = true;
}

/**
 * 提交库位摆放（上架或调整数量）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (selected.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	const inventory = inventories.find((item) => item.skuId === model.skuId);

	if (inventory === undefined) {
		warning("请选择需要上架的规格！");

		return;
	}

	const { code, message } = await saveSlot(shelf, selected.value, {
		skuId: inventory.skuId,
		goodsId: inventory.goodsId,
		name: inventory.name,
		spec: inventory.spec,
		unit: inventory.unit,
		quantity: model.quantity,
	});

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * 将库位上的商品报损移出（扣减库存台账）
 *
 * @returns 无内容
 */
async function handleClear(): Promise<void> {
	if (selected.value === undefined) return;

	try {
		await useMessageBox().confirm(
			`确定将 ${selected.value.name} 从 ${selected.value.code} 报损移出吗？平台库存将同步扣减 ${selected.value.quantity}${selected.value.unit ?? ""}。`,
		);
	} catch {
		return;
	}

	const { code, message } = await clearSlot(shelf, selected.value);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * 将库位上的商品下架（不扣减库存，转入未上架）
 *
 * @returns 无内容
 */
async function handleUnshelve(): Promise<void> {
	if (selected.value === undefined) return;

	try {
		await useMessageBox().confirm(
			`确定将 ${selected.value.name} 从 ${selected.value.code} 下架吗？下架不扣减库存，商品将进入「未上架」，可重新上架到其他库位。`,
		);
	} catch {
		return;
	}

	const { code, message } = await unshelveSlot(shelf, selected.value);

	if (code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

/**
 * 打开库位调拨弹窗
 *
 * @returns 无内容
 */
function openTransfer(): void {
	targetSlotId.value = 0;
	showTransfer.value = true;
}

/**
 * 提交库位调拨（库存台账不变）
 *
 * @returns 无内容
 */
async function handleTransfer(): Promise<void> {
	if (selected.value === undefined) return;

	if (targetSlotId.value === 0) {
		warning("请选择目标库位！");

		return;
	}

	const { code, message } = await transferSlot(shelf, selected.value, targetSlotId.value);

	if (code === HTTP_CODE.NO_CONTENT) {
		showTransfer.value = false;
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch(
	() => shelf.id,
	() => {
		showDialog.value = false;
		showTransfer.value = false;
		selected.value = undefined;
	},
);
</script>

<template>
	<div class="flex-y gap-4">
		<div class="flex-center-x justify-between">
			<div class="flex-center-x gap-2">
				<Icon icon="mdi:view-grid-outline" class="text-primary" />
				<span class="font-semibold">{{ shelf.code }} · {{ shelf.name }}</span>
				<Tag size="small" type="primary" :content="shelf.category" round />
			</div>

			<div class="flex-center-x gap-3 text-sm text-gray-400">
				<span>{{ shelf.layers }} 层 × {{ shelf.columns }} 列</span>
				<span>已占用 {{ occupiedCount }} / {{ shelf.layers * shelf.columns }}</span>
			</div>
		</div>

		<div class="flex-center-x gap-2 text-xs text-gray-400">
			<Icon icon="mdi:arrow-up" />
			<span>最上方为第 {{ shelf.layers }} 层，最下方为第 1 层</span>
		</div>

		<div class="flex-y gap-3">
			<div v-for="row in rows" :key="row.layer" class="flex items-stretch gap-2">
				<div class="flex-center w-14 shrink-0 rounded-lg bg-neutral-100 text-xs text-gray-400">
					第 {{ row.layer }} 层
				</div>

				<div
					class="grid flex-1 gap-3"
					:style="{ gridTemplateColumns: `repeat(${shelf.columns}, minmax(0, 1fr))` }"
				>
					<button
						v-for="cell in row.cells"
						:key="cell.id"
						type="button"
						class="flex-y min-h-24 gap-1 rounded-lg border p-3 text-left transition"
						:class="
							cell.skuId === undefined
								? 'border-dashed border-neutral-300 bg-neutral-50 hover:border-primary hover:bg-primary/5'
								: 'border-primary/30 bg-primary/5 hover:border-primary'
						"
						@click="openSlot(cell)"
					>
						<div class="flex-center-x justify-between text-xs text-gray-400">
							<span class="font-mono">{{ cell.code }}</span>
							<span>{{ cell.column }} 列</span>
						</div>

						<template v-if="cell.skuId === undefined">
							<span class="text-sm text-gray-400">空闲</span>
						</template>

						<template v-else>
							<span class="line-clamp-2 text-sm font-semibold">{{ cell.name }}</span>
							<span class="line-clamp-1 text-xs text-gray-400">{{ cell.spec }}</span>
							<span class="text-sm text-primary">{{ cell.quantity }}{{ cell.unit }}</span>
						</template>
					</button>
				</div>
			</div>
		</div>

		<ElEmpty v-if="rows.every((row) => row.cells.length === 0)" description="该货架暂无库位" />

		<Dialog
			v-model="showDialog"
			:title="`库位 ${selected?.code ?? ''}`"
			width="520px"
			@submit="handleSubmit"
		>
			<div class="flex-y gap-3">
				<div class="flex-y gap-2 rounded-lg bg-neutral-50 p-3 text-sm">
					<div class="flex-center-x justify-between">
						<span class="text-gray-400">所属货架</span>
						<span>{{ shelf.code }} · {{ shelf.name }}</span>
					</div>
					<div class="flex-center-x justify-between">
						<span class="text-gray-400">绑定分类</span>
						<span>{{ shelf.category }}</span>
					</div>
					<div class="flex-center-x justify-between">
						<span class="text-gray-400">库位位置</span>
						<span>第 {{ selected?.layer }} 层 · 第 {{ selected?.column }} 列</span>
					</div>
				</div>

				<ElAlert :closable="false" show-icon type="info" :title="stockHint" />

				<Form
					:ref="COMPONENT_REF.FORM"
					:schema="slotSchema"
					:model="model"
					:rules="{ skuId: required('请选择需要上架的规格') }"
					label-width="90px"
				/>
			</div>

			<template #footer>
				<div class="flex-center-x justify-end gap-2">
					<Button
						v-if="isOccupied"
						type="warning"
						v-perm="PERMISSION_CODE.SHELF_EDIT"
						label="下架"
						@click="handleUnshelve"
					/>
					<Button
						v-if="isOccupied"
						v-perm="PERMISSION_CODE.SHELF_TRANSFER"
						label="调拨"
						@click="openTransfer"
					/>
					<Button
						v-if="isOccupied"
						type="danger"
						v-perm="PERMISSION_CODE.SHELF_EDIT"
						label="报损移出"
						@click="handleClear"
					/>
					<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showDialog = false" />

					<Button
						type="primary"
						v-perm="PERMISSION_CODE.SHELF_EDIT"
						:label="isOccupied ? '保存' : '上架'"
						@click="handleSubmit"
					/>
				</div>
			</template>
		</Dialog>

		<Dialog v-model="showTransfer" title="库位调拨" width="480px" @submit="handleTransfer">
			<div class="flex-y gap-3">
				<div class="flex-y gap-2 rounded-lg bg-neutral-50 p-3 text-sm">
					<div class="flex-center-x justify-between">
						<span class="text-gray-400">源库位</span>
						<span>{{ selected?.code }}</span>
					</div>
					<div class="flex-center-x justify-between">
						<span class="text-gray-400">商品 / 数量</span>
						<span>{{ selected?.name }} · {{ selected?.quantity }}{{ selected?.unit }}</span>
					</div>
				</div>

				<div class="flex-y gap-1">
					<span class="text-sm text-gray-500">目标库位</span>
					<Select v-model="targetSlotId" :options="transferOptions" :clearable="false" />
				</div>

				<ElAlert
					:closable="false"
					show-icon
					type="info"
					title="调拨只改变商品存放位置，不扣减库存数量；目标库位需与商品同品类。"
				/>
			</div>

			<template #footer>
				<div class="flex-center-x justify-end gap-2">
					<Button :label="BUTTON_ATTR.CANCEL.TEXT" @click="showTransfer = false" />
					<Button type="primary" label="确认调拨" :disabled="targetSlotId === 0" @click="handleTransfer" />
				</div>
			</template>
		</Dialog>
	</div>
</template>
