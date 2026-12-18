<script setup lang="ts">
import type { ShelfProps } from "./types";

import Grid from "./Grid.vue";
import Write from "./Write.vue";

const { shelves, slots, inventories, goods, skus } = defineProps<ShelfProps>();
const writeRef = ref<CommonExpose<Shelf>>();
const activeId = ref<number>(0);

/** 当前选中的货架：未选中时默认取第一个启用货架 */
const activeShelf = computed<Shelf | undefined>(() => {
	return shelves.find((item) => item.id === activeId.value) ?? shelves.find((item) => item.status !== false);
});

/** 货架与库位汇总 */
const summary = computed(() => {
	const occupied = slots.filter((item) => item.skuId !== undefined);

	return {
		shelfCount: shelves.length,
		slotCount: slots.length,
		occupiedCount: occupied.length,
		skuCount: new Set(occupied.map((item) => item.skuId)).size,
		quantity: occupied.reduce((sum, item) => sum + item.quantity, 0),
	};
});

/**
 * 统计某货架的已占用库位数量
 *
 * @param shelfId 货架主键
 *
 * @returns 已占用库位数
 */
function occupiedOf(shelfId: number): number {
	return slots.filter((item) => item.shelfId === shelfId && item.skuId !== undefined).length;
}

/**
 * 统计某货架的库位总数
 *
 * @param shelfId 货架主键
 *
 * @returns 库位总数
 */
function slotTotalOf(shelfId: number): number {
	return slots.filter((item) => item.shelfId === shelfId).length;
}

/**
 * 计算货架占用百分比
 *
 * @param shelfId 货架主键
 *
 * @returns 占用百分比（0~100）
 */
function occupiedPercent(shelfId: number): number {
	const total = slotTotalOf(shelfId);

	return total === 0 ? 0 : Math.round((occupiedOf(shelfId) / total) * 100);
}
</script>

<template>
	<div class="flex-y gap-5 p-5">
		<section class="flex-center-x justify-between rounded-lg bg-white p-5">
			<div class="flex-center-x gap-2 text-sm text-gray-400">
				<Icon icon="mdi:shelves" />
				<span>货架管理</span>
			</div>

			<div class="flex-center-x gap-2">
				<Button
					type="warning"
					v-perm="PERMISSION_CODE.SHELF_EDIT"
					:label="BUTTON_ATTR.EDIT.TEXT"
					:icon="BUTTON_ATTR.EDIT.ICON"
					:disabled="activeShelf === undefined"
					@click="activeShelf !== undefined && writeRef?.open(activeShelf)"
				/>
				<Button
					type="primary"
					v-perm="PERMISSION_CODE.SHELF_ADD"
					:label="BUTTON_ATTR.ADD.TEXT"
					:icon="BUTTON_ATTR.ADD.ICON"
					@click="writeRef?.open()"
				/>
			</div>
		</section>

		<section class="grid-(~ cols-4) gap-5">
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">货架数</span>
				<span class="text-2xl font-semibold">{{ summary.shelfCount }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">库位总数</span>
				<span class="text-2xl font-semibold">{{ summary.slotCount }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">已占用库位</span>
				<span class="text-2xl font-semibold text-warning">{{ summary.occupiedCount }}</span>
			</div>
			<div class="flex-y gap-1 rounded-lg bg-white p-5">
				<span class="text-sm text-gray-400">在架 SKU / 上架数量</span>
				<span class="text-2xl font-semibold text-primary">
					{{ summary.skuCount }}
					<span class="text-sm text-gray-400">/ {{ summary.quantity }}</span>
				</span>
			</div>
		</section>

		<section class="flex items-stretch gap-5">
			<aside class="flex-y w-80 shrink-0 gap-3">
				<div class="flex-center-x justify-between px-1 text-sm">
					<span class="font-semibold">货架列表</span>
					<span class="text-xs text-gray-400">{{ shelves.length }} 个货架</span>
				</div>

				<button
					v-for="shelf in shelves"
					:key="shelf.id"
					type="button"
					class="flex-y gap-2 rounded-lg border bg-white p-3 text-left transition"
					:class="[
						activeShelf?.id === shelf.id ? 'border-primary shadow-sm' : 'border-neutral-200 hover:border-primary/60',
						shelf.status === false ? 'cursor-not-allowed opacity-50' : '',
					]"
					:disabled="shelf.status === false"
					@click="activeId = shelf.id"
				>
					<div class="flex-center-x justify-between">
						<div class="flex-center-x gap-2">
							<span class="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-sm font-semibold">
								{{ shelf.code }}
							</span>
							<span class="text-sm">{{ shelf.name }}</span>
						</div>

						<Tag v-if="shelf.status === false" size="small" type="info" content="停用" />
					</div>

					<div class="flex-center-x justify-between text-xs text-gray-400">
						<span>{{ shelf.category || "-" }}</span>
						<span>{{ occupiedOf(shelf.id) }} / {{ slotTotalOf(shelf.id) }}</span>
					</div>

					<ElProgress
						:percentage="occupiedPercent(shelf.id)"
						:show-text="false"
						:stroke-width="4"
						color="#409eff"
					/>
				</button>

				<ElEmpty v-if="shelves.length === 0" description="暂无货架，请先新增" :image-size="60" />
			</aside>

			<div class="min-w-0 flex-1 rounded-lg bg-white p-5">
				<Grid
					v-if="activeShelf !== undefined"
					:shelf="activeShelf"
					:shelves="shelves"
					:slots="slots"
					:inventories="inventories"
					:goods="goods"
					:skus="skus"
				/>

				<ElEmpty v-else description="请选择左侧货架" />
			</div>
		</section>
	</div>

	<Write ref="writeRef" />
</template>
