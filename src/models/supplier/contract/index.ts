interface Contract extends BaseModel {
	supplierId: number;
	code: string;
	url: string;
	remark: string;
	startDate: Nullable<Date>;
	endDate: Nullable<Date>;
}

const CONTRACT = "https://shilin83.oss-cn-beijing.aliyuncs.com/axure/contract.pdf";
const AGREEMENT = "https://shilin83.oss-cn-beijing.aliyuncs.com/axure/agreement.pdf";
const startDate = dayjs().toDate();
const endDate = dayjs().add(1, "year").toDate();

const CONTRACT_SEED = [
	[
		{
			code: `HT${dayjs().unix()}`,
			url: CONTRACT,
			remark: "框架合同",
		},
		{
			code: `XY${dayjs().unix()}`,
			url: AGREEMENT,
			remark: "服务协议",
		},
	],
	[
		{
			code: `HT${dayjs().unix() - 1}`,
			url: CONTRACT,
			remark: "框架合同",
		},
		{
			code: `XY${dayjs().unix() - 1}`,
			url: AGREEMENT,
			remark: "服务协议",
		},
	],
] as const;

/**
 * 初始化供应商合同种子数据
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 * @param suppliers 与合同分组按索引一一对应的供应商主键列表
 *
 * @returns 无内容
 */
async function initContract(createdAt: Date, status: boolean, suppliers: number[]): Promise<void> {
	await db.contracts.bulkAdd(
		CONTRACT_SEED.flatMap((items, index) => {
			const supplierId = suppliers[index]!;

			return items.map((item) => ({
				...item,
				supplierId,
				status,
				createdAt,
				startDate,
				endDate,
			}));
		}),
	);
}

export type { Contract };
export { initContract };
