interface Contact extends BaseModel {
	supplierId: number;
	name: string;
	phone: string;
	remark: string;
}

const CONTACT_SEED = [
	[
		{
			name: "王磊",
			phone: "13810000001",
			remark: "采购运输",
		},
		{
			name: "李婷",
			phone: "13810000002",
			remark: "开票对账",
		},
	],
	[
		{
			name: "张伟",
			phone: "13810000003",
			remark: "采购运输",
		},
		{
			name: "陈静",
			phone: "13810000004",
			remark: "结算对接",
		},
	],
] as const;

/**
 * 初始化供应商联系人种子数据
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param suppliers 与联系人分组按索引一一对应的供应商主键列表
 *
 * @returns 无内容
 */
async function initContact(createdAt: Date, status: boolean, suppliers: number[]): Promise<void> {
	await db.contacts.bulkAdd(
		CONTACT_SEED.flatMap((items, index) => {
			const supplierId = suppliers[index]!;

			return items.map((item) => ({
				...item,
				supplierId,
				status,
				createdAt,
			}));
		}),
	);
}

export type { Contact };
export { initContact };
