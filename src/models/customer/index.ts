/** 客户主数据：销售订单的往来方，出库 target 与应收 customerName 均取自客户名称快照 */
interface Customer extends BaseModel {
	/** 客户编码，唯一 */
	code: string;
	/** 客户名称，唯一 */
	name: string;
	/** 联系人 */
	contact: string;
	/** 联系电话 */
	phone: string;
	/** 收货地址 */
	address: string;
	/** 税号 */
	taxNo: string;
	/** 开户行 */
	bankName: string;
	/** 银行账号 */
	bankAccount: string;
	/** 发票类型 */
	invoiceType: InvoiceType;
	/** 结算方式，用于推导应收账期 */
	settleType: SettleType;
}

/** 客户管理操作日志业务类型 */
const CUSTOMER_BIZ_TYPE = "客户管理";

/** 客户管理操作日志类型 */
const CUSTOMER_OPERATE_TYPE = {
	CREATE: "新增客户",
	UPDATE: "编辑客户",
} as const;

/**
 * 初始化客户种子数据：B 端渠道客户，第一条名称与出库种子 target 对齐，保证历史出库单可关联客户
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 新增客户的主键列表
 */
async function initCustomer(createdAt: Date, status: boolean): Promise<number[]> {
	const unix = dayjs(createdAt).unix();

	return await db.customers.bulkAdd(
		[
			{
				code: `KH${unix}1`,
				name: "京东自营旗舰店",
				contact: "刘强",
				phone: "13800138001",
				address: "北京市大兴区亦庄经济开发区科创十一街 18 号",
				taxNo: "91110000MA01ABCD1X",
				bankName: DICT_DATA.BANK[0],
				bankAccount: "1100101010123456789",
				invoiceType: DICT_DATA.INVOICE[1],
				settleType: DICT_DATA.SETTLE[3],
				status,
				createdAt,
			},
			{
				code: `KH${unix}2`,
				name: "天猫超市",
				contact: "张颖",
				phone: "13900139002",
				address: "浙江省杭州市余杭区文一西路 969 号",
				taxNo: "91330110MA02BCDE2Y",
				bankName: DICT_DATA.BANK[1],
				bankAccount: "1901234567890123456",
				invoiceType: DICT_DATA.INVOICE[1],
				settleType: DICT_DATA.SETTLE[2],
				status,
				createdAt,
			},
			{
				code: `KH${unix}3`,
				name: "苏宁易购",
				contact: "王浩",
				phone: "13700137003",
				address: "江苏省南京市玄武区苏宁大道 1 号",
				taxNo: "91320100MA03CDEF3Z",
				bankName: DICT_DATA.BANK[2],
				bankAccount: "4301012345678901234",
				invoiceType: DICT_DATA.INVOICE[0],
				settleType: DICT_DATA.SETTLE[1],
				status,
				createdAt,
			},
			{
				code: `KH${unix}4`,
				name: "国美在线",
				contact: "陈静",
				phone: "13600136004",
				address: "北京市朝阳区霄云路 26 号",
				taxNo: "91110105MA04EFGH4W",
				bankName: DICT_DATA.BANK[3],
				bankAccount: "3021234567890123456",
				invoiceType: DICT_DATA.INVOICE[0],
				settleType: DICT_DATA.SETTLE[3],
				status,
				createdAt,
			},
		],
		{
			allKeys: true,
		},
	);
}

export type { Customer };
export { CUSTOMER_BIZ_TYPE, CUSTOMER_OPERATE_TYPE, initCustomer };
