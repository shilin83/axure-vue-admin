const INITIAL_PERMISSION: Permission = {
	id: 0,
	parentId: 0,
	code: "" as PermissionCode,
	name: "",
	status: true,
};

const COLUMN_PERMISSION = {
	KEY: {
		CODE: "code",
		NAME: "name",
		PARENT: "parentId",
	},
	LABEL: {
		CODE: "标识",
		NAME: "名称",
		PARENT: "父级",
	},
} as const;

const UNIQUE_FIELDS = [
	{
		field: COLUMN_PERMISSION.KEY.CODE,
		label: COLUMN_PERMISSION.LABEL.CODE,
	},
	{
		field: COLUMN_PERMISSION.KEY.NAME,
		label: COLUMN_PERMISSION.LABEL.NAME,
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
	const query = await db.permissions.where(field).equals(value).toArray();

	return query.some((item) => item.id !== excludeId);
}

/**
 * 获取已分配的权限 ID 列表
 *
 * @returns 已分配权限 ID 数组
 */
async function assignedPermission(): Promise<number[]> {
	return (await db.roles.orderBy("permissions").uniqueKeys()) as number[];
}

/**
 * 新增权限
 *
 * @param data 权限数据
 *
 * @returns 新增结果响应
 */
async function createPermission(data: Omit<Permission, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, data[field])) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在`;
				return result;
			}
		}

		const id = await db.permissions.add(data);
		await writeLog(id, MENU_PATH[MENU_KEY.PERMISSION], BUTTON_ATTR.ADD.TEXT);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新权限
 *
 * @param id 权限 ID
 * @param data 权限数据
 *
 * @returns 更新结果响应
 */
async function updatePermission(id: number, data: Omit<Permission, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.permissions.get(id);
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

		await db.permissions.update(id, data);
		await writeLog(id, MENU_PATH[MENU_KEY.PERMISSION], BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, data));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 删除权限
 *
 * @param id 权限 ID
 *
 * @returns 删除结果响应
 */
async function deletePermission(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.permissions.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 存在子权限时删除会让子树失去父级，必须先自底向上清理
		const children = await db.permissions.where(COLUMN_PERMISSION.KEY.PARENT).equals(id).count();
		if (children > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请先删除子权限！";

			return result;
		}

		// 权限与角色是多对多引用，同事务内先解除角色关联再删除，避免角色残留失效主键
		await db.transaction("rw", db.permissions, db.roles, async () => {
			const roles = await db.roles.toArray();

			for (const role of roles) {
				if (!role.permissions.includes(id)) continue;

				await db.roles.update(role.id, {
					permissions: role.permissions.filter((item) => item !== id),
				});
			}

			await db.permissions.delete(id);
		});

		await writeLog(id, MENU_PATH[MENU_KEY.PERMISSION], "删除权限");

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "权限已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	COLUMN_PERMISSION,
	INITIAL_PERMISSION,
	assignedPermission,
	createPermission,
	updatePermission,
	deletePermission,
};
