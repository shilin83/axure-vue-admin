import { omit } from "es-toolkit/object";

/** 我的报价字段与标签 */
const COLUMN_MY_QUOTES = {
	KEY: {
		CODE: "code",
		TITLE: "title",
		DEADLINE: "deadline",
		TOTAL: "totalAmount",
		QUOTED_AT: "quotedAt",
		STATE: "state",
	},
	LABEL: {
		CODE: "询价编码",
		TITLE: "询价标题",
		DEADLINE: "报价截止时间",
		TOTAL: "我的报价总额",
		QUOTED_AT: "报价时间",
		STATE: "状态",
	},
} as const;

/** 报价明细引用的询价商品字段与标签 */
const COLUMN_QUOTE_ITEM = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "询价数量",
	},
} as const;

/** 供应商侧状态标签配色 */
const QUOTE_TAG = {
	待报价: "warning",
	已报价: "primary",
	中标: "success",
	未中标: "info",
	已取消: "info",
} as const;

/** 操作日志业务类型 */
const BIZ_TYPE = "供应商报价";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "提交报价",
	UPDATE: "修改报价",
} as const;

/**
 * 推导供应商侧报价状态
 *
 * @param inquiry 询价单
 * @param quote 本供应商报价单
 * @param supplierId 当前供应商主键
 *
 * @returns 报价状态
 */
function deriveQuoteState(
	inquiry: Inquiry,
	quote: Optional<Quote>,
	supplierId: number,
): QuoteState {
	if (inquiry.state === INQUIRY_INFO.STATE[2]) return "已取消";

	if (inquiry.state === INQUIRY_INFO.STATE[1]) {
		return inquiry.awardSupplierId === supplierId ? "中标" : "未中标";
	}

	return quote === undefined ? "待报价" : "已报价";
}

/**
 * 判断询价单是否已过报价截止时间
 *
 * @param inquiry 询价单
 *
 * @returns 已截止返回 true
 */
function isExpired(inquiry: Inquiry): boolean {
	return dayjs(inquiry.deadline).isBefore(dayjs());
}

/**
 * 查询报价单明细
 *
 * @param quoteId 报价单主键
 *
 * @returns 报价明细列表
 */
async function fetchQuoteItems(quoteId: number): Promise<QuoteItem[]> {
	return db.quoteItems.where("quoteId").equals(quoteId).toArray();
}

/**
 * 保存供应商报价：不存在时新增，存在时覆盖式更新明细，同一事务内完成
 *
 * @param inquiry 询价单
 * @param supplierId 当前供应商主键
 * @param items 询价明细（用于计算小计）
 * @param rows 报价明细草稿（主键为 0）
 *
 * @returns 保存结果响应
 */
async function saveQuote(
	inquiry: Inquiry,
	supplierId: number,
	items: InquiryItem[],
	rows: QuoteItem[],
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.inquiries.get(inquiry.id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== INQUIRY_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "询价单已结束，不能再报价！";

			return result;
		}

		if (isExpired(existing)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "已超过报价截止时间，无法报价！";

			return result;
		}

		if (!existing.supplierIds.includes(supplierId)) {
			result.code = HTTP_CODE.FORBIDDEN;
			result.message = "您未被邀请参与本次询价！";

			return result;
		}

		const invalid = rows.some((row) => !(row.unitPrice > 0) || !Number.isInteger(row.leadTime) || row.leadTime <= 0);

		if (rows.length !== items.length || invalid) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请完整填写每一行的含税单价与供货周期！";

			return result;
		}

		const quantityMap = new Map(items.map((item) => [item.id, item.quantity]));
		const totalAmount = rows.reduce(
			(sum, row) => sum + roundAmount(row.unitPrice * (quantityMap.get(row.inquiryItemId) ?? 0)),
			0,
		);

		const quote = await db.quotes.where("[inquiryId+supplierId]").equals([inquiry.id, supplierId]).first();
		let quoteId = quote?.id ?? 0;

		await db.transaction("rw", db.quotes, db.quoteItems, async () => {
			if (quote === undefined) {
				quoteId = await db.quotes.add({
					inquiryId: inquiry.id,
					supplierId,
					totalAmount,
					quotedAt: now,
					status: true,
					createdAt: now,
				});
			} else {
				await db.quotes.update(quote.id, {
					totalAmount,
					quotedAt: now,
					updatedAt: now,
				});

				await db.quoteItems.where("quoteId").equals(quote.id).delete();
			}

			await db.quoteItems.bulkAdd(
				rows.map((row) => ({
					...omit(row, [TABLE_COLUMN.KEY.ID]),
					quoteId,
					createdAt: now,
				})),
			);
		});

		await writeLog(
			quoteId,
			BIZ_TYPE,
			quote === undefined ? OPERATE_TYPE.CREATE : OPERATE_TYPE.UPDATE,
		);

		result.code = quote === undefined ? HTTP_CODE.CREATED : HTTP_CODE.NO_CONTENT;
		result.message = quote === undefined ? "报价提交成功！" : "报价已更新！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_MY_QUOTES,
	COLUMN_QUOTE_ITEM,
	OPERATE_TYPE,
	QUOTE_TAG,
	deriveQuoteState,
	fetchQuoteItems,
	isExpired,
	saveQuote,
};
