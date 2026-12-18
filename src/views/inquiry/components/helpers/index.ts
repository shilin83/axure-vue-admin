import { omit } from "es-toolkit/object";

import { createRequisition } from "../../../requisition/components/helpers";

/** 询价单字段与标签 */
const COLUMN_INQUIRY = {
	KEY: {
		CODE: "code",
		TITLE: "title",
		SUPPLIERS: "supplierIds",
		PROGRESS: "progress",
		DEADLINE: "deadline",
		STATE: "state",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "询价编码",
		TITLE: "询价标题",
		SUPPLIERS: "邀约供应商",
		PROGRESS: "报价进度",
		DEADLINE: "报价截止时间",
		STATE: "状态",
		REMARK: "备注",
	},
} as const;

/** 询价明细字段与标签 */
const COLUMN_INQUIRY_ITEM = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		EXPECT_DATE: "expectDate",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "询价数量",
		EXPECT_DATE: "期望到货日",
	},
} as const;

/** 询价单状态标签配色 */
const INQUIRY_TAG = {
	待报价: "warning",
	已定标: "success",
	已取消: "info",
} as const;

/** 新增询价单的初始值 */
const INITIAL_INQUIRY: Inquiry = {
	id: 0,
	code: "",
	title: "",
	supplierIds: [],
	deadline: dayjs().add(3, "day").toDate(),
	state: INQUIRY_INFO.STATE[0],
	remark: "",
	status: true,
};

/** 新增询价明细的初始值 */
const INITIAL_INQUIRY_ITEM: InquiryItem = {
	id: 0,
	inquiryId: 0,
	goodsId: 0,
	skuId: 0,
	name: "",
	spec: "",
	unit: "",
	quantity: 1,
	expectDate: null,
	status: true,
};

/** 操作日志业务类型 */
const BIZ_TYPE = "询价管理";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增询价",
	UPDATE: "编辑询价",
	CANCEL: "取消询价",
	AWARD: "定标",
	GENERATE: "生成采购申请",
	AUTO_CLOSE: "自动关闭询价",
} as const;

/** 报价截止自动关单的取消原因 */
const AUTO_CLOSE_REASON = "报价截止自动关闭";

/** 人工取消的取消原因 */
const MANUAL_CANCEL_REASON = "人工取消";

/**
 * 判断询价编码是否已存在
 *
 * @param code 询价编码
 *
 * @returns 已存在返回 true
 */
async function codeExist(code: string): Promise<boolean> {
	return (await db.inquiries.where("code").equals(code).count()) > 0;
}

/**
 * 生成未占用的询价编码，冲突时追加序号
 *
 * @returns 询价编码
 */
async function buildInquiryCode(): Promise<string> {
	const base = `XJ${dayjs().unix()}`;
	let code = base;
	let sequence = 1;

	while (await codeExist(code)) {
		code = `${base}${sequence++}`;
	}

	return code;
}

/**
 * 查询询价单明细
 *
 * @param inquiryId 询价单主键
 *
 * @returns 询价明细列表
 */
async function fetchInquiryItems(inquiryId: number): Promise<InquiryItem[]> {
	return db.inquiryItems.where("inquiryId").equals(inquiryId).toArray();
}

/**
 * 新增询价单（含明细）
 *
 * @param data 询价单数据（主键为 0）
 * @param items 询价明细列表
 *
 * @returns 新增结果响应
 */
async function createInquiry(data: Inquiry, items: InquiryItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const code = await buildInquiryCode();
		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			code,
		};

		let id = 0;

		await db.transaction("rw", db.inquiries, db.inquiryItems, async () => {
			id = await db.inquiries.add({
				...payload,
				createdAt: now,
			});

			await db.inquiryItems.bulkAdd(
				items.map((item) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					inquiryId: id,
					createdAt: now,
				})),
			);
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CREATE);

		result.code = HTTP_CODE.CREATED;
		result.message = RESPONSE_MESSAGE.CREATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 编辑询价单：仅待报价且尚未收到报价时允许，覆盖式重建明细
 *
 * @param data 询价单数据
 * @param items 询价明细列表
 *
 * @returns 更新结果响应
 */
async function updateInquiry(data: Inquiry, items: InquiryItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.inquiries.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INQUIRY_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待报价」的询价单可编辑！";

			return result;
		}

		if ((await db.quotes.where("inquiryId").equals(data.id).count()) > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "已收到供应商报价，不能再编辑商品行！";

			return result;
		}

		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			code: existing.code,
		};

		await db.transaction("rw", db.inquiries, db.inquiryItems, async () => {
			await db.inquiries.update(data.id, {
				...payload,
				updatedAt: now,
			});

			await db.inquiryItems.where("inquiryId").equals(data.id).delete();
			await db.inquiryItems.bulkAdd(
				items.map((item) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					inquiryId: data.id,
					createdAt: now,
				})),
			);
		});

		await writeLog(
			data.id,
			BIZ_TYPE,
			OPERATE_TYPE.UPDATE,
			diffRecord(existing, { ...existing, ...payload } as Inquiry),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 关闭已过报价截止时间但仍停留在「待报价」的询价单
 *
 * 定标只对进行中的询价开放，过期单若一直停留在「待报价」，采购人员会误以为还能定标，
 * 供应商门户也会继续显示可报价。由询价列表页进入时触发一次，
 * 逐条写入取消原因与关闭时间并留痕，返回本次关闭数量供页面提示。
 *
 * @returns 本次自动关闭的询价单数量
 */
async function closeExpiredInquiries(): Promise<number> {
	const now = currentDate();
	let count = 0;

	try {
		const list = await db.inquiries.where("state").equals(INQUIRY_INFO.STATE[0]).toArray();
		const expired = list.filter((row) => dayjs(row.deadline).isBefore(now));

		for (const row of expired) {
			const payload = {
				state: INQUIRY_INFO.STATE[2],
				cancelReason: AUTO_CLOSE_REASON,
				closedAt: now,
				updatedAt: now,
			};

			await db.inquiries.update(row.id, payload);
			await writeLog(row.id, BIZ_TYPE, OPERATE_TYPE.AUTO_CLOSE, diffRecord(row, { ...row, ...payload }));

			count += 1;
		}
	} catch (e) {
		// 自动关单属于兜底逻辑：失败只留痕，不阻塞列表渲染
		console.error(e);
	}

	return count;
}

/**
 * 取消询价单：仅待报价可取消，已有报价时由调用方二次确认
 *
 * @param id 询价单主键
 *
 * @returns 取消结果响应
 */
async function cancelInquiry(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.inquiries.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INQUIRY_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待报价」的询价单可取消！";

			return result;
		}

		const payload = {
			state: INQUIRY_INFO.STATE[2],
			cancelReason: MANUAL_CANCEL_REASON,
			closedAt: now,
			updatedAt: now,
		};

		await db.inquiries.update(id, payload);

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CANCEL, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "询价单已取消！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 定标：采纳某家供应商报价，写入中标供应商与中标总额
 *
 * @param id 询价单主键
 * @param supplierId 中标供应商主键
 *
 * @returns 定标结果响应
 */
async function awardInquiry(id: number, supplierId: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.inquiries.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INQUIRY_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "询价单已结束，不能重复定标！";

			return result;
		}

		// 截止后不得再定标：即使列表页的自动关单尚未扫到（如停在旧标签页），也要在此拦截
		if (dayjs(existing.deadline).isBefore(now)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "报价已截止，不能定标！";

			return result;
		}

		// 仅被邀约的供应商可定标，避免构造未受邀供应商的报价绕过比价
		if (!existing.supplierIds.includes(supplierId)) {
			result.code = HTTP_CODE.FORBIDDEN;
			result.message = "该供应商未被邀请参与本次询价，不能定标！";

			return result;
		}

		const quote = await db.quotes.where("[inquiryId+supplierId]").equals([id, supplierId]).first();

		if (quote === undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该供应商尚未提交报价，不能定标！";

			return result;
		}

		const payload = {
			state: INQUIRY_INFO.STATE[1],
			awardSupplierId: supplierId,
			awardAmount: quote.totalAmount,
			updatedAt: now,
		};

		await db.inquiries.update(id, payload);
		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.AWARD, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "定标成功！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 生成采购申请：将已定标询价单转为采购申请，锁定中标供应商、商品规格与中标单价
 *
 * 同一询价单只允许生成一次，申请行写入来源询价与报价以便追溯；
 * 申请落库后仍为「待审核」，需继续走审核与生成订单流程。
 *
 * @param id 询价单主键
 *
 * @returns 生成结果响应，成功时 message 带中标供应商
 */
async function generateRequisitionFromInquiry(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const inquiry = await db.inquiries.get(id);

		if (inquiry === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (inquiry.state !== INQUIRY_INFO.STATE[1] || inquiry.awardSupplierId === undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已定标」的询价单可生成采购申请！";

			return result;
		}

		// 以申请行上的来源询价主键判断是否已生成，避免重复生成造成重复采购
		if ((await db.requisitionItems.filter((item) => item.inquiryId === id).count()) > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该询价单已生成采购申请，请勿重复生成！";

			return result;
		}

		const awardSupplierId = inquiry.awardSupplierId;
		const [quote, inquiryItems, supplier] = await Promise.all([
			db.quotes.where("[inquiryId+supplierId]").equals([id, awardSupplierId]).first(),
			db.inquiryItems.where("inquiryId").equals(id).toArray(),
			db.suppliers.get(awardSupplierId),
		]);

		if (quote === undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "中标供应商的报价不存在，无法生成采购申请！";

			return result;
		}

		if (inquiryItems.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该询价单没有商品明细，无法生成采购申请！";

			return result;
		}

		const quoteItems = await db.quoteItems.where("quoteId").equals(quote.id).toArray();
		const supplierName = supplier?.name ?? "未知供应商";
		const items: RequisitionItem[] = [];

		for (const inquiryItem of inquiryItems) {
			const quoteItem = quoteItems.find((entry) => entry.inquiryItemId === inquiryItem.id);

			// 中标报价必须覆盖询价全部商品行，否则会出现无中标价的申请行
			if (quoteItem === undefined) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `中标报价缺少「${inquiryItem.name}」的报价明细，无法生成采购申请！`;

				return result;
			}

			items.push({
				id: 0,
				requisitionId: 0,
				supplierId: awardSupplierId,
				supplierName,
				goodsId: inquiryItem.goodsId,
				skuId: inquiryItem.skuId,
				name: inquiryItem.name,
				spec: inquiryItem.spec,
				unit: inquiryItem.unit,
				quantity: inquiryItem.quantity,
				price: quoteItem.unitPrice,
				amount: roundAmount(quoteItem.unitPrice * inquiryItem.quantity),
				inquiryId: id,
				inquiryCode: inquiry.code,
				quoteId: quote.id,
				status: true,
			});
		}

		const expectDate = inquiryItems.find((item) => item.expectDate !== null)?.expectDate;

		const data: Requisition = {
			id: 0,
			code: "",
			title: inquiry.title,
			applicantId: 0,
			applicantName: "",
			expectDate: expectDate ?? dayjs().add(7, "day").toDate(),
			state: REQUISITION_INFO.STATE[0],
			estimatedAmount: 0,
			remark: `由询价单 ${inquiry.code} 定标生成，中标供应商：${supplierName}`,
			rejectReason: "",
			orderCount: 0,
			status: true,
		};

		const response = await createRequisition(data, items);

		if (response.code !== HTTP_CODE.CREATED) {
			result.code = response.code;
			result.message = response.message;

			return result;
		}

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.GENERATE);

		result.code = HTTP_CODE.CREATED;
		result.message = `已生成采购申请（中标供应商：${supplierName}），请前往采购申请页审核！`;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	AUTO_CLOSE_REASON,
	BIZ_TYPE,
	COLUMN_INQUIRY,
	COLUMN_INQUIRY_ITEM,
	INITIAL_INQUIRY,
	INITIAL_INQUIRY_ITEM,
	INQUIRY_TAG,
	OPERATE_TYPE,
	awardInquiry,
	cancelInquiry,
	closeExpiredInquiries,
	createInquiry,
	fetchInquiryItems,
	generateRequisitionFromInquiry,
	updateInquiry,
};
