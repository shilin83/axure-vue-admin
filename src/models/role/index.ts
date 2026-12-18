interface Role extends BaseModel {
	name: string;
	menus: number[];
	permissions: number[];
}

/**
 * 初始化超级管理员角色，默认拥有全部菜单与权限
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param menus 菜单主键列表
 * @param permissions 权限主键列表
 *
 * @returns 新增角色的主键
 */
async function initRole(createdAt: Date, status: boolean, menus: number[], permissions: number[]): Promise<number> {
	return db.roles.add({
		status,
		createdAt,
		menus,
		permissions,
		name: "超级管理员",
	});
}

export type { Role };
export { initRole };
