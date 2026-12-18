interface Department extends BaseModel {
	name: string;
}

/**
 * 初始化默认部门（技术部）
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 新增部门的主键
 */
async function initDepartment(createdAt: Date, status: boolean): Promise<number> {
	return db.departments.add({
		status,
		createdAt,
		name: "技术部",
	});
}

export type { Department };
export { initDepartment };
