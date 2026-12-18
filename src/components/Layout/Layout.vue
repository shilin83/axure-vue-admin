<script setup lang="ts">
import "virtual:uno.css";

import type { BreadcrumbItem, ChangePassword, LayoutProps } from "./types";

import { useTimeoutFn } from "@vueuse/core";
import { zhCn } from "element-plus/es/locales";
import { intersectionBy, isPlainObject } from "es-toolkit";

const { error, success } = useNotification();
const { active } = defineProps<LayoutProps>();
/** 登录态可能已被清除（过期/手动清理），此处按可空读取，避免整页白屏 */
const auth = getAuthNullable();
const key = ref<number>(0);
const showDialog = ref<boolean>(false);
const showPassword = ref<boolean>(false);
const formRef = useTemplateRef<FormExpose>(COMPONENT_REF.FORM);

const model = reactive<ChangePassword>({
	newPassword: "",
	confirmPassword: "",
});

const rules = {
	newPassword: [
		{
			required: true,
			min: 6,
			message: "密码长度不能少于6位！",
		},
	],
	confirmPassword: [
		{
			required: true,
			validator: (_: unknown, value: string, callback: (error?: Error | string) => void) => {
				if (value !== model.newPassword) {
					callback(new Error("两次输入的密码不一致！"));
				} else {
					callback();
				}
			},
		},
	],
};

const schema = computed<FormSchema[]>(() => [
	{
		field: "newPassword",
		label: "新密码",
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: showPassword.value ? "text" : "password",
			showPassword: true,
		},
	},
	{
		field: "confirmPassword",
		label: "确认密码",
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			type: showPassword.value ? "text" : "password",
			showPassword: true,
		},
	},
]);

const allMenu = useObservable<Menu[], []>(
	from(liveQuery(async () => await db.menus.filter((item) => item.status === true).toArray())),
	{
		initialValue: [],
	},
);

/** 供应商与员工使用各自独立的菜单来源 */
const menuList = computed<Menu[]>(() => {
	if (auth === null) return [];
	if (auth.supplierId !== 0) return SUPPLIER_MENU;

	// 角色主键 1 为种子数据中的「超级管理员」，拥有全部菜单；
	// 其余员工按账号授权菜单与启用菜单取交集
	return auth.roles.includes(1)
		? allMenu.value
		: intersectionBy(allMenu.value, auth.menus, (item) => (isPlainObject(item) ? item.code : item));
});

const breadcrumbList = computed<BreadcrumbItem[]>(() => {
	if (auth === null) return [];

	const menus = auth.supplierId !== 0 ? SUPPLIER_MENU : allMenu.value;
	const result: BreadcrumbItem[] = [];

	let matched = menus.find((item) => item.code === active);
	while (matched !== undefined) {
		result.push({
			name: matched.name,
		});

		if (matched.parentId === 0) break;
		matched = menus.find((item) => item.id === matched?.parentId);
	}

	return result.reverse();
});

/**
 * 提交表单
 *
 * @returns 无内容
 */
async function handleSubmit(type: UserType): Promise<void> {
	if (formRef.value === null || auth === null) return;
	if (!(await formRef.value.validate())) return;

	try {
		const { code, message } = await changePassword(
			type === "employee" ? auth.employeeId : auth.supplierId,
			model.newPassword,
			type,
		);
		if (code === HTTP_CODE.NO_CONTENT) {
			useTimeoutFn(() => handleLogout(), DELAY_TIME);
			success(message);
		} else {
			error(message);
		}
	} finally {
		showDialog.value = false;
	}
}

/**
 * 跳转页面
 *
 * @param index 选中的菜单标识
 *
 * @returns 无内容
 */
function handleSelect(index: string): void {
	if (index !== active) {
		key.value++;
		redirectPage(index as MenuKey);
	}
}

/**
 * 退出系统确认框
 *
 * @returns 无内容
 */
function confirmLogout(): void {
	useMessageBox()
		.confirm("您确定退出系统吗？")
		.then(() => handleLogout())
		.catch(() => {});
}

/**
 * 退出登录
 *
 * @returns 无内容
 */
function handleLogout(): void {
	removeAuth();
	redirectPage(MENU_KEY.LOGIN);
}

/**
 * 修改密码
 *
 * @param id 用户ID
 * @param password 新密码
 *
 * @returns 响应数据
 */
async function changePassword(id: number, password: string, type: UserType): Promise<ResponseApi> {
	const result = responseData();

	try {
		if (type === "employee") {
			await db.users.update(id, {
				password: await hashPassword(password),
			});
		} else {
			await db.supplierUsers.update(id, {
				password: await hashPassword(password),
			});
		}

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "密码已修改，请重新登录！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

watch(
	() => showDialog.value,
	(bool) => {
		if (!bool) formRef.value?.resetFields();
	},
);

onBeforeMount(async () => {
	if (auth === null) {
		useTimeoutFn(() => handleLogout(), DELAY_TIME);
		useNotification().error("会话已过期，请重新登录！");
	} else if (auth.supplierId === 0 && active.startsWith("my")) {
		error("请使用供应商账号登录！");
		useTimeoutFn(() => redirectPage(MENU_KEY.LOGIN), DELAY_TIME);
	} else if (auth.employeeId === 0 && !active.startsWith("my")) {
		error("请使用员工账号登录！");
		useTimeoutFn(() => redirectPage(MENU_KEY.LOGIN), DELAY_TIME);
	}
});
</script>

<template>
	<div v-if="auth !== null" class="full-screen flex overflow-hidden">
		<aside class="border-r-(1 solid neutral-200) w-50">
			<div class="flex-center h-10">
				<Icon icon="logos:google-workspace" width="160" height="36" />
			</div>

			<ElScrollbar height="calc(100vh - 40px)">
				<ElMenu style="border-right: 0" :key="key" :default-active="active" @select="handleSelect" unique-opened>
					<template v-for="item in buildTree(menuList)">
						<ElSubMenu v-if="item.children !== undefined && item.children.length > 0" :index="item.code">
							<template #title>
								<Icon :icon="item.icon" />
								{{ item.name }}
							</template>
							<template v-for="child in item.children">
								<ElMenuItem :index="child.code">
									<Icon :icon="child.icon" />
									{{ child.name }}
								</ElMenuItem>
							</template>
						</ElSubMenu>
						<ElMenuItem v-else :index="item.code">
							<Icon :icon="item.icon" />
							{{ item.name }}
						</ElMenuItem>
					</template>
				</ElMenu>
			</ElScrollbar>
		</aside>

		<div class="flex-(1 y) min-w-0">
			<header class="flex-center-x border-b-(1 solid neutral-200) h-10 justify-between px-2">
				<ElBreadcrumb separator="/">
					<template v-for="(item, index) in breadcrumbList" :key="index">
						<ElBreadcrumbItem>{{ item.name }}</ElBreadcrumbItem>
					</template>
				</ElBreadcrumb>

				<ElDropdown class="h-full cursor-pointer" placement="bottom-end">
					<div class="flex-center-x gap-1">
						<Icon :icon="auth.avatar" class="h-5 w-5" />
						<span class="text-(sm neutral-600)">{{ auth.name }}</span>
					</div>
					<template #dropdown>
						<ElDropdownMenu>
							<ElDropdownItem @click="showDialog = true">修改密码</ElDropdownItem>
							<ElDropdownItem @click="confirmLogout">退出系统</ElDropdownItem>
						</ElDropdownMenu>
					</template>
				</ElDropdown>
			</header>

			<main class="flex-1 bg-neutral-100">
				<ElScrollbar height="calc(100vh - 80px)">
					<ElConfigProvider :locale="zhCn">
						<slot />
					</ElConfigProvider>
				</ElScrollbar>
			</main>

			<footer class="flex-center text-(sm neutral-600) border-t-(1 solid neutral-200) h-10">
				<span>Copyright MIT © {{ dayjs().year() }} Axure</span>
			</footer>
		</div>
	</div>

	<Dialog
		v-if="auth !== null"
		v-model="showDialog"
		title="修改密码"
		@submit="handleSubmit(auth.supplierId !== 0 ? 'supplier' : 'employee')"
	>
		<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" />
	</Dialog>
</template>

<style scoped>
:deep(.el-breadcrumb__inner) {
	font-weight: 900;
}

.el-menu svg {
	margin-right: 10px;
}
</style>
