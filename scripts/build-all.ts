/**
 * 批量构建 src/views 下的全部 MPA 入口。
 *
 * 用法：
 *   bun run build:all                  // 构建 views 下所有入口
 *   bun run build:all department login // 只构建指定入口
 *
 * IIFE 格式不支持多入口产物，因此这里串行调用多次 vite build；
 * 构建前统一清空 dist，后续每次构建传入 clean=false 关闭各自的目录清理，避免产物被覆盖。
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const ROOT = process.cwd();
const VIEWS_DIR = resolve(ROOT, "src/views");
const DIST_DIR = resolve(ROOT, "dist");
const VITE_BIN = resolve(ROOT, "node_modules/.bin/vite");
const TSC_BIN = resolve(ROOT, "node_modules/.bin/vue-tsc");

/**
 * 执行子进程命令，继承当前终端输出。
 *
 * @param command 可执行文件绝对路径
 * @param args 命令参数
 * @param env 追加的环境变量
 * @throws 子进程启动失败或退出码非 0 时抛出，调用方据此中断后续构建
 */
function run(command: string, args: string[], env: Record<string, string> = {}): Promise<void> {
	return new Promise((done, fail) => {
		const child = spawn(command, args, {
			cwd: ROOT,
			stdio: "inherit",
			env: { ...process.env, ...env },
		});
		child.on("error", fail);
		child.on("exit", (code) => {
			if (code === 0) {
				done();
				return;
			}
			fail(new Error(`${command} ${args.join(" ")} 退出码 ${code}`));
		});
	});
}

/**
 * 扫描 views 目录，返回所有包含 main.ts 的入口名。
 *
 * @returns 按字母排序的入口名列表
 */
async function collectEntries(): Promise<string[]> {
	const dirs = await readdir(VIEWS_DIR, { withFileTypes: true });
	return dirs
		.filter((dir) => dir.isDirectory() && existsSync(resolve(VIEWS_DIR, dir.name, "main.ts")))
		.map((dir) => dir.name)
		.sort();
}

const allEntries = await collectEntries();
const args = process.argv.slice(2);

// 校验显式传入的入口名，避免拼写错误时静默跳过构建
const unknown = args.filter((name) => !allEntries.includes(name));
if (unknown.length > 0) {
	console.error(`未知入口：${unknown.join("、")}`);
	console.error(`可选入口：${allEntries.join("、")}`);
	process.exit(1);
}

const entries = args.length > 0 ? allEntries.filter((name) => args.includes(name)) : allEntries;

await rm(DIST_DIR, { recursive: true, force: true });
// 类型检查只需执行一次，避免每个入口重复跑 vue-tsc
await run(TSC_BIN, ["--noEmit"]);

for (const [index, entry] of entries.entries()) {
	console.log(`\n[${index + 1}/${entries.length}] 构建入口 ${entry}`);
	await run(VITE_BIN, ["build"], { entry, clean: "false" });
}

console.log(`\n构建完成，共 ${entries.length} 个入口：${entries.join("、")}`);
