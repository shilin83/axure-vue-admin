interface User extends BaseModel {
	password?: string;
	account: string;
	name: string;
	phone: string;
	email: string;
	avatar: string;
	department: number;
	roles: number[];
}

/**
 * 初始化默认管理员用户
 *
 * 密码以摘要形式落库，避免明文存储；摘要由调用方在事务外计算后传入。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param department 所属部门主键
 * @param role 绑定角色主键
 * @param passwordHash 默认密码摘要
 *
 * @returns 无内容
 */
async function initUser(
	createdAt: Date,
	status: boolean,
	department: number,
	role: number,
	passwordHash: string,
): Promise<void> {
	await db.users.add({
		status,
		createdAt,
		department,
		roles: [role],
		name: "超管",
		account: DEFAULT_USER.ACCOUNT,
		password: passwordHash,
		email: `${DEFAULT_USER.ACCOUNT}${DEFAULT_USER.EMAIL_SUFFIX}`,
		phone: "13900000001",
		avatar: "circle-flags:cn",
	});
}

export type { User };
export { initUser };
