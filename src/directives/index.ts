import type { Directive } from "vue";

/** 元素上绑定的权限值与点击拦截函数，用于更新与卸载时读取 */
interface PermRecord {
	value: PermissionCode | PermissionCode[];
	handler: (event: Event) => void;
}

const { warning } = useNotification();

/** 缓存每个元素对应的权限记录，避免在 DOM 上挂载自定义属性 */
const RECORDS = new WeakMap<HTMLElement, PermRecord>();

/**
 * 判断当前登录用户是否拥有指定权限
 *
 * 超级管理员的全部权限来自角色种子中的权限全集，不在此处按角色 ID 硬编码放行，
 * 避免越权判断与权限变更失效。
 *
 * @param value 权限编码或权限编码列表（满足任一即可）
 *
 * @returns 有权限返回 true；未登录或无权限返回 false
 */
function hasPermission(value: Arrayable<PermissionCode>): boolean {
	const auth = getAuth() as Nullable<Auth>;

	if (auth === null) return false;

	const codes = Array.isArray(value) ? value : [value];

	return codes.some((code) => auth.permissions.includes(code));
}

/**
 * 按钮级权限指令：元素保留在页面中，点击时校验权限，无权限则拦截事件并提示
 *
 * 使用方式：
 * - 单个权限：`v-perm="PERMISSION_CODE.USER_ADD"`
 * - 多个权限（满足任一）：`v-perm="[PERMISSION_CODE.USER_ADD, PERMISSION_CODE.USER_EDIT]"`
 */
export const vPerm: Directive<HTMLElement, Nullable<Arrayable<PermissionCode>>> = {
	mounted(el, binding) {
		if (binding.value === null) return;

		const handler = (event: Event): void => {
			const record = RECORDS.get(el);
			if (record === undefined || hasPermission(record.value)) return;

			// 捕获阶段拦截，阻止按钮自身的 click 逻辑执行
			event.preventDefault();
			event.stopImmediatePropagation();
			warning("您没有该操作权限！");
		};

		// 以捕获方式监听，确保先于元素自身的点击处理函数执行
		el.addEventListener("click", handler, true);
		RECORDS.set(el, { value: binding.value, handler });
	},

	/**
	 * 权限值变化时同步到缓存，保证点击时按最新权限校验
	 *
	 * @param el 指令绑定的元素
	 * @param binding 指令绑定信息，value 为最新的权限编码
	 */
	updated(el, binding) {
		// 未绑定权限值时保持原缓存，避免误清除已有校验
		if (binding.value === null) return;

		const record = RECORDS.get(el);
		if (record !== undefined) record.value = binding.value;
	},

	unmounted(el) {
		const record = RECORDS.get(el);
		if (record === undefined) return;

		el.removeEventListener("click", record.handler, true);
		RECORDS.delete(el);
	},
};
