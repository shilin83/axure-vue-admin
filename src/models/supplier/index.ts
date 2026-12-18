interface Supplier extends BaseModel {
	code: string;
	name: string;
	address: string;
	license: string;
	reason: string;
	remark: string;
	bankName: string;
	bankAccount: string;
	bankBranch: string;
	taxNo: string;
	taxRate: number;
	settleDay: number;
	settleType: SettleType;
	invoiceType: InvoiceType;
	level: SupplierLevel;
	type: SupplierType;
	state: SupplierState;
	categories: CategoryName[];
	reviewId?: number;
	reviewName?: string;
}

const LICENSE = "https://shilin83.oss-cn-beijing.aliyuncs.com/axure/license.jpg";

/**
 * 初始化供应商种子数据
 *
 * @param createdAt 创建时间
 *
 * @returns 新增供应商的主键列表
 */
async function initSupplier(createdAt: Date): Promise<number[]> {
	return await db.suppliers.bulkAdd(
		[
			{
				code: `GYS${dayjs().unix()}`,
				name: "苹果电脑贸易（上海）有限公司",
				address: "上海市浦东新区世纪大道 1 号",
				remark: "3C 数码核心供应商，覆盖手机与电脑品类",
				bankName: DICT_DATA.BANK[4],
				bankBranch: "上海浦东分行",
				bankAccount: "4567890012345678",
				taxNo: "91310115710939484X",
				taxRate: 13,
				invoiceType: DICT_DATA.INVOICE[1],
				settleType: DICT_DATA.SETTLE[3],
				settleDay: 30,
				level: SUPPLIER_INFO.LEVEL[0],
				categories: [DICT_DATA.CATEGORY[0]],
				reason: "",
				type: SUPPLIER_INFO.TYPE[0],
				state: SUPPLIER_INFO.STATE[1],
				license: LICENSE,
				reviewId: 1,
				reviewName: "超管",
				createdAt,
			},
			{
				code: `GYS${dayjs().unix() + 1}`,
				name: "美的集团电子商务有限公司",
				address: "广东省佛山市顺德区北港镇美的大道 6 号",
				remark: "家电类目新供应商，等待资质审核",
				bankName: DICT_DATA.BANK[2],
				bankBranch: "佛山顺德支行",
				bankAccount: "6222021234567890",
				taxNo: "91440606722435982K",
				taxRate: 6,
				invoiceType: DICT_DATA.INVOICE[0],
				settleType: DICT_DATA.SETTLE[2],
				settleDay: 7,
				level: SUPPLIER_INFO.LEVEL[5],
				categories: [DICT_DATA.CATEGORY[1]],
				reason: "",
				type: SUPPLIER_INFO.TYPE[1],
				state: SUPPLIER_INFO.STATE[0],
				license: LICENSE,
				createdAt,
			},
			{
				code: `GYS${dayjs().unix() + 2}`,
				name: "海尔智家股份有限公司",
				address: "山东省青岛市崂山区海尔路 1 号",
				remark: "家电类目核心供应商，覆盖空调与冰洗品类",
				bankName: DICT_DATA.BANK[4],
				bankBranch: "青岛崂山支行",
				bankAccount: "4567890012345680",
				taxNo: "91370200264123456H",
				taxRate: 13,
				invoiceType: DICT_DATA.INVOICE[1],
				settleType: DICT_DATA.SETTLE[3],
				settleDay: 30,
				level: SUPPLIER_INFO.LEVEL[5],
				categories: [DICT_DATA.CATEGORY[1]],
				reason: "",
				type: SUPPLIER_INFO.TYPE[1],
				state: SUPPLIER_INFO.STATE[1],
				license: LICENSE,
				reviewId: 1,
				reviewName: "超管",
				createdAt,
			},
			{
				code: `GYS${dayjs().unix() + 3}`,
				name: "联想（北京）有限公司",
				address: "北京市海淀区上地西路 6 号",
				remark: "电脑办公类目核心供应商，覆盖商用笔记本",
				bankName: DICT_DATA.BANK[2],
				bankBranch: "北京上地支行",
				bankAccount: "6222021234567891",
				taxNo: "91110108700123456L",
				taxRate: 13,
				invoiceType: DICT_DATA.INVOICE[1],
				settleType: DICT_DATA.SETTLE[3],
				settleDay: 45,
				level: SUPPLIER_INFO.LEVEL[5],
				categories: [DICT_DATA.CATEGORY[2]],
				reason: "",
				type: SUPPLIER_INFO.TYPE[1],
				state: SUPPLIER_INFO.STATE[1],
				license: LICENSE,
				reviewId: 1,
				reviewName: "超管",
				createdAt,
			},
		],
		{
			allKeys: true,
		},
	);
}

export { initSupplier };
export type { Supplier };
