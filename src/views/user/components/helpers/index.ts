const INITIAL_USER: User = {
	id: 0,
	department: 0,
	name: "",
	account: "",
	phone: "",
	email: "",
	avatar: "",
	roles: [],
	status: true,
};

const COLUMN_USER = {
	KEY: {
		NAME: "name",
		ACCOUNT: "account",
		EMAIL: "email",
		PHONE: "phone",
		AVATAR: "avatar",
		ROLES: "roles",
		DEPARTMENT: "department",
	},
	LABEL: {
		NAME: "姓名",
		ACCOUNT: "账号",
		EMAIL: "邮箱",
		PHONE: "手机号",
		AVATAR: "头像",
		ROLES: "角色",
		DEPARTMENT: "部门",
	},
} as const;

const UNIQUE_FIELDS = [
	{
		field: COLUMN_USER.KEY.ACCOUNT,
		label: COLUMN_USER.LABEL.ACCOUNT,
	},
	{
		field: COLUMN_USER.KEY.EMAIL,
		label: COLUMN_USER.LABEL.EMAIL,
	},
	{
		field: COLUMN_USER.KEY.PHONE,
		label: COLUMN_USER.LABEL.PHONE,
	},
] as const;

/**
 * 判断字段值是否已存在
 *
 * @param field 字段名
 * @param value 字段值
 * @param excludeId 需要排除 ID，(编辑时排除自身)
 *
 * @returns 存在返回 true，不存在返回 false
 */
async function fieldExist(
	field: (typeof UNIQUE_FIELDS)[number]["field"],
	value: string,
	excludeId?: number,
): Promise<boolean> {
	const query = await db.users.where(field).equals(value).toArray();

	return query.some((item) => item.id !== excludeId);
}

/**
 * 新增用户
 *
 * @param data 用户数据
 *
 * @returns 新增结果响应
 */
async function createUser(data: Omit<User, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, data[field])) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在`;
				return result;
			}
		}

		// 新建账号初始密码为系统默认密码，落库前统一转摘要，避免新用户无法登录
		const id = await db.users.add({
			...data,
			password: await hashPassword(DEFAULT_USER.PASSWORD),
		});
		await writeLog(id, MENU_PATH[MENU_KEY.USER], BUTTON_ATTR.ADD.TEXT);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新用户
 *
 * @param id 用户 ID
 * @param data 用户数据
 *
 * @returns 更新结果响应
 */
async function updateUser(id: number, data: Omit<User, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.users.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;
			return result;
		}

		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, data[field], id)) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在`;
				return result;
			}
		}

		await db.users.update(id, data);
		await writeLog(id, MENU_PATH[MENU_KEY.USER], BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, data));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 将指定用户的密码重置为系统默认密码
 *
 * @param id 用户 ID
 *
 * @returns 重置结果响应
 */
async function resetPassword(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.users.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;
		} else {
			await db.users.update(id, {
				password: await hashPassword(DEFAULT_USER.PASSWORD),
			});

			result.code = HTTP_CODE.NO_CONTENT;
			result.message = "密码已重置！";
		}
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 删除用户
 *
 * @param id 用户 ID
 *
 * @returns 删除结果响应
 */
async function deleteUser(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		// 默认超级管理员为种子数据，删除后系统将无法登录，直接拒绝
		if (id === 1) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "默认超级管理员不可删除！";

			return result;
		}

		// 当前登录账号删除自身会导致会话失效，同样拒绝
		if (id === getAuth().employeeId) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "不能删除当前登录账号！";

			return result;
		}

		const existing = await db.users.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		await db.users.delete(id);
		await writeLog(id, MENU_PATH[MENU_KEY.USER], "删除用户");

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "用户已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export { COLUMN_USER, INITIAL_USER, createUser, updateUser, resetPassword, deleteUser };
