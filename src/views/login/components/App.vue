<script setup lang="tsx">
import type { CaptchaExpose, LoginForm } from "./types";

import { useTimeoutFn } from "@vueuse/core";

import Animated from "./Animated.vue";
import Captcha from "./Captcha.vue";

const { error, success } = useMessage();
const { info, warning } = useNotification();
const isLoading = ref<boolean>(false);
const isTyping = ref<boolean>(false);
const showPassword = ref<boolean>(false);
const loginType = ref<UserType>("employee");
const captchaCode = ref<string>("");
const captchaRef = ref<CaptchaExpose>();
const formRef = useTemplateRef<FormExpose>(COMPONENT_REF.FORM);

const model = reactive<LoginForm>({
	account: "",
	password: "",
	captcha: "",
});

const rules = {
	account: required(),
	password: required(),
	captcha: required(),
};

const schema = computed<FormSchema[]>(() => [
	{
		field: "account",
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: loginType.value === "supplier" ? "supplier_1" : DEFAULT_USER.ACCOUNT,
			on: {
				blur: () => (isTyping.value = false),
				focus: () => (isTyping.value = true),
			},
			slots: {
				prefix: () => <Icon icon="mdi:account-outline" />,
			},
		},
	},
	{
		field: "password",
		component: COMPONENT_NAME.INPUT,
		componentProps: {
			placeholder: DEFAULT_USER.PASSWORD,
			type: showPassword.value ? "text" : "password",
			slots: {
				prefix: () => <Icon icon="mdi:lock-outline" />,
				suffix: () => (
					<Icon
						class="ml-1 cursor-pointer"
						icon={model.password.length > 0 ? (showPassword.value ? "mdi:eye-outline" : "mdi:eye-off-outline") : ""}
						onClick={() => (showPassword.value = !showPassword.value)}
					/>
				),
			},
		},
	},
	{
		field: "captcha",
		customRender: () => (
			<div class="flex-center-x w-full justify-between gap-1">
				<Input v-model={model.captcha} slots={{ prefix: () => <Icon icon="mdi:shield-check-outline" /> }} />
				<Captcha ref={captchaRef} onChange={(code) => (captchaCode.value = code)} />
			</div>
		),
	},
	{
		field: "submit",
		customRender: () => (
			<Button class="w-full" type="primary" label="登 录" loading={isLoading.value} onClick={handleSubmit} />
		),
	},
	...(loginType.value === "supplier"
		? []
		: [
				{
					field: "reset",
					customRender: () => (
						<Button class="w-full" label="重置数据库" loading={isLoading.value} onClick={handleReset} />
					),
				},
			]),
]);

/**
 * 重置数据库
 *
 * @returns 无内容
 */
function handleReset(): void {
	isLoading.value = true;
	info("数据库已重置！");

	useTimeoutFn(
		() =>
			deleteDexie().then(() => {
				removeAuth();
				isLoading.value = false;
				window.location.reload();
			}),
		DELAY_TIME,
	);
}

/**
 * 提交登录
 *
 * @returns 无内容
 */
async function handleSubmit(): Promise<void> {
	if (formRef.value === null) return;
	if (!(await formRef.value.validate())) return;

	try {
		isLoading.value = true;

		const { account, password } = model;
		if (model.captcha.toLowerCase() !== captchaCode.value.toLowerCase()) {
			error("验证码错误！");
			return;
		}

		const { code, data, message } = await handleLogin(account, password);
		if (code !== HTTP_CODE.OK || data === null) {
			error(message);
			return;
		}

		useTimeoutFn(() => {
			setAuth(data);
			redirectPage(loginType.value === "supplier" ? MENU_KEY.MY_HOME : MENU_KEY.HOME);
		}, DELAY_TIME);
		success(message);
	} finally {
		useTimeoutFn(() => {
			isLoading.value = false;
			captchaRef.value?.refresh();
			formRef.value?.resetFields();
		}, DELAY_TIME);
	}
}

/**
 * 登录：按当前页签身份到对应账号表校验
 *
 * @param account 账号
 * @param password 密码
 *
 * @returns 登录结果响应，包含用户、角色、菜单及权限信息
 */
async function handleLogin(account: string, password: string): Promise<ResponseApi<Auth>> {
	try {
		const result =
			loginType.value === "supplier" ? await loginSupplier(account, password) : await loginEmployee(account, password);

		if (result.code === HTTP_CODE.OK) result.message = "登录成功！页面自动跳转...";

		return result;
	} catch {
		const result = responseData<Auth>();

		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;

		return result;
	}
}

/**
 * 员工登录：查询用户并汇总其角色、菜单与权限
 *
 * @param account 账号
 * @param password 密码
 *
 * @returns 鉴权信息响应，账号不存在、停用时返回对应错误
 */
async function loginEmployee(account: string, password: string): Promise<ResponseApi<Auth>> {
	const result = responseData<Auth>();
	// 口令以 SHA-256 摘要比对，禁止明文查询与明文落库
	const passwordHash = await hashPassword(password);
	const user = await db.users.where("account").equals(account).first();

	if (user === undefined || user.password !== passwordHash) {
		result.code = HTTP_CODE.UNAUTHORIZED;
		result.message = "账号或密码错误！";

		return result;
	}

	// 停用账号不得登录，避免离职人员继续操作系统数据
	if (user.status === false) {
		result.code = HTTP_CODE.FORBIDDEN;
		result.message = "该账号已停用，请联系管理员！";

		return result;
	}

	const menus = await db.menus.toArray();
	const permissions = await db.permissions.toArray();
	// 角色存储的是「菜单/权限主键」，必须按角色内的主键集合展开后再反查编码，
	// 之前按「角色主键 = 权限主键」比对会让非超管账号几乎拿不到权限
	const roleList = await db.roles.bulkGet(user.roles);
	const menuIds = new Set(roleList.flatMap((role) => role?.menus ?? []));
	const permissionIds = new Set(roleList.flatMap((role) => role?.permissions ?? []));

	result.data = {
		supplierId: 0,
		employeeId: user.id,
		name: user.name,
		avatar: user.avatar,
		roles: user.roles,
		menus: menus.filter((item) => menuIds.has(item.id)).map((item) => item.code),
		permissions: permissions.filter((item) => permissionIds.has(item.id)).map((item) => item.code),
	};

	return result;
}

/**
 * 供应商登录：查询供应商账号并关联供应商名称，供应商暂不参与菜单与权限控制
 *
 * @param account 账号
 * @param password 密码
 *
 * @returns 鉴权信息响应，账号或供应商停用、非合作状态时返回对应错误
 */
async function loginSupplier(account: string, password: string): Promise<ResponseApi<Auth>> {
	const result = responseData<Auth>();
	const passwordHash = await hashPassword(password);
	const user = await db.supplierUsers.where("account").equals(account).first();

	if (user === undefined || user.password !== passwordHash) {
		result.code = HTTP_CODE.UNAUTHORIZED;
		result.message = "账号或密码错误！";

		return result;
	}

	if (user.status === false) {
		result.code = HTTP_CODE.FORBIDDEN;
		result.message = "该供应商账号已停用，请联系采购员！";

		return result;
	}

	const supplier = await db.suppliers.get(user.supplierId);

	if (supplier === undefined) {
		result.code = HTTP_CODE.UNAUTHORIZED;
		result.message = "账号或密码错误！";

		return result;
	}

	// 仅「合作」状态的供应商可进入门户处理报价与订单，停用、待审与终止状态一律拦截
	if (supplier.state !== SUPPLIER_INFO.STATE[1]) {
		result.code = HTTP_CODE.FORBIDDEN;
		result.message = `贵司当前为「${supplier.state}」状态，暂不可登录门户！`;

		return result;
	}

	result.data = {
		employeeId: 0,
		supplierId: user.supplierId,
		name: supplier.name,
		avatar: user.avatar,
		roles: [],
		menus: [],
		permissions: [],
	};

	return result;
}

watch(loginType, () => {
	formRef.value?.resetFields();
	captchaRef.value?.refresh();
});

onBeforeMount(async () => {
	const auth = getAuthNullable();
	if (auth === null) {
		try {
			await initDexie();
		} catch (e) {
			if (e instanceof Error) warning(`${e.message}，请重置数据库！`);
		}
	}
});
</script>

<template>
	<div class="full-screen bg-gray flex overflow-hidden">
		<div class="flex-center lt-lg:hidden w-1/2">
			<Animated :isTyping="isTyping" :showPassword="showPassword" :passwordLength="model.password.length" />
		</div>

		<div class="flex-(1 center) lg:bg-white">
			<div class="flex-y w-100 rounded-lg bg-white p-5">
				<Icon icon="logos:google-workspace" width="360" height="36" />

				<ElTabs
					:model-value="loginType"
					stretch
					@tab-change="(name: string | number) => (loginType = name === 'employee' ? 'employee' : 'supplier')"
				>
					<ElTabPane label="员工登录" name="employee" />
					<ElTabPane label="供应商登录" name="supplier" />

					<Form :ref="COMPONENT_REF.FORM" :schema="schema" :model="model" :rules="rules" size="large" />
				</ElTabs>
			</div>
		</div>
	</div>
</template>
