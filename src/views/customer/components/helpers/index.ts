import { omit } from "es-toolkit/object";

/** 客户字段与标签 */
const COLUMN_CUSTOMER = {
	KEY: {
		CODE: "code",
		NAME: "name",
		CONTACT: "contact",
		PHONE: "phone",
		ADDRESS: "address",
		TAX_NO: "taxNo",
		BANK_NAME: "bankName",
		BANK_ACCOUNT: "bankAccount",
		INVOICE_TYPE: "invoiceType",
		SETTLE_TYPE: "settleType",
		STATUS: "status",
		CREATED_AT: "createdAt",
	},
	LABEL: {
		CODE: "客户编码",
		NAME: "客户名称",
		CONTACT: "联系人",
		PHONE: "联系电话",
		ADDRESS: "收货地址",
		TAX_NO: "税号",
		BANK_NAME: "开户行",
		BANK_ACCOUNT: "银行账号",
		INVOICE_TYPE: "发票类型",
		SETTLE_TYPE: "结算方式",
		STATUS: "状态",
		CREATED_AT: "创建时间",
	},
} as const;

/** 新增客户的初始值 */
const INITIAL_CUSTOMER: Customer = {
	id: 0,
	code: "",
	name: "",
	contact: "",
	phone: "",
	address: "",
	taxNo: "",
	bankName: "",
	bankAccount: "",
	invoiceType: DICT_DATA.INVOICE[0],
	settleType: DICT_DATA.SETTLE[3],
	status: true,
};

/**
 * 生成未占用的客户编码
 *
 * @returns 客户编码，格式 KH{unix}{序号}
 */
async function buildCustomerCode(): Promise<string> {
	const base = `KH${dayjs().unix()}`;
	let sequence = 1;
	let code = `${base}${sequence}`;

	while ((await db.customers.where("code").equals(code).count()) > 0) {
		code = `${base}${++sequence}`;
	}

	return code;
}

/**
 * 查询全部客户
 *
 * @returns 客户列表
 */
async function fetchCustomers(): Promise<Customer[]> {
	return db.customers.orderBy("id").toArray();
}

/**
 * 新增客户：编码为空时自动生成，名称与编码均需唯一
 *
 * @param data 客户数据（主键为 0）
 *
 * @returns 新增结果响应
 */
async function createCustomer(data: Customer): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		if (data.name.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写客户名称";
			return result;
		}

		if ((await db.customers.where("name").equals(data.name).count()) > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "客户名称已存在";
			return result;
		}

		const code = data.code.trim() !== "" ? data.code : await buildCustomerCode();

		if ((await db.customers.where("code").equals(code).count()) > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "客户编码已存在";
			return result;
		}

		const id = await db.customers.add({ ...omit(data, [TABLE_COLUMN.KEY.ID]), code, createdAt: now });

		await writeLog(id, CUSTOMER_BIZ_TYPE, CUSTOMER_OPERATE_TYPE.CREATE, { before: {}, after: data });

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 编辑客户：名称与编码需唯一（排除自身），停用时同步更新
 *
 * @param data 客户数据
 *
 * @returns 编辑结果响应
 */
async function updateCustomer(data: Customer): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.customers.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;
			return result;
		}

		if (data.name.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写客户名称";
			return result;
		}

		if (data.code.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写客户编码";
			return result;
		}

		const dupName = await db.customers.where("name").equals(data.name).first();

		if (dupName !== undefined && dupName.id !== data.id) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "客户名称已存在";
			return result;
		}

		const dupCode = await db.customers.where("code").equals(data.code).first();

		if (dupCode !== undefined && dupCode.id !== data.id) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "客户编码已存在";
			return result;
		}

		const payload = omit(data, [TABLE_COLUMN.KEY.ID]);

		await db.customers.update(data.id, { ...payload, updatedAt: now });
		await writeLog(data.id, CUSTOMER_BIZ_TYPE, CUSTOMER_OPERATE_TYPE.UPDATE, diffRecord(existing, payload));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export { COLUMN_CUSTOMER, INITIAL_CUSTOMER, createCustomer, fetchCustomers, updateCustomer };
