import { omit } from "es-toolkit/object";

/** 供应商商品字段与标签 */
const COLUMN_SUPPLIER_GOODS = {
	KEY: {
		CODE: "code",
		NAME: "name",
		CATEGORY: "category",
		SPEC: "spec",
		UNIT: "unit",
		SUPPLY_PRICE: "supplyPrice",
		TAX_RATE: "taxRate",
		MIN_ORDER: "minOrder",
		LEAD_TIME: "leadTime",
		STOCK: "stock",
	},
	LABEL: {
		CODE: "货号",
		NAME: "商品名称",
		CATEGORY: "类目",
		SPEC: "规格",
		UNIT: "单位",
		SUPPLY_PRICE: "供货价（元）",
		TAX_RATE: "税率（%）",
		MIN_ORDER: "起订量",
		LEAD_TIME: "供货周期（天）",
		STOCK: "可供库存",
	},
} as const;

/** 新增商品的初始值 */
const INITIAL_SUPPLIER_GOODS: SupplierGoods = {
	id: 0,
	supplierId: 0,
	code: "",
	name: "",
	category: DICT_DATA.CATEGORY[0],
	spec: "",
	unit: DICT_DATA.UNIT[0],
	supplyPrice: 0,
	taxRate: 13,
	minOrder: 1,
	leadTime: 7,
	stock: 0,
	status: true,
};

/** 操作日志业务类型 */
const BIZ_TYPE = "供应商商品";

/**
 * 判断货号在当前供应商下是否已存在
 *
 * @param supplierId 供应商主键
 * @param code 货号
 * @param excludeId 需要排除的商品主键（编辑时排除自身）
 *
 * @returns 已存在返回 true
 */
async function codeExist(supplierId: number, code: string, excludeId?: number): Promise<boolean> {
	const items = await db.supplierGoods.where("supplierId").equals(supplierId).toArray();

	return items.some((item) => item.code === code && item.id !== excludeId);
}

/**
 * 新增供应商商品
 *
 * @param data 商品数据（不含主键）
 *
 * @returns 新增结果响应
 */
async function createSupplierGoods(data: Omit<SupplierGoods, PrimaryKey>): Promise<ResponseApi> {
	const result = responseData();

	try {
		if (await codeExist(data.supplierId, data.code)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `货号「${data.code}」已存在！`;

			return result;
		}

		const id = await db.supplierGoods.add({
			...data,
			createdAt: currentDate(),
		});

		await writeLog(id, BIZ_TYPE, BUTTON_ATTR.ADD.TEXT);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新供应商商品
 *
 * @param data 商品数据
 *
 * @returns 更新结果响应
 */
async function updateSupplierGoods(data: SupplierGoods): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.supplierGoods.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (await codeExist(data.supplierId, data.code, data.id)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `货号「${data.code}」已存在！`;

			return result;
		}

		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			updatedAt: currentDate(),
		};

		await db.supplierGoods.update(data.id, payload);
		await writeLog(data.id, BIZ_TYPE, BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 切换供应商商品状态（启用 / 停用）
 *
 * @param id 商品主键
 * @param status 目标状态
 *
 * @returns 更新结果响应
 */
async function toggleSupplierGoodsStatus(id: number, status: boolean): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.supplierGoods.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		await db.supplierGoods.update(id, {
			status,
			updatedAt: currentDate(),
		});
		await writeLog(id, BIZ_TYPE, status ? STATUS_TEXT[0] : STATUS_TEXT[1], diffRecord(existing, { ...existing, status }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = status ? "已启用！" : "已停用！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_SUPPLIER_GOODS,
	INITIAL_SUPPLIER_GOODS,
	createSupplierGoods,
	toggleSupplierGoodsStatus,
	updateSupplierGoods,
};
