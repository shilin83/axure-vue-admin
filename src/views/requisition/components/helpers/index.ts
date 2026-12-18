import { groupBy } from "es-toolkit";
import { omit } from "es-toolkit/object";

/** 采购申请字段与标签 */
const COLUMN_REQUISITION = {
	KEY: {
		CODE: "code",
		TITLE: "title",
		APPLICANT: "applicantName",
		APPLICANT_ID: "applicantId",
		EXPECT_DATE: "expectDate",
		LINES: "lineCount",
		AMOUNT: "estimatedAmount",
		STATE: "state",
		REVIEWER: "reviewerName",
		REVIEWER_ID: "reviewerId",
		REVIEWED_AT: "reviewedAt",
		REJECT_REASON: "rejectReason",
		ORDER_COUNT: "orderCount",
		CREATED_AT: "createdAt",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "申请编码",
		TITLE: "申请标题",
		APPLICANT: "申请人",
		APPLICANT_ID: "申请人ID",
		EXPECT_DATE: "期望到货日",
		LINES: "商品行数",
		AMOUNT: "预估金额",
		STATE: "状态",
		REVIEWER: "审核人",
		REVIEWER_ID: "审核人ID",
		REVIEWED_AT: "审核时间",
		REJECT_REASON: "驳回原因",
		ORDER_COUNT: "已生成订单数",
		CREATED_AT: "创建时间",
		REMARK: "备注",
	},
} as const;

/** 采购申请明细字段与标签 */
const COLUMN_REQUISITION_ITEM = {
	KEY: {
		SUPPLIER: "supplierName",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		PRICE: "price",
		AMOUNT: "amount",
	},
	LABEL: {
		SUPPLIER: "建议供应商",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "申请数量",
		PRICE: "预估单价（元）",
		AMOUNT: "小计（元）",
	},
} as const;

/** 申请状态标签配色 */
const REQUISITION_TAG = {
	待审核: "warning",
	已通过: "primary",
	已驳回: "danger",
	已生成订单: "success",
	已取消: "info",
} as const;

/** 新增采购申请的初始值 */
const INITIAL_REQUISITION: Requisition = {
	id: 0,
	code: "",
	title: "",
	applicantId: 0,
	applicantName: "",
	expectDate: dayjs().add(7, "day").toDate(),
	state: REQUISITION_INFO.STATE[0],
	estimatedAmount: 0,
	remark: "",
	rejectReason: "",
	orderCount: 0,
	status: true,
};

/** 新增采购申请明细的初始值 */
const INITIAL_REQUISITION_ITEM: RequisitionItem = {
	id: 0,
	requisitionId: 0,
	supplierId: 0,
	supplierName: "",
	goodsId: 0,
	skuId: 0,
	name: "",
	spec: "",
	unit: "",
	quantity: 1,
	price: 0,
	amount: 0,
	status: true,
};

/** 操作日志业务类型 */
const BIZ_TYPE = "采购申请";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增申请",
	UPDATE: "编辑申请",
	RESUBMIT: "修改重提",
	APPROVE: "审核通过",
	REJECT: "审核驳回",
	ORDER: "生成采购订单",
	CANCEL: "取消申请",
} as const;

/**
 * 计算申请明细小计金额
 *
 * @param quantity 申请数量
 * @param price 预估单价
 *
 * @returns 小计金额
 */
function calcItemAmount(quantity: number, price: number): number {
	return roundAmount(quantity * price);
}

/**
 * 判断申请编码是否已存在
 *
 * @param code 申请编码
 *
 * @returns 已存在返回 true
 */
async function codeExist(code: string): Promise<boolean> {
	return (await db.requisitions.where("code").equals(code).count()) > 0;
}

/**
 * 生成未占用的申请编码，冲突时追加序号
 *
 * @returns 申请编码
 */
async function buildRequisitionCode(): Promise<string> {
	const base = `SQ${dayjs().unix()}`;
	let code = base;
	let sequence = 1;

	while (await codeExist(code)) {
		code = `${base}${sequence++}`;
	}

	return code;
}

/**
 * 查询采购申请明细
 *
 * @param requisitionId 申请主键
 *
 * @returns 申请明细列表
 */
async function fetchRequisitionItems(requisitionId: number): Promise<RequisitionItem[]> {
	return db.requisitionItems.where("requisitionId").equals(requisitionId).toArray();
}

/**
 * 校验申请行的供应商与商品品类是否匹配：供应商必须处于合作状态且经营该商品品类
 *
 * @param items 申请明细列表
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
async function validateSupplierCategory(items: RequisitionItem[]): Promise<string> {
	const supplierIds = [...new Set(items.map((item) => item.supplierId))];
	const goodsIds = [...new Set(items.map((item) => item.goodsId))];
	const [suppliers, goodsList] = await Promise.all([db.suppliers.bulkGet(supplierIds), db.goods.bulkGet(goodsIds)]);

	for (const [index, item] of items.entries()) {
		const supplier = suppliers.find((entry) => entry?.id === item.supplierId);
		const goods = goodsList.find((entry) => entry?.id === item.goodsId);

		if (supplier === undefined || supplier.state !== SUPPLIER_INFO.STATE[1]) {
			return `第 ${index + 1} 行：建议供应商不存在或未处于合作状态！`;
		}

		if (goods === undefined) {
			return `第 ${index + 1} 行：平台商品不存在！`;
		}

		if (!supplier.categories.includes(goods.category)) {
			return `第 ${index + 1} 行：${supplier.name} 未经营「${goods.category}」品类，不能选择该商品！`;
		}
	}

	return "";
}

/**
 * 校验询价来源行：必须来自已定标询价、供应商为中标供应商、商品在询价明细内且单价等于中标单价
 *
 * @param items 申请明细列表
 *
 * @returns 校验通过返回空字符串，否则返回错误提示
 */
async function validateInquirySource(items: RequisitionItem[]): Promise<string> {
	const sourcedItems = items.filter((item) => item.inquiryId !== undefined);

	if (sourcedItems.length === 0) return "";

	const inquiryIds = [...new Set(sourcedItems.map((item) => item.inquiryId!))];
	const [inquiries, quotes, inquiryItems] = await Promise.all([
		db.inquiries.bulkGet(inquiryIds),
		db.quotes.where("inquiryId").anyOf(inquiryIds).toArray(),
		db.inquiryItems.where("inquiryId").anyOf(inquiryIds).toArray(),
	]);
	const quoteIds = [...new Set(quotes.map((quote) => quote.id))];
	const quoteItems = quoteIds.length > 0 ? await db.quoteItems.where("quoteId").anyOf(quoteIds).toArray() : [];

	for (const [index, item] of items.entries()) {
		if (item.inquiryId === undefined) continue;

		const inquiry = inquiries.find((entry) => entry?.id === item.inquiryId);

		if (inquiry === undefined || inquiry.state !== INQUIRY_INFO.STATE[1]) {
			return `第 ${index + 1} 行：来源询价单不存在或尚未定标！`;
		}

		if (inquiry.awardSupplierId !== item.supplierId) {
			return `第 ${index + 1} 行：供应商必须为询价单的中标供应商！`;
		}

		const inquiryItem = inquiryItems.find(
			(entry) => entry.inquiryId === inquiry.id && entry.goodsId === item.goodsId && entry.skuId === item.skuId,
		);

		if (inquiryItem === undefined) {
			return `第 ${index + 1} 行：商品与规格不在来源询价明细中！`;
		}

		const quote = quotes.find(
			(entry) => entry.inquiryId === inquiry.id && entry.supplierId === inquiry.awardSupplierId,
		);

		if (quote === undefined || item.quoteId !== quote.id) {
			return `第 ${index + 1} 行：未找到对应的中标报价！`;
		}

		const quoteItem = quoteItems.find((entry) => entry.quoteId === quote.id && entry.inquiryItemId === inquiryItem.id);

		if (quoteItem === undefined || Math.abs(item.price - quoteItem.unitPrice) > 0.001) {
			return `第 ${index + 1} 行：采购单价必须等于中标单价！`;
		}
	}

	return "";
}

/**
 * 新增采购申请（含明细）：申请人与状态由系统写入
 *
 * @param data 申请数据（主键为 0）
 * @param items 申请明细列表
 *
 * @returns 新增结果响应
 */
async function createRequisition(data: Requisition, items: RequisitionItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();

	try {
		const invalid = await validateSupplierCategory(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const sourceInvalid = await validateInquirySource(items);

		if (sourceInvalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = sourceInvalid;

			return result;
		}

		const code = await buildRequisitionCode();
		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			code,
			applicantId: auth.employeeId,
			applicantName: auth.name,
			state: REQUISITION_INFO.STATE[0],
			estimatedAmount: items.reduce((sum, item) => sum + calcItemAmount(item.quantity, item.price), 0),
			reviewerId: undefined,
			reviewerName: undefined,
			reviewedAt: undefined,
			rejectReason: "",
			orderCount: 0,
		};

		let id = 0;

		await db.transaction("rw", db.requisitions, db.requisitionItems, async () => {
			id = await db.requisitions.add({
				...payload,
				createdAt: now,
			});

			await db.requisitionItems.bulkAdd(
				items.map((item) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					requisitionId: id,
					amount: calcItemAmount(item.quantity, item.price),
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
 * 编辑采购申请：仅「待审核」与「已驳回」可编辑，编辑后回到「待审核」等待重新审核
 *
 * 已驳回申请允许修改后重提，避免只能新建一张申请造成需求重复。
 *
 * @param data 申请数据
 * @param items 申请明细列表
 *
 * @returns 更新结果响应
 */
async function updateRequisition(data: Requisition, items: RequisitionItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.requisitions.get(data.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		const editable = existing.state === REQUISITION_INFO.STATE[0] || existing.state === REQUISITION_INFO.STATE[2];

		if (!editable) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待审核」或「已驳回」的申请可编辑！";

			return result;
		}

		const invalid = await validateSupplierCategory(items);

		if (invalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = invalid;

			return result;
		}

		const sourceInvalid = await validateInquirySource(items);

		if (sourceInvalid !== "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = sourceInvalid;

			return result;
		}

		const isResubmit = existing.state === REQUISITION_INFO.STATE[2];
		const payload = {
			...omit(data, [TABLE_COLUMN.KEY.ID]),
			code: existing.code,
			applicantId: existing.applicantId,
			applicantName: existing.applicantName,
			state: REQUISITION_INFO.STATE[0],
			estimatedAmount: items.reduce((sum, item) => sum + calcItemAmount(item.quantity, item.price), 0),
			// 重新提交后清空上次审核痕迹，重新进入待审核
			reviewerId: undefined,
			reviewerName: "",
			reviewedAt: undefined,
			rejectReason: "",
		};

		await db.transaction("rw", db.requisitions, db.requisitionItems, async () => {
			await db.requisitions.update(data.id, {
				...payload,
				updatedAt: now,
			});

			await db.requisitionItems.where("requisitionId").equals(data.id).delete();
			await db.requisitionItems.bulkAdd(
				items.map((item) => ({
					...omit(item, [TABLE_COLUMN.KEY.ID]),
					requisitionId: data.id,
					amount: calcItemAmount(item.quantity, item.price),
					createdAt: now,
				})),
			);
		});

		await writeLog(
			data.id,
			BIZ_TYPE,
			isResubmit ? OPERATE_TYPE.RESUBMIT : OPERATE_TYPE.UPDATE,
			diffRecord(existing, { ...existing, ...payload } as Requisition),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = isResubmit ? "申请已修改并重新提交审核！" : RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 审核采购申请：通过写入审核人与时间，驳回必须填写原因
 *
 * @param id 申请主键
 * @param approved 是否通过
 * @param rejectReason 驳回原因（驳回时必填）
 *
 * @returns 审核结果响应
 */
async function reviewRequisition(id: number, approved: boolean, rejectReason: string = ""): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();

	try {
		const existing = await db.requisitions.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== REQUISITION_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待审核」的申请可审核！";

			return result;
		}

		if (!approved && rejectReason.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写驳回原因！";

			return result;
		}

		const payload = {
			state: approved ? REQUISITION_INFO.STATE[1] : REQUISITION_INFO.STATE[2],
			reviewerId: auth.employeeId,
			reviewerName: auth.name,
			reviewedAt: now,
			rejectReason: approved ? "" : rejectReason.trim(),
		};

		await db.requisitions.update(id, {
			...payload,
			updatedAt: now,
		});

		await writeLog(
			id,
			BIZ_TYPE,
			approved ? OPERATE_TYPE.APPROVE : OPERATE_TYPE.REJECT,
			diffRecord(existing, { ...existing, ...payload }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = approved ? "申请已通过审核！" : "申请已驳回！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 生成未占用的采购订单编码
 *
 * @param base 时间戳基数
 * @param start 起始序号
 *
 * @returns 订单编码
 */
async function buildOrderCode(base: number, start: number): Promise<string> {
	let sequence = start;
	let code = `CG${base}${sequence}`;

	while ((await db.purchaseOrders.where("code").equals(code).count()) > 0) {
		code = `CG${base}${++sequence}`;
	}

	return code;
}

/**
 * 按申请行的建议供应商拆单生成采购订单：申请与订单在同一事务内落库
 *
 * @param id 申请主键
 *
 * @returns 生成结果响应，message 中带生成数量
 */
async function generatePurchaseOrders(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.requisitions.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== REQUISITION_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已通过」的申请可生成采购订单！";

			return result;
		}

		const items = await fetchRequisitionItems(id);

		if (items.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该申请没有商品行，无法生成采购订单！";

			return result;
		}

		if (items.some((item) => item.supplierId === 0)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "存在未指定建议供应商的申请行，请先完善申请！";

			return result;
		}

		// 申请审批后供应商可能被停用或删除，生成订单前必须复核，避免向失效供应商下单
		const supplierList = await db.suppliers.bulkGet([...new Set(items.map((item) => item.supplierId))]);
		const stoppedSupplier = supplierList.find(
			(supplier) => supplier !== undefined && supplier.state !== SUPPLIER_INFO.STATE[1],
		);

		if (supplierList.some((supplier) => supplier === undefined) || stoppedSupplier !== undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message =
				stoppedSupplier === undefined
					? "申请行中的供应商已被删除，无法生成采购订单！"
					: `供应商「${stoppedSupplier.name}」已停止合作，无法生成采购订单！`;

			return result;
		}

		// 已签合同的供应商需至少有一份合同在有效期内；未签合同放行，避免阻断未走合同的合作
		const supplierIds = [...new Set(items.map((item) => item.supplierId))];
		const contractGroups = await Promise.all(
			supplierIds.map(async (supplierId) => ({
				supplierId,
				contracts: await db.contracts.where("supplierId").equals(supplierId).toArray(),
			})),
		);
		const expiredContract = contractGroups.find(
			({ contracts }) =>
				contracts.length > 0 &&
				!contracts.some(
					(contract) =>
						(contract.startDate === null || !dayjs(now).isBefore(dayjs(contract.startDate), "day")) &&
						(contract.endDate === null || !dayjs(now).isAfter(dayjs(contract.endDate), "day")),
				),
		);

		if (expiredContract !== undefined) {
			const supplierName = supplierList.find((supplier) => supplier?.id === expiredContract.supplierId)?.name ?? "";

			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `供应商「${supplierName}」的合同均已过期，请先续签后再生成采购订单！`;

			return result;
		}

		const groups = groupBy(items, (item) => item.supplierId);
		const base = dayjs(now).unix();
		const orderIds: number[] = [];

		await db.transaction("rw", db.requisitions, db.purchaseOrders, db.purchaseOrderItems, async () => {
			// 事务内重读申请：多标签页同时点「生成采购订单」时，事务外的状态与单据数校验会同时通过，
			// 从而各建一套订单造成重复下单，这里以最新状态与既有订单数做幂等兜底
			const fresh = await db.requisitions.get(id);

			if (fresh === undefined || fresh.state !== REQUISITION_INFO.STATE[1]) {
				conflict = "申请状态已变更，请刷新后重试！";

				throw new Error(conflict);
			}

			// 幂等校验只统计「未取消且未拒绝」的有效订单：取消订单会把申请回退为「已通过」，
			// 若把作废订单也算作已生成，回退后申请永远无法再次下单，需求会永久挂空
			const siblings = await db.purchaseOrders.where("requisitionId").equals(id).toArray();
			const activeCount = siblings.filter(
				(row) => row.state !== ORDER_INFO.STATE[7] && row.state !== ORDER_INFO.STATE[5],
			).length;

			if (activeCount > 0) {
				conflict = "该申请已生成采购订单，请刷新后重试！";

				throw new Error(conflict);
			}

			let sequence = 1;

			for (const [supplierIdText, group] of Object.entries(groups)) {
				const supplierId = Number(supplierIdText);
				const code = await buildOrderCode(base, sequence);
				const totalAmount = roundAmount(
					group.reduce((sum, item) => sum + calcItemAmount(item.quantity, item.price), 0),
				);

				sequence++;

				const orderId = await db.purchaseOrders.add({
					code,
					requisitionId: id,
					requisitionCode: fresh.code,
					supplierId,
					supplierName: group[0]?.supplierName ?? "",
					expectDate: fresh.expectDate,
					totalAmount,
					state: ORDER_INFO.STATE[0],
					carrier: "",
					trackingNo: "",
					estimatedArrival: null,
					rejectReason: "",
					status: true,
					createdAt: now,
				});

				await db.purchaseOrderItems.bulkAdd(
					group.map((item) => ({
						orderId,
						requisitionItemId: item.id,
						goodsId: item.goodsId,
						skuId: item.skuId,
						name: item.name,
						spec: item.spec,
						unit: item.unit,
						quantity: item.quantity,
						price: item.price,
						amount: calcItemAmount(item.quantity, item.price),
						receivedQuantity: 0,
						shippedQuantity: 0,
						status: true,
						createdAt: now,
					})),
				);

				orderIds.push(orderId);
			}

			await db.requisitions.update(id, {
				state: REQUISITION_INFO.STATE[3],
				orderCount: orderIds.length,
				updatedAt: now,
			});
		});

		await writeLog(
			id,
			BIZ_TYPE,
			OPERATE_TYPE.ORDER,
			diffRecord(existing, {
				...existing,
				state: REQUISITION_INFO.STATE[3],
				orderCount: orderIds.length,
			}),
		);

		await Promise.all(orderIds.map((orderId) => writeLog(orderId, ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE.CREATE)));

		result.code = HTTP_CODE.CREATED;
		result.message = `已生成 ${orderIds.length} 张采购订单！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 取消采购申请：仅「待审核」或「已通过」且未生成订单的申请可取消
 *
 * 取消后单据流转为「已取消」终态，不再可编辑/审核/生成订单；
 * 已生成订单的申请存在下游采购单据，不允许在此取消，需先处理采购订单侧。
 *
 * @param id 申请主键
 *
 * @returns 取消结果响应
 */
async function cancelRequisition(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.requisitions.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 仅待审核（撤回）或已通过（未生成订单）可取消；已生成订单存在下游单据，已驳回为终态
		if (existing.state !== REQUISITION_INFO.STATE[0] && existing.state !== REQUISITION_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待审核」或「已通过」的申请可取消！";

			return result;
		}

		const payload = {
			state: REQUISITION_INFO.STATE[4],
			updatedAt: now,
		};

		await db.requisitions.update(id, payload);

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CANCEL, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "采购申请已取消！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_REQUISITION,
	COLUMN_REQUISITION_ITEM,
	INITIAL_REQUISITION,
	INITIAL_REQUISITION_ITEM,
	OPERATE_TYPE,
	REQUISITION_TAG,
	buildRequisitionCode,
	calcItemAmount,
	cancelRequisition,
	createRequisition,
	fetchRequisitionItems,
	generatePurchaseOrders,
	reviewRequisition,
	updateRequisition,
};
