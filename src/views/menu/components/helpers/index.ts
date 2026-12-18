const INITIAL_MENU: Menu = {
	id: 0,
	parentId: 0,
	code: "" as MenuKey,
	name: "",
	icon: "",
	status: true,
};

const COLUMN_MENU = {
	KEY: {
		CODE: "code",
		NAME: "name",
		ICON: "icon",
		PARENT: "parentId",
	},
	LABEL: {
		CODE: "标识",
		NAME: "名称",
		ICON: "图标",
		PARENT: "父级",
	},
} as const;

const UNIQUE_FIELDS = [
	{
		field: COLUMN_MENU.KEY.CODE,
		label: COLUMN_MENU.LABEL.CODE,
	},
	{
		field: COLUMN_MENU.KEY.NAME,
		label: COLUMN_MENU.LABEL.NAME,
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
	const query = await db.menus.where(field).equals(value).toArray();

	return query.some((item) => item.id !== excludeId);
}

/**
 * 获取已分配的菜单 ID 列表
 *
 * @returns 已分配菜单 ID 数组
 */
async function assignedMenu(): Promise<number[]> {
	return (await db.roles.orderBy("menus").uniqueKeys()) as number[];
}

/**
 * 新增菜单
 *
 * @param data 菜单数据
 *
 * @returns 新增结果响应
 */
async function createMenu(data: Omit<Menu, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, data[field])) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在`;
				return result;
			}
		}

		const id = await db.menus.add(data);
		await writeLog(id, MENU_PATH[MENU_KEY.MENU], BUTTON_ATTR.ADD.TEXT);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新菜单
 *
 * @param id 菜单 ID
 * @param data 菜单数据
 *
 * @returns 更新结果响应
 */
async function updateMenu(id: number, data: Omit<Menu, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.menus.get(id);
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

		await db.menus.update(id, data);
		await writeLog(id, MENU_PATH[MENU_KEY.MENU], BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, data));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 删除菜单
 *
 * @param id 菜单 ID
 *
 * @returns 删除结果响应
 */
async function deleteMenu(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.menus.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 存在子菜单时删除会让子树失去父级，必须先自底向上清理
		const children = await db.menus.where(COLUMN_MENU.KEY.PARENT).equals(id).count();
		if (children > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请先删除子菜单！";

			return result;
		}

		// 菜单与角色是多对多引用，同事务内先解除角色关联再删除，避免角色残留失效主键
		await db.transaction("rw", db.menus, db.roles, async () => {
			const roles = await db.roles.toArray();

			for (const role of roles) {
				if (!role.menus.includes(id)) continue;

				await db.roles.update(role.id, {
					menus: role.menus.filter((item) => item !== id),
				});
			}

			await db.menus.delete(id);
		});

		await writeLog(id, MENU_PATH[MENU_KEY.MENU], "删除菜单");

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "菜单已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export { COLUMN_MENU, INITIAL_MENU, assignedMenu, createMenu, updateMenu, deleteMenu };
