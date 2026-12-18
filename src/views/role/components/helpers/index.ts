const INITIAL_ROLE: Role = {
	id: 0,
	name: "",
	status: true,
	menus: [],
	permissions: [],
};

const COLUMN_ROLE = {
	KEY: {
		NAME: "name",
		MENU: "menus",
		PERMISSION: "permissions",
	},
	LABEL: {
		NAME: "名称",
		MENU: "菜单",
		PERMISSION: "权限",
	},
} as const;

const UNIQUE_FIELDS = [
	{
		field: COLUMN_ROLE.KEY.NAME,
		label: COLUMN_ROLE.LABEL.NAME,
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
	const query = await db.roles.where(field).equals(value).toArray();

	return query.some((item) => item.id !== excludeId);
}

/**
 * 获取已分配的角色 ID 列表
 *
 * @returns 已分配的角色 ID 数组
 */
async function assignedRole(): Promise<number[]> {
	return (await db.users.orderBy("roles").uniqueKeys()) as number[];
}

/**
 * 新增角色
 *
 * @param data 角色数据
 *
 * @returns 新增结果响应
 */
async function createRole(data: Omit<Role, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, data[field])) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在`;
				return result;
			}
		}

		const id = await db.roles.add(data);
		await writeLog(id, MENU_PATH[MENU_KEY.ROLE], BUTTON_ATTR.ADD.TEXT);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新角色
 *
 * @param id 角色 ID
 * @param data 角色数据
 *
 * @returns 更新结果响应
 */
async function updateRole(id: number, data: Omit<Role, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.roles.get(id);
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

		await db.roles.update(id, data);
		await writeLog(id, MENU_PATH[MENU_KEY.ROLE], BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, data));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 删除角色
 *
 * @param id 角色 ID
 *
 * @returns 删除结果响应
 */
async function deleteRole(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.roles.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 角色被用户引用时删除会让用户失去权限归属，需先解除分配
		const assigned = await db.users.where("roles").equals(id).count();
		if (assigned > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该角色已分配给用户，无法删除！";

			return result;
		}

		await db.roles.delete(id);
		await writeLog(id, MENU_PATH[MENU_KEY.ROLE], "删除角色");

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "角色已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export { COLUMN_ROLE, INITIAL_ROLE, assignedRole, createRole, updateRole, deleteRole };
