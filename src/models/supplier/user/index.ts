interface SupplierUser extends BaseModel {
	supplierId: number;
	account: string;
	password: string;
	avatar: string;
}

/**
 * 构造供应商门户账号：账号由供应商 ID 派生，密码使用默认密码摘要
 *
 * @param supplierId 供应商 ID
 * @param status 账号启用状态
 * @param createdAt 创建时间
 * @param passwordHash 默认密码摘要
 *
 * @returns 不含主键的供应商账号
 */
function buildSupplierUser(
	supplierId: number,
	status: boolean,
	createdAt: Date,
	passwordHash: string,
): Omit<SupplierUser, PrimaryKey> {
	return {
		supplierId,
		status,
		createdAt,
		account: `supplier_${supplierId}`,
		password: passwordHash,
		avatar: "circle-flags:cn",
	};
}

async function initSupplierUser(
	createdAt: Date,
	status: boolean,
	supplierId: number,
	passwordHash: string,
): Promise<void> {
	await db.supplierUsers.add(buildSupplierUser(supplierId, status, createdAt, passwordHash));
}

export type { SupplierUser };
export { buildSupplierUser, initSupplierUser };
