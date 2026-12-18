<script setup lang="tsx">
import type { ObjectiveStat } from "./helpers";
import type { WriteProps } from "./types";

import {
	COLUMN_PERFORMANCE,
	INITIAL_PERFORMANCE,
	LEVEL_TAG,
	PERFORMANCE_WEIGHT,
	calcTotal,
	createObjective,
	currentPeriod,
	fetchObjective,
	formatAccuracy,
	formatDeviation,
	getLevel,
	savePerformance,
} from "./helpers";

const { error, success } = useMessage();
const { suppliers } = defineProps<WriteProps>();
const showDialog = ref<boolean>(false);
const formRef = ref<FormExpose>();
const model = reactive<SupplierPerformance>(Object.assign({}, INITIAL_PERFORMANCE));
const objective = ref<ObjectiveStat>(createObjective());
const loading = ref<boolean>(false);
const isEdit = computed<boolean>(() => model.id !== 0);

// 异步统计可能出现先发后至，用自增令牌丢弃过期结果
let requestToken = 0;

/** 仅「合作」状态供应商可发起考核 */
const supplierOptions = computed(() =>
	suppliers
		.filter((supplier) => supplier.state === SUPPLIER_INFO.STATE[1])
		.map((supplier) => ({
			id: supplier.id,
			label: supplier.name,
			value: supplier.id,
		})),
);

/** 当前选中的供应商 */
const currentSupplier = computed(() => suppliers.find((supplier) => supplier.id === model.supplierId));

/** 周期内存在已完成订单或履约异常时，交付履约分由履约数据自动计算 */
const deliveryAuto = computed<boolean>(
	() =>
		objective.value.deliveryTotalCount > 0 ||
		objective.value.deliveryRejectCount > 0 ||
		objective.value.deliveryOverdueCount > 0,
);

/** 周期内无任何业务数据时不允许发起考核 */
const hasBusiness = computed<boolean>(
	() =>
		objective.value.invitedCount > 0 ||
		objective.value.quotedCount > 0 ||
		objective.value.awardedCount > 0 ||
		objective.value.deliveryTotalCount > 0 ||
		objective.value.deliveryRejectCount > 0 ||
		objective.value.deliveryOverdueCount > 0,
);

/** 是否在更正历史周期：历史周期的重新考核只更新记录，不回写供应商等级 */
const isHistoricalEdit = computed<boolean>(() => isEdit.value && model.period !== currentPeriod());

/** 新增考核可选的最早周期：次月前 5 天允许补录上月，否则仅当前月 */
const minSelectablePeriod = computed(() => (dayjs().date() <= 5 ? dayjs().subtract(1, "month") : dayjs()));

/** 实际参与综合得分计算的交付履约分：自动模式取履约数据，否则取人工输入 */
const effectiveDeliveryScore = computed<number>(() =>
	deliveryAuto.value ? objective.value.deliveryScore : model.deliveryScore,
);

/** 交付履约分来源说明，区分自动计算、沿用历史人工分与新增默认分 */
const deliverySourceText = computed<string>(() => {
	if (deliveryAuto.value) return "按本周期订单自动计算";
	if (isEdit.value) return `沿用上次人工评分 ${model.deliveryScore} 分，可调整`;

	return "默认 80 分，可调整";
});

/** 五维加权综合得分，随人工分实时变化 */
const totalScore = computed<number>(() =>
	calcTotal({
		responseScore: objective.value.responseScore,
		awardScore: objective.value.awardScore,
		priceScore: objective.value.priceScore,
		deliveryScore: effectiveDeliveryScore.value,
		qualityScore: model.qualityScore,
	}),
);

/** 综合得分对应等级 */
const level = computed<SupplierLevel>(() => getLevel(totalScore.value));

/**
 * 获取维度权重百分比，用于展示固定权重
 *
 * @param key 维度字段
 *
 * @returns 权重百分比（整数）
 */
function weightPercent(key: (typeof PERFORMANCE_WEIGHT)[number]["key"]): number {
	return Math.round((PERFORMANCE_WEIGHT.find((item) => item.key === key)?.weight ?? 0) * 100);
}

const rules = {
	period: required("请选择考核周期"),
	supplierId: selected("请选择合作供应商"),
	deliveryScore: required("请填写交付履约得分"),
	qualityScore: required("请填写质量与服务得分"),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: COLUMN_PERFORMANCE.KEY.PERIOD,
		label: COLUMN_PERFORMANCE.LABEL.PERIOD,
		customRender: () => (
			<ElDatePicker
				v-model={model.period}
				type="month"
				value-format="YYYY-MM"
				placeholder="请选择考核周期"
				disabled={isEdit.value}
				disabled-date={(date: Date) =>
					dayjs(date).isBefore(minSelectablePeriod.value, "month") ||
					dayjs(date).isAfter(dayjs().endOf("month"), "day")
				}
				class="w-full"
			/>
		),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.SUPPLIER_ID,
		label: COLUMN_PERFORMANCE.LABEL.SUPPLIER_ID,
		customRender: () => (
			<Select
				v-model={model.supplierId}
				options={supplierOptions.value}
				disabled={isEdit.value}
				placeholder="请选择合作供应商"
			/>
		),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.DELIVERY,
		label: `${COLUMN_PERFORMANCE.LABEL.DELIVERY}（0-100）`,
		customRender: () => (
			<div class="w-full">
				<ElInputNumber
					v-model={model.deliveryScore}
					min={0}
					max={100}
					precision={0}
					disabled={deliveryAuto.value}
					class="w-full"
				/>
				<div class="mt-1 text-xs text-gray-400">{deliverySourceText.value}</div>
			</div>
		),
	},
	{
		field: COLUMN_PERFORMANCE.KEY.QUALITY,
		label: `${COLUMN_PERFORMANCE.LABEL.QUALITY}（0-100）`,
		customRender: () => (
			<ElInputNumber v-model={model.qualityScore} min={0} max={100} precision={0} class="w-full" />
		),
	},
	...(isEdit.value
		? [
				{
					field: "changeReason",
					label: "更正原因",
					component: COMPONENT_NAME.INPUT,
					componentProps: {
						type: "textarea",
						rows: 2,
						maxlength: 200,
						showWordLimit: true,
						placeholder: "请说明本次更正原因（不少于 10 个字）",
					},
				},
			]
		: []),
	{
		field: COLUMN_PERFORMANCE.KEY.REMARK,
		label: COLUMN_PERFORMANCE.LABEL.REMARK,
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: "textarea",
		},
	},
]);

/**
 * 按当前周期与供应商刷新客观指标
 *
 * @returns 无内容
 */
async function refreshObjective(): Promise<void> {
	if (model.supplierId === 0 || model.period === "") {
		objective.value = createObjective();
		return;
	}

	const token = ++requestToken;
	loading.value = true;

	try {
		const stats = await fetchObjective(model.supplierId, model.period);

		if (token === requestToken) {
			objective.value = stats;

			// 自动模式下同步交付分，保证输入框展示与参与计算的分值一致
			if (stats.deliveryTotalCount > 0 || stats.deliveryRejectCount > 0 || stats.deliveryOverdueCount > 0) {
				model.deliveryScore = stats.deliveryScore;
			}
		}
	} catch (e) {
		console.error(e);
	} finally {
		if (token === requestToken) loading.value = false;
	}
}

/**
 * 提交考核单（新增或重新考核）
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === undefined) return;
	if (!(await formRef.value.validate())) return;

	if (!hasBusiness.value) {
		error("该周期暂无业务数据，无需发起考核！");
		return;
	}

	if (isEdit.value && (model.changeReason ?? "").trim().length < 10) {
		error("重新考核需填写不少于 10 个字的更正原因！");
		return;
	}

	if (isEdit.value) {
		try {
			await useMessageBox().confirm(
				isHistoricalEdit.value
					? "历史周期更正仅更新考核记录，不回写供应商当前等级；且会覆盖原记录，确定提交吗？"
					: "重新考核会覆盖原考核记录并重新回写供应商等级，确定提交吗？",
			);
		} catch {
			return;
		}
	}

	const payload = toRaw(model) as SupplierPerformance;

	payload.deliveryScore = Number(payload.deliveryScore);
	payload.qualityScore = Number(payload.qualityScore);

	const { code, message } = await savePerformance(payload);

	if (code === HTTP_CODE.CREATED || code === HTTP_CODE.NO_CONTENT) {
		showDialog.value = false;
		success(message);
	} else {
		error(message);
	}
}

watch([() => model.supplierId, () => model.period], refreshObjective);

watch(showDialog, (open) => {
	if (!open) {
		requestToken++;
		Object.assign(model, INITIAL_PERFORMANCE, { period: currentPeriod() });
		objective.value = createObjective();
	}
});

defineExpose<CommonExpose<SupplierPerformance>>({
	/**
	 * 打开弹窗；传入行数据时为重新考核，否则为新增
	 */
	open: async (row?: SupplierPerformance) => {
		showDialog.value = true;
		requestToken++;
		Object.assign(model, INITIAL_PERFORMANCE, { period: currentPeriod() });
		objective.value = createObjective();

		if (row === undefined) return;

		Object.assign(model, row);
		await refreshObjective();
	},
});
</script>

<template>
	<Dialog
		v-model="showDialog"
		:title="isEdit ? '重新考核' : '新增考核'"
		width="900px"
		height="620px"
		@submit="handleSubmit"
	>
		<div class="flex-y gap-5">
			<ElAlert
				v-if="isHistoricalEdit"
				title="历史周期更正仅更新考核记录，不回写供应商当前等级"
				type="warning"
				:closable="false"
				show-icon
			/>

			<div class="flex-y gap-2">
				<div class="flex-center-x gap-2">
					<Icon icon="mdi:clipboard-account-outline" />
					<span class="font-semibold">考核对象</span>
				</div>
				<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" label-width="150px" />
			</div>

			<div class="flex-y gap-2">
				<div class="flex-center-x justify-between">
					<div class="flex-center-x gap-2">
						<Icon icon="mdi:chart-box-outline" />
						<span class="font-semibold">客观指标（按周期询价数据自动计算）</span>
					</div>
					<span v-if="loading" class="text-sm text-gray-400">统计中...</span>
				</div>

				<div class="grid grid-cols-4 gap-3 text-sm">
					<div class="rounded-lg bg-neutral-50 p-3">
						<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.INVITED }}</div>
						<div class="mt-1 text-lg font-semibold">{{ objective.invitedCount }}</div>
					</div>
					<div class="rounded-lg bg-neutral-50 p-3">
						<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.QUOTED }}</div>
						<div class="mt-1 text-lg font-semibold">{{ objective.quotedCount }}</div>
					</div>
					<div class="rounded-lg bg-neutral-50 p-3">
						<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.AWARDED }}</div>
						<div class="mt-1 text-lg font-semibold">{{ objective.awardedCount }}</div>
					</div>
					<div class="rounded-lg bg-neutral-50 p-3">
						<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DEVIATION }}</div>
						<div class="mt-1 text-lg font-semibold">{{ formatDeviation(objective.priceDeviation) }}</div>
					</div>
				</div>

				<div class="grid grid-cols-3 gap-3 text-sm">
					<div class="rounded-lg border border-solid border-neutral-200 p-3">
						<div class="text-gray-400">
							{{ COLUMN_PERFORMANCE.LABEL.RESPONSE }}（{{ weightPercent("responseScore") }}%）
						</div>
						<div class="mt-1 text-lg font-semibold text-primary">{{ objective.responseScore }}</div>
					</div>
					<div class="rounded-lg border border-solid border-neutral-200 p-3">
						<div class="text-gray-400">
							{{ COLUMN_PERFORMANCE.LABEL.AWARD_SCORE }}（{{ weightPercent("awardScore") }}%）
						</div>
						<div class="mt-1 text-lg font-semibold text-primary">{{ objective.awardScore }}</div>
					</div>
					<div class="rounded-lg border border-solid border-neutral-200 p-3">
						<div class="text-gray-400">
							{{ COLUMN_PERFORMANCE.LABEL.PRICE }}（{{ weightPercent("priceScore") }}%）
						</div>
						<div class="mt-1 text-lg font-semibold text-primary">{{ objective.priceScore }}</div>
					</div>
				</div>

				<div class="flex-y gap-2">
					<div class="flex-center-x gap-2 text-sm text-gray-400">
						<Icon icon="mdi:truck-check-outline" />
						<span>交付履约（按周期已完成采购订单自动计算）</span>
					</div>

					<div class="grid grid-cols-4 gap-3 text-sm">
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_TOTAL }}</div>
							<div class="mt-1 text-lg font-semibold">{{ objective.deliveryTotalCount }}</div>
						</div>
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_ON_TIME }}</div>
							<div class="mt-1 text-lg font-semibold">{{ objective.deliveryOnTimeCount }}</div>
						</div>
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_COMMIT_TOTAL }}</div>
							<div class="mt-1 text-lg font-semibold">{{ objective.deliveryCommitTotalCount }}</div>
						</div>
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_COMMIT_MET }}</div>
							<div class="mt-1 text-lg font-semibold">{{ objective.deliveryCommitMetCount }}</div>
						</div>
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_REJECT }}</div>
							<div class="mt-1 text-lg font-semibold text-danger">{{ objective.deliveryRejectCount }}</div>
						</div>
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_OVERDUE }}</div>
							<div class="mt-1 text-lg font-semibold text-danger">{{ objective.deliveryOverdueCount }}</div>
						</div>
						<div class="rounded-lg bg-neutral-50 p-3">
							<div class="text-gray-400">{{ COLUMN_PERFORMANCE.LABEL.DELIVERY_ACCURACY }}</div>
							<div class="mt-1 text-lg font-semibold">{{ formatAccuracy(objective.deliveryAccuracy) }}</div>
						</div>
						<div class="rounded-lg border border-solid border-neutral-200 p-3">
							<div class="text-gray-400">
								{{ COLUMN_PERFORMANCE.LABEL.DELIVERY }}（{{ weightPercent("deliveryScore") }}%）
							</div>
							<div class="mt-1 flex-center-x gap-2">
								<span class="text-lg font-semibold text-primary">{{ effectiveDeliveryScore }}</span>
								<Tag :type="deliveryAuto ? 'success' : 'info'" :content="deliveryAuto ? '自动' : '人工'" /><span class="ml-2 text-xs text-gray-400">{{ deliverySourceText }}</span>
							</div>
						</div>
					</div>

					<ElAlert
						v-if="!hasBusiness"
						title="该周期暂无询价、订单或履约异常数据，不建议发起考核"
						type="warning"
						:closable="false"
						show-icon
					/>
					<ElAlert
						v-else-if="!deliveryAuto"
						title="该周期暂无已完成订单，交付履约分需人工评分"
						type="info"
						:closable="false"
						show-icon
					/>
					<ElAlert
						v-else-if="objective.deliveryRejectCount + objective.deliveryOverdueCount > 0"
						:title="`拒单与逾期未发货每单扣 5 分（本次扣 ${Math.min(30, (objective.deliveryRejectCount + objective.deliveryOverdueCount) * 5)} 分，上限 30 分）`"
						type="error"
						:closable="false"
						show-icon
					/>
				</div>
			</div>

			<div class="flex-center-x justify-between rounded-lg bg-neutral-50 p-4">
				<div class="flex-y gap-1">
					<span class="text-sm text-gray-400">考核供应商</span>
					<span class="font-medium">{{ currentSupplier?.name ?? "-" }}</span>
				</div>
				<div class="flex-y items-end gap-1">
					<span class="text-sm text-gray-400">综合得分 / 等级</span>
					<div class="flex-center-x gap-2">
						<span class="text-2xl font-semibold text-primary">{{ totalScore.toFixed(1) }}</span>
						<Tag :type="LEVEL_TAG[level]" :content="level" />
					</div>
				</div>
			</div>
		</div>
	</Dialog>
</template>
