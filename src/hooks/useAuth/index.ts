import { StorageSerializers, useLocalStorage } from "@vueuse/core";

interface Auth {
	employeeId: number;
	supplierId: number;
	name: string;
	avatar: string;
	roles: number[];
	menus: MenuKey[];
	permissions: PermissionCode[];
}

const authState = useLocalStorage<Auth>("auth", null, {
	serializer: StorageSerializers.object,
});

/**
 * 获取当前登录用户的认证信息（要求已登录）
 *
 * 仅供登录后页面内的业务逻辑使用；页面级守卫请改用 getAuthNullable，
 * 因为 localStorage 中的登录态可能已被清除（过期、手动清理、隐私模式），
 * 此时直接读取字段会得到 undefined 并导致整页白屏。
 *
 * @returns 当前认证信息（Auth 对象）
 */
function getAuth(): Auth {
	return authState.value;
}

/**
 * 获取当前登录用户的认证信息（可空）
 *
 * 用于页面入口、布局与路由守卫等「未登录也必须正常渲染」的场景，
 * 未登录时返回 null，由调用方决定兜底值或跳转登录页。
 *
 * @returns 当前认证信息，未登录时为 null
 */
function getAuthNullable(): Nullable<Auth> {
	return authState.value;
}

/**
 * 设置当前登录用户的认证信息
 *
 * @param data 认证信息
 *
 * @returns 无内容
 */
function setAuth(data: Nullable<Auth>): void {
	authState.value = data ?? null;
}

/**
 * 清除当前登录用户的认证信息
 *
 * @returns 无内容
 */
function removeAuth(): void {
	authState.value = null;
}

export type { Auth };
export { getAuth, getAuthNullable, setAuth, removeAuth };
