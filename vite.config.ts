import Vue from "@vitejs/plugin-vue";
import VueJsx from "@vitejs/plugin-vue-jsx";
import { resolve } from "path";
import UnoCSS from "unocss/vite";
import AutoImport from "unplugin-auto-import/vite";
import { ElementPlusResolver } from "unplugin-vue-components/resolvers";
import Components from "unplugin-vue-components/vite";
import { defineConfig } from "vite";
import VueDevTools from "vite-plugin-vue-devtools";

const root = process.cwd();
const entryName = process.env["entry"] ?? "login";
const basePath = pathResolve("src/views");

const allEntries: Record<string, string> = {
	[entryName]: pathResolve(`${basePath}/${entryName}/main.ts`),
};

function pathResolve(dir: string): string {
	return resolve(root, dir);
}

export default defineConfig({
	appType: "mpa",
	root: `${basePath}`,
	plugins: [
		VueDevTools(),
		Vue(),
		VueJsx(),
		UnoCSS(),
		AutoImport({
			vueTemplate: true,
			resolvers: [ElementPlusResolver()],
			dts: pathResolve("src/types/auto-imports.d.ts"),
			include: [/\.[t]sx?$/, /\.vue$/],
			imports: [
				"vue",
				{
					dexie: ["liveQuery"],
				},
				{
					"@/components/Icon/Icon.vue": [["default", "Icon"]],
				},
				{
					"@vueuse/rxjs": ["from", "useObservable"],
				},
				{
					"element-plus/es": [
						"ElTooltip",
						"ElLink",
						"ElText",
						"ElImage",
						"ElCheckbox",
						"ElCheckboxGroup",
						"ElInputNumber",
						"ElDatePicker",
					],
				},
			],
			dirs: [
				pathResolve("src/components/**"),
				pathResolve("src/responses/**"),
				pathResolve("src/constants/**"),
				pathResolve("src/models/**"),
				pathResolve("src/hooks/**"),
				pathResolve("src/utils/**"),
			],
		}),
		Components({
			directives: true,
			dirs: [pathResolve("src/components")],
			dts: pathResolve("src/types/components.d.ts"),
			resolvers: [
				ElementPlusResolver({
					directives: true,
				}),
				{
					type: "directive",
					resolve: (name) => {
						if (name === "Perm") {
							return {
								name: "vPerm",
								from: pathResolve("src/directives"),
							};
						}
						return;
					},
				},
			],
		}),
	],
	resolve: {
		alias: {
			"@": pathResolve("src"),
		},
	},
	build: {
		// 批量构建（scripts/build-all.ts）时由脚本统一清空 dist，单次构建传入 clean=false 避免互相覆盖
		emptyOutDir: process.env["clean"] !== "false",
		chunkSizeWarningLimit: 4096,
		rolldownOptions: {
			input: allEntries[entryName],
			output: {
				dir: `${root}/dist`,
				format: "iife",
				entryFileNames: `${entryName}.js`,
				minify: {
					compress: {
						dropConsole: true,
						dropDebugger: true,
					},
				},
			},
		},
	},
	server: {
		open: `${entryName}/`,
	},
});
