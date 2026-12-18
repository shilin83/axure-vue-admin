<script setup lang="ts">
import List from "./List.vue";

/** 单次加载的日志条数：日志只增不减，一次性全量读取会随使用时间线性变慢 */
const LOG_PAGE_SIZE = 500;

/** 当前读取上限，点击「加载更多」按页扩大 */
const limit = ref<number>(LOG_PAGE_SIZE);
const logs = ref<Log[]>([]);
const total = ref<number>(0);
const { error, success } = useMessage();

/**
 * 按当前上限读取最新日志并同步总数
 *
 * 日志按主键倒序读取，先取最新一页，避免历史日志量增长后首屏卡顿。
 *
 * @returns 无内容
 */
async function load(): Promise<void> {
	try {
		const [rows, count] = await Promise.all([db.logs.reverse().limit(limit.value).toArray(), db.logs.count()]);

		logs.value = rows;
		total.value = count;
	} catch (e) {
		console.error(e);
	}
}

/** 扩大读取上限，加载更早的日志 */
async function loadMore(): Promise<void> {
	limit.value += LOG_PAGE_SIZE;

	await load();
}

/**
 * 导出当前已加载并筛选后的日志为 Excel
 *
 * @param rows 列表当前展示的日志
 *
 * @returns 无内容
 */
async function handleExport(rows: Log[]): Promise<void> {
	try {
		await exportExcel({
			fileName: "操作日志",
			sheetName: "操作日志",
			columns: [
				{ header: "编号", key: "id", width: 10 },
				{ header: "业务类型", key: "bizType", width: 20 },
				{ header: "操作类型", key: "operateType", width: 22 },
				{ header: "操作人", key: "operatorName", width: 16 },
				{ header: "操作时间", key: "operateTime", width: 22 },
			],
			rows: rows.map((row) => ({
				id: row.id,
				bizType: row.bizType,
				operateType: row.operateType,
				operatorName: row.operatorName,
				operateTime: formatDate(row.operateTime),
			})),
		});
	} catch {
		error("导出失败，请重试！");
	}
}

/**
 * 清空全部操作日志
 *
 * 清空后补写一条「清空日志」记录，保证"谁在什么时候清了多少条"可追溯，
 * 而不是把审计痕迹一并抹掉。
 *
 * @returns 无内容
 */
async function handleClear(): Promise<void> {
	try {
		await useMessageBox().confirm("清空后不可恢复，确定清空全部操作日志吗？");
	} catch {
		return;
	}

	try {
		const total = await db.logs.count();

		await db.logs.clear();
		await writeLog(0, "操作日志", "清空日志", { before: { total }, after: { total: 0 } });
		success(`已清空 ${total} 条操作日志！`);

		await load();
	} catch {
		error("清空失败，请重试！");
	}
}

onMounted(load);
</script>

<template>
	<Layout :active="MENU_KEY.LOG">
		<List
			:data="logs"
			:has-more="logs.length < total"
			@load-more="loadMore"
			@export="handleExport"
			@clear="handleClear"
		/>
	</Layout>
</template>
