const INITIAL_DEPARTMENT: Department = {
	id: 0,
	name: "",
	status: true,
};

const COLUMN_DEPARTMENT = {
	KEY: {
		NAME: "name",
	},
	LABEL: {
		NAME: "名称",
	},
} as const;

const UNIQUE_FIELDS = [
	{
		field: COLUMN_DEPARTMENT.KEY.NAME,
		label: COLUMN_DEPARTMENT.LABEL.NAME,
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
	const query = await db.departments.where(field).equals(value).toArray();

	return query.some((item) => item.id !== excludeId);
}

/**
 * 获取已分配的部门 ID 列表
 *
 * @returns 已分配部门 ID 数组
 */
async function assignedDepartment(): Promise<number[]> {
	return (await db.users.orderBy(MENU_KEY.DEPARTMENT).uniqueKeys()) as number[];
}

/**
 * 新增部门
 *
 * @param data 部门数据
 *
 * @returns 新增结果响应
 */
async function createDepartment(data: Omit<Department, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, data[field])) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在`;
				return result;
			}
		}

		const id = await db.departments.add(data);
		await writeLog(id, MENU_PATH[MENU_KEY.DEPARTMENT], BUTTON_ATTR.ADD.TEXT);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新部门
 *
 * @param id 部门 ID
 * @param data 部门数据
 *
 * @returns 更新结果响应
 */
async function updateDepartment(id: number, data: Omit<Department, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.departments.get(id);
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

		await db.departments.update(id, data);
		await writeLog(id, MENU_PATH[MENU_KEY.DEPARTMENT], BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, data));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 删除部门
 *
 * @param id 部门 ID
 *
 * @returns 删除结果响应
 */
async function deleteDepartment(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.departments.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 部门下仍有用户时删除会产生悬空的部门引用，需先调整人员归属
		const assigned = await db.users.where(MENU_KEY.DEPARTMENT).equals(id).count();
		if (assigned > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该部门下存在用户，无法删除！";

			return result;
		}

		await db.departments.delete(id);
		await writeLog(id, MENU_PATH[MENU_KEY.DEPARTMENT], "删除部门");

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "部门已删除！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	COLUMN_DEPARTMENT,
	INITIAL_DEPARTMENT,
	assignedDepartment,
	createDepartment,
	updateDepartment,
	deleteDepartment,
};
