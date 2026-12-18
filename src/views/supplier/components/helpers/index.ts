import { omit, forEachAsync } from "es-toolkit";

import { buildSupplierUser } from "@/models/supplier/user";

const INITIAL_SUPPLIER: Supplier = {
	id: 0,
	code: "",
	name: "",
	address: "",
	license: "",
	bankName: "",
	bankAccount: "",
	bankBranch: "",
	taxNo: "",
	taxRate: 0,
	invoiceType: DICT_DATA.INVOICE[0],
	settleType: DICT_DATA.SETTLE[0],
	settleDay: 0,
	level: SUPPLIER_INFO.LEVEL[5],
	categories: [],
	reason: "",
	remark: "",
	type: SUPPLIER_INFO.TYPE[0],
	state: SUPPLIER_INFO.STATE[0],
};

const COLUMN_SUPPLIER = {
	KEY: {
		CODE: "code",
		NAME: "name",
		ADDRESS: "address",
		LICENSE: "license",
		BANK_NAME: "bankName",
		BANK_ACCOUNT: "bankAccount",
		BANK_BRANCH: "bankBranch",
		TAX_NO: "taxNo",
		TAX_RATE: "taxRate",
		INVOICE_TYPE: "invoiceType",
		SETTLE_TYPE: "settleType",
		SETTLE_DAY: "settleDay",
		LEVEL: "level",
		CATEGORY: "categories",
		REASON: "reason",
		REMARK: "remark",
		TYPE: "type",
		STATE: "state",
	},
	LABEL: {
		CODE: "编码",
		NAME: "名称",
		ADDRESS: "地址",
		LICENSE: "营业执照",
		BANK_NAME: "开户行名称",
		BANK_ACCOUNT: "开户行账号",
		BANK_BRANCH: "开户行支行",
		TAX_NO: "税号",
		TAX_RATE: "税率",
		INVOICE_TYPE: "发票类型",
		SETTLE_TYPE: "结算方式",
		SETTLE_DAY: "结算天数",
		LEVEL: "等级",
		CATEGORY: "经营范围",
		REASON: "驳回原因",
		REMARK: "备注",
		TYPE: "类型",
		STATE: "状态",
	},
} as const;

const COLUMN_CONTACT = {
	KEY: {
		NAME: "name",
		PHONE: "phone",
		REMARK: "remark",
	},
	LABEL: {
		NAME: "姓名",
		PHONE: "手机号",
		REMARK: "备注",
	},
} as const;

const COLUMN_CONTRACT = {
	KEY: {
		CODE: "code",
		URL: "url",
		VALIDITY: "validity",
		START_DATE: "startDate",
		END_DATE: "endDate",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "合同编码",
		URL: "合同附件",
		VALIDITY: "有效期",
		START_DATE: "开始日期",
		END_DATE: "结束日期",
		REMARK: "备注",
	},
} as const;

const INITIAL_CONTACT: Contact = {
	id: 0,
	supplierId: 0,
	name: "",
	phone: "",
	remark: "",
	status: true,
};

const INITIAL_CONTRACT: Contract = {
	id: 0,
	supplierId: 0,
	code: "",
	url: "",
	remark: "",
	startDate: null,
	endDate: null,
};

const STATE_TAG = {
	待审: "primary",
	合作: "success",
	驳回: "warning",
	停用: "info",
	终止: "danger",
} as const satisfies Recordable<string, SupplierState>;

/** 联系人、合同日志使用独立业务类型，避免与供应商主档的同名字段标签冲突 */
const BIZ_TYPE_CONTACT = "供应商联系人";
const BIZ_TYPE_CONTRACT = "供应商合同";

/** 联系人操作类型 */
const OPERATE_CONTACT = {
	CREATE: "新增联系人",
	UPDATE: "编辑联系人",
	DELETE: "删除联系人",
} as const;

/** 合同操作类型 */
const OPERATE_CONTRACT = {
	CREATE: "新增合同",
	UPDATE: "编辑合同",
	DELETE: "删除合同",
} as const;

/** 子表待写入的操作日志 */
interface SubLog {
	bizId: number;
	bizType: string;
	operateType: string;
	content?: Log["operateContent"];
}

const UNIQUE_FIELDS = [
	{ field: COLUMN_SUPPLIER.KEY.CODE, label: COLUMN_SUPPLIER.LABEL.CODE },
	{ field: COLUMN_SUPPLIER.KEY.NAME, label: COLUMN_SUPPLIER.LABEL.NAME },
	{ field: COLUMN_SUPPLIER.KEY.ADDRESS, label: COLUMN_SUPPLIER.LABEL.ADDRESS },
	{ field: COLUMN_SUPPLIER.KEY.TAX_NO, label: COLUMN_SUPPLIER.LABEL.TAX_NO },
	{ field: COLUMN_SUPPLIER.KEY.BANK_ACCOUNT, label: COLUMN_SUPPLIER.LABEL.BANK_ACCOUNT },
] as const;

/**
 * 判断唯一字段的值是否已被其他供应商占用
 *
 * @param field 字段名
 * @param value 字段值
 * @param excludeId 需要排除的供应商 ID（编辑时排除自身）
 *
 * @returns 已存在返回 true，不存在返回 false
 */
async function fieldExist(
	field: (typeof UNIQUE_FIELDS)[number]["field"],
	value: string,
	excludeId?: number,
): Promise<boolean> {
	const items = await db.suppliers.where(field).equals(value).toArray();

	return items.some((item) => item.id !== excludeId);
}

/**
 * 校验联系人列表内的重复项及数据库唯一性
 *
 * @param list 联系人列表
 *
 * @returns 冲突提示，无冲突返回 undefined
 */
async function contactConflict(list: Contact[]): Promise<Optional<string>> {
	const phones = new Set<string>();

	for (const contact of list) {
		if (phones.has(contact.phone)) return `联系人电话「${contact.phone}」重复！`;

		phones.add(contact.phone);

		for (const { field, label } of [{ field: "phone", label: "联系人电话" }]) {
			const items = await db.contacts.where(field).equals(contact.phone).toArray();
			if (items.some((item) => item.id !== contact.id)) {
				return `${label}「${contact.phone}」已存在！`;
			}
		}
	}

	return undefined;
}

/**
 * 批量写入联系人、合同的操作日志
 *
 * @param logs 待写入的日志列表
 *
 * @returns 无内容
 */
async function writeSubLogs(logs: SubLog[]): Promise<void> {
	if (logs.length === 0) return;

	try {
		await forEachAsync(
			logs,
			async ({ bizId, bizType, operateType, content }) => {
				await writeLog(bizId, bizType, operateType, content);
			},
			{
				concurrency: 1,
			},
		);
	} catch (e) {
		// 日志失败不影响供应商主流程的保存结果
		console.error(e);
	}
}

/**
 * 同步联系人：删除已移除记录，新增或更新保留记录，并生成对应操作日志
 *
 * @param supplierId 供应商 ID
 * @param list 联系人列表
 * @param now 操作时间
 *
 * @returns 联系人操作日志
 */
async function syncContacts(supplierId: number, list: Contact[], now: Date): Promise<SubLog[]> {
	const logs: SubLog[] = [];
	const existing = await db.contacts.where("supplierId").equals(supplierId).toArray();
	const keptIds = list.filter((item) => item.id !== 0).map((item) => item.id);
	const removed = existing.filter((item) => !keptIds.includes(item.id));

	await db.contacts.bulkDelete(removed.map((item) => item.id));

	for (const item of removed) {
		logs.push({ bizId: item.id, bizType: BIZ_TYPE_CONTACT, operateType: OPERATE_CONTACT.DELETE });
	}

	await forEachAsync(
		list,
		async (item) => {
			const payload = {
				...omit(item, [TABLE_COLUMN.KEY.ID]),
				supplierId,
			};

			if (item.id === 0) {
				const id = await db.contacts.add({
					...payload,
					createdAt: now,
				});

				logs.push({ bizId: id, bizType: BIZ_TYPE_CONTACT, operateType: OPERATE_CONTACT.CREATE });

				return;
			}

			await db.contacts.update(item.id, {
				...payload,
				updatedAt: now,
			});

			const before = existing.find((contact) => contact.id === item.id);

			if (before === undefined) return;

			const content = diffRecord(before, payload);

			// 仅当联系人字段实际发生变化时才记录，避免保存时产生空变更日志
			if (content !== undefined && Object.keys(content.after).length > 0) {
				logs.push({
					bizId: item.id,
					bizType: BIZ_TYPE_CONTACT,
					operateType: OPERATE_CONTACT.UPDATE,
					content,
				});
			}
		},
		{
			concurrency: 1,
		},
	);

	return logs;
}

/**
 * 同步供应商合同：删除已移除记录，新增或更新保留记录，并生成对应操作日志
 *
 * @param supplierId 供应商 ID
 * @param list 合同列表
 * @param now 操作时间
 *
 * @returns 合同操作日志
 */
async function syncContracts(supplierId: number, list: Contract[], now: Date): Promise<SubLog[]> {
	const logs: SubLog[] = [];
	const existing = await db.contracts.where("supplierId").equals(supplierId).toArray();
	const keptIds = list.filter((item) => item.id !== 0).map((item) => item.id);
	const removed = existing.filter((item) => !keptIds.includes(item.id));

	await db.contracts.bulkDelete(removed.map((item) => item.id));

	for (const item of removed) {
		logs.push({ bizId: item.id, bizType: BIZ_TYPE_CONTRACT, operateType: OPERATE_CONTRACT.DELETE });
	}

	await forEachAsync(
		list,
		async (item) => {
			const payload = {
				...omit(item, [TABLE_COLUMN.KEY.ID]),
				supplierId,
			};

			if (item.id === 0) {
				const id = await db.contracts.add({
					...payload,
					createdAt: now,
				});

				logs.push({ bizId: id, bizType: BIZ_TYPE_CONTRACT, operateType: OPERATE_CONTRACT.CREATE });

				return;
			}

			await db.contracts.update(item.id, {
				...payload,
				updatedAt: now,
			});

			const before = existing.find((contract) => contract.id === item.id);

			if (before === undefined) return;

			const content = diffRecord(before, payload);

			// 仅当合同字段实际发生变化时才记录，避免保存时产生空变更日志
			if (content !== undefined && Object.keys(content.after).length > 0) {
				logs.push({
					bizId: item.id,
					bizType: BIZ_TYPE_CONTRACT,
					operateType: OPERATE_CONTRACT.UPDATE,
					content,
				});
			}
		},
		{
			concurrency: 1,
		},
	);

	return logs;
}

/**
 * 新增供应商（含联系人与合同）
 *
 * @param data 供应商数据
 * @param contacts 联系人列表
 * @param contracts 合同列表
 *
 * @returns 新增结果响应
 */
async function createSupplier(
	data: Omit<Supplier, PrimaryKey>,
	contacts: Contact[] = [],
	contracts: Contract[] = [],
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		let code = data.code.trim() === "" ? `GYS${dayjs().unix()}` : data.code;
		let sequence = 1;

		while (await fieldExist("code", code)) {
			code = `GYS${dayjs().unix()}${sequence++}`;
		}

		const payload = {
			...data,
			code,
		};

		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, payload[field])) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在！`;

				return result;
			}
		}

		const conflict = await contactConflict(contacts);
		if (conflict !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = conflict;

			return result;
		}

		let id = 0;
		let subLogs: SubLog[] = [];

		await db.transaction("rw", db.suppliers, db.contacts, db.contracts, async () => {
			id = await db.suppliers.add({
				...payload,
				createdAt: now,
			});

			subLogs = [...(await syncContacts(id, contacts, now)), ...(await syncContracts(id, contracts, now))];
		});

		await writeLog(id, MENU_PATH[MENU_KEY.SUPPLIER], BUTTON_ATTR.ADD.TEXT);
		await writeSubLogs(subLogs);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 更新供应商（含联系人与合同）
 *
 * @param data 供应商数据
 * @param contacts 联系人列表
 * @param contracts 合同列表
 *
 * @returns 更新结果响应
 */
async function updateSupplier(
	data: Supplier,
	contacts: Contact[] = [],
	contracts: Contract[] = [],
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.suppliers.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			code: data.code.trim() === "" ? existing.code : data.code,
		};

		for (const { field, label } of UNIQUE_FIELDS) {
			if (await fieldExist(field, payload[field], data.id)) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `${label}已存在！`;

				return result;
			}
		}

		const conflict = await contactConflict(contacts);
		if (conflict !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = conflict;

			return result;
		}

		const updated: Supplier = {
			...existing,
			...payload,
		};

		let subLogs: SubLog[] = [];

		await db.transaction("rw", db.suppliers, db.contacts, db.contracts, async () => {
			await db.suppliers.update(data.id, {
				...payload,
				updatedAt: now,
			});

			subLogs = [...(await syncContacts(data.id, contacts, now)), ...(await syncContracts(data.id, contracts, now))];
		});

		await writeLog(data.id, MENU_PATH[MENU_KEY.SUPPLIER], BUTTON_ATTR.EDIT.TEXT, diffRecord(existing, updated));
		await writeSubLogs(subLogs);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 审核供应商
 *
 * @param id 供应商 ID
 * @param state 审核结果：合作 或 驳回
 * @param reason 驳回原因，驳回时必填
 *
 * @returns 审核结果响应
 */
async function reviewSupplier(
	id: number,
	state: Extract<SupplierState, "合作" | "驳回">,
	reason = "",
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const rejectReason = reason.trim();

	try {
		if (state === SUPPLIER_INFO.STATE[2] && rejectReason === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "驳回原因不能为空！";

			return result;
		}

		const existing = await db.suppliers.get(id);
		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		const auth = getAuth();
		const payload: Partial<Supplier> = {
			state,
			reason: state === SUPPLIER_INFO.STATE[2] ? rejectReason : "",
			reviewId: auth.employeeId,
			reviewName: auth.name,
			updatedAt: now,
		};

		// 审核通过后等级保底为「正常」（3 星），已高于该等级则保持不变
		if (state === SUPPLIER_INFO.STATE[1]) {
			payload.level = SUPPLIER_INFO.LEVEL[2];
		}

		await db.suppliers.update(id, payload);

		// 仅记录实际发生变化的字段，避免把未变动的空等级等空值写入日志
		const updated: Supplier = {
			...existing,
			...payload,
		};

		await writeLog(
			id,
			MENU_PATH[MENU_KEY.SUPPLIER],
			`${BUTTON_ATTR.REVIEW.TEXT}${state === SUPPLIER_INFO.STATE[1] ? BUTTON_ATTR.APPROVE.TEXT : BUTTON_ATTR.REJECT.TEXT}`,
			diffRecord(existing, updated),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/** 供应商状态流转目标：停用、终止、恢复合作 */
type SupplierStateTarget = Extract<SupplierState, "停用" | "终止" | "合作">;

/**
 * 在途采购订单状态：处于这些状态的订单说明供货仍在进行中，
 * 停用/终止后无法继续履约，因此必须先走完收货流程
 */
const IN_TRANSIT_ORDER_STATES: readonly PurchaseOrderState[] = [
	ORDER_INFO.STATE[0], // 待确认
	ORDER_INFO.STATE[1], // 待发货
	ORDER_INFO.STATE[8], // 部分发货
	ORDER_INFO.STATE[2], // 已发货
	ORDER_INFO.STATE[6], // 部分收货
];

/**
 * 状态流转的合法来源状态
 *
 * 终止为终态，不再允许向任何状态流转；待审/驳回尚未建立合作关系，也不可直接停用或终止。
 */
const STATE_TRANSITIONS: Recordable<readonly SupplierState[], SupplierStateTarget> = {
	停用: [SUPPLIER_INFO.STATE[1]],
	终止: [SUPPLIER_INFO.STATE[1], SUPPLIER_INFO.STATE[3]],
	合作: [SUPPLIER_INFO.STATE[3]],
};

/** 状态流转对应的操作日志类型 */
const STATE_OPERATE_TYPE = {
	停用: "停用供应商",
	终止: "终止供应商",
	合作: "恢复合作",
} as const;

/**
 * 变更供应商合作状态：停用、终止或恢复合作
 *
 * 停用/终止前必须确认该供应商没有在途采购订单、也没有未结清应付，
 * 否则停用后订单无法履约、账款无人认领，会留下无法闭环的单据。
 * 原因在停用/终止时必填并写入供应商档案与操作日志，恢复合作时清空历史原因。
 *
 * @param id 供应商主键
 * @param target 目标状态：停用 / 终止 / 合作
 * @param reason 停用或终止原因，恢复合作时忽略
 *
 * @returns 状态变更结果响应
 */
async function changeSupplierState(
	id: number,
	target: SupplierStateTarget,
	reason = "",
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const text = reason.trim();

	try {
		const existing = await db.suppliers.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (!STATE_TRANSITIONS[target].includes(existing.state)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `「${existing.state}」状态不可变更为「${target}」！`;

			return result;
		}

		if (target !== SUPPLIER_INFO.STATE[1] && text === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `${target}原因不能为空！`;

			return result;
		}

		if (target !== SUPPLIER_INFO.STATE[1]) {
			const orders = await db.purchaseOrders.where("supplierId").equals(id).toArray();
			const inTransit = orders.filter((row) => IN_TRANSIT_ORDER_STATES.includes(row.state));

			if (inTransit.length > 0) {
				const codes = inTransit.slice(0, 3).map((row) => row.code).join("、");
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `该供应商存在 ${inTransit.length} 笔在途采购订单（${codes}${inTransit.length > 3 ? " 等" : ""}），请先完成收货再${target}！`;

				return result;
			}

			const payables = await db.payables.where("supplierId").equals(id).toArray();
			const unsettled = payables.filter(
				(row) => row.state !== FINANCE_INFO.PAYABLE.STATE[2] && row.amount > row.paidAmount,
			);

			if (unsettled.length > 0) {
				const codes = unsettled.slice(0, 3).map((row) => row.code).join("、");
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `该供应商存在 ${unsettled.length} 笔未结清应付（${codes}${unsettled.length > 3 ? " 等" : ""}），请先结清再${target}！`;

				return result;
			}
		}

		const auth = getAuth();
		const payload: Partial<Supplier> = {
			state: target,
			reason: target === SUPPLIER_INFO.STATE[1] ? "" : text,
			reviewId: auth.employeeId,
			reviewName: auth.name,
			updatedAt: now,
		};

		await db.suppliers.update(id, payload);

		await writeLog(
			id,
			MENU_PATH[MENU_KEY.SUPPLIER],
			STATE_OPERATE_TYPE[target],
			diffRecord(existing, { ...existing, ...payload } as Supplier),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message =
			target === SUPPLIER_INFO.STATE[1]
				? "已恢复合作！"
				: target === SUPPLIER_INFO.STATE[3]
					? "供应商已停用！"
					: "供应商已终止合作！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 交互式变更供应商合作状态
 *
 * 列表与详情共用同一套交互与文案，避免两处校验规则不一致：
 * 停用/终止必须填写原因，终止为终态需二次确认；恢复合作只需确认无需原因。
 *
 * @param supplier 供应商数据
 * @param target 目标状态：停用 / 终止 / 合作
 *
 * @returns 变更成功返回 true，取消或失败返回 false
 */
async function requestSupplierStateChange(supplier: Supplier, target: SupplierStateTarget): Promise<boolean> {
	const { prompt, confirm } = useMessageBox();
	const { success, error } = useMessage();
	const name = supplier.name;

	if (target === SUPPLIER_INFO.STATE[1]) {
		try {
			await confirm(`确认恢复与「${name}」的合作吗？恢复后可继续参与询价与采购下单。`, "恢复合作");
		} catch {
			return false;
		}

		const { code, message } = await changeSupplierState(supplier.id, target);

		if (code === HTTP_CODE.NO_CONTENT) {
			success(message);

			return true;
		}

		error(message);

		return false;
	}

	const action = target === SUPPLIER_INFO.STATE[3] ? "停用" : "终止";

	try {
		const { value } = await prompt(`请输入${action}「${name}」的原因`, `${action}供应商`, {
			inputType: "textarea",
			inputPlaceholder: `请填写${action}原因（必填）`,
			inputValidator: (value: string) => value.trim() !== "" || `${action}原因不能为空`,
		});

		// 终止为终态：填写原因后再要求二次确认，避免误操作导致供应商无法恢复
		if (target === SUPPLIER_INFO.STATE[4]) {
			await confirm(`终止后「${name}」不可再恢复合作，确定终止吗？`, "终止供应商");
		}

		const { code, message } = await changeSupplierState(supplier.id, target, (value ?? "").trim());

		if (code === HTTP_CODE.NO_CONTENT) {
			success(message);

			return true;
		}

		error(message);

		return false;
	} catch {
		return false;
	}
}

/**
 * 为合作供应商一键生成门户账号
 *
 * @param id 供应商 ID
 *
 * @returns 账号生成结果响应
 */
async function createSupplierAccount(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const supplier = await db.suppliers.get(id);

		if (supplier === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (supplier.state !== SUPPLIER_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「合作」状态的供应商可生成账号！";

			return result;
		}

		const existed = await db.supplierUsers.where("supplierId").equals(id).first();

		if (existed !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `账号「${existed.account}」已生成，请勿重复操作！`;

			return result;
		}

		const user = buildSupplierUser(id, true, now, await hashPassword(DEFAULT_USER.PASSWORD));

		await db.supplierUsers.add(user);
		await writeLog(id, MENU_PATH[MENU_KEY.SUPPLIER], BUTTON_ATTR.ACCOUNT.TEXT);

		result.code = HTTP_CODE.CREATED;
		// 提示中回显的是默认明文密码，落库值为其摘要
		result.message = `账号「${user.account}」已生成，默认密码 ${DEFAULT_USER.PASSWORD}！`;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE_CONTACT,
	BIZ_TYPE_CONTRACT,
	COLUMN_CONTACT,
	COLUMN_CONTRACT,
	COLUMN_SUPPLIER,
	INITIAL_CONTACT,
	INITIAL_CONTRACT,
	INITIAL_SUPPLIER,
	STATE_TAG,
	changeSupplierState,
	createSupplier,
	createSupplierAccount,
	requestSupplierStateChange,
	updateSupplier,
	reviewSupplier,
};
export type { SupplierStateTarget };
