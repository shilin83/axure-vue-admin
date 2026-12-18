import type { ReturnableLine } from "../types";

/** 销售退货单字段与标签 */
const COLUMN_SALES_RETURN = {
	KEY: {
		CODE: "code",
		ORDER: "orderCode",
		CUSTOMER: "customerName",
		AMOUNT: "amount",
		OFFSET: "offsetAmount",
		REFUND: "refundAmount",
		STATE: "state",
		REASON: "reason",
		CREATED_AT: "createdAt",
		HANDLER: "handlerName",
	},
	LABEL: {
		CODE: "退货单号",
		ORDER: "来源订单",
		CUSTOMER: "客户",
		AMOUNT: "退货金额",
		OFFSET: "应收冲减",
		REFUND: "线下退款",
		STATE: "状态",
		REASON: "退货原因",
		CREATED_AT: "生成时间",
		HANDLER: "处理人",
	},
} as const;

/** 销售退货明细字段与标签 */
const COLUMN_SALES_RETURN_ITEM = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		PRICE: "price",
		AMOUNT: "amount",
		SLOT: "slotCode",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "退货数量",
		PRICE: "销售单价",
		AMOUNT: "金额",
		SLOT: "回库库位",
	},
} as const;

/** 退货登记行字段与标签 */
const COLUMN_RETURN_LINE = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		SHIPPED: "shipped",
		RETURNED: "returned",
		AVAILABLE: "available",
		QUANTITY: "quantity",
		SLOT: "slotId",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		SHIPPED: "已出库",
		RETURNED: "已退",
		AVAILABLE: "可退",
		QUANTITY: "本次退货",
		SLOT: "回库库位",
	},
} as const;

/** 操作日志业务类型 */
const BIZ_TYPE = "销售退货";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增销售退货",
	CONFIRM: "确认退货",
	DELETE: "删除销售退货",
} as const;

/**
 * 应收冲减展示文案
 *
 * 已退货展示冲减金额与应收单号；待确认展示「确认后冲减」；来源出库未挂应收时展示「无来源应收」。
 *
 * @param row 销售退货单
 *
 * @returns 冲减状态文案
 */
function receivableOffsetText(row: SalesReturn): string {
	if (row.state === SALES_RETURN_INFO.STATE[1]) {
		if (row.offsetAmount === undefined || row.offsetAmount <= 0) return "无来源应收";

		const code = row.receivableCode === undefined ? "" : `（${row.receivableCode}）`;

		return `冲减 ${formatMoney(row.offsetAmount)}${code}`;
	}

	return row.amount > 0 ? "确认后冲减" : "-";
}

/**
 * 线下退款展示文案
 *
 * 退款口径仅冲减来源应收：实收已超过冲减后净应收时，超出部分需财务线下退回客户，不生成退款单。
 *
 * @param row 销售退货单
 *
 * @returns 线下退款文案
 */
function refundText(row: SalesReturn): string {
	if (row.needOfflineRefund === true && (row.refundAmount ?? 0) > 0) {
		return `需线下退款 ${formatMoney(row.refundAmount ?? 0)}`;
	}

	return "-";
}

/**
 * 查询退货单明细
 *
 * @param returnId 退货单主键
 *
 * @returns 退货明细列表
 */
async function fetchSalesReturnItems(returnId: number): Promise<SalesReturnItem[]> {
	return db.salesReturnItems.where("returnId").equals(returnId).toArray();
}

/**
 * 计算来源订单的可退明细
 *
 * 已出库数量来自来源出库单明细（按 SKU 汇总），已退数量包含待确认与已退货单据，
 * 避免待确认期间重复登记造成超退；单价快照取出来源出库明细。
 *
 * @param order 已完成销售订单
 * @param returns 全部退货单
 * @param items 全部退货明细
 *
 * @returns 可退明细行列表，订单无出库单时返回空数组
 */
async function buildReturnableLines(
	order: SalesOrder,
	returns: SalesReturn[],
	items: SalesReturnItem[],
): Promise<ReturnableLine[]> {
	if (order.outboundId === undefined) return [];

	const outboundItems = await db.outboundItems.where("outboundId").equals(order.outboundId).toArray();
	const rows = new Map<number, ReturnableLine>();

	outboundItems.forEach((item) => {
		const row = rows.get(item.skuId) ?? {
			goodsId: item.goodsId,
			skuId: item.skuId,
			name: item.name,
			spec: item.spec,
			unit: item.unit,
			price: item.price,
			shipped: 0,
			returned: 0,
			available: 0,
		};

		row.shipped += item.quantity;
		row.price = item.price;
		rows.set(item.skuId, row);
	});

	// 已退口径包含待确认单：单据一旦登记即占用可退额度，防止同一批货被重复退货
	const returnIds = returns.filter((row) => row.orderId === order.id).map((row) => row.id);
	const returned = new Map<number, number>();

	items
		.filter((item) => returnIds.includes(item.returnId))
		.forEach((item) => returned.set(item.skuId, (returned.get(item.skuId) ?? 0) + item.quantity));

	return [...rows.values()].map((row) => {
		const done = returned.get(row.skuId) ?? 0;

		return { ...row, returned: done, available: Math.max(0, row.shipped - done) };
	});
}

/**
 * 生成未占用的销售退货单号
 *
 * @param sequence 起始序号
 *
 * @returns 退货单号，格式 XT{unix}{序号}
 */
function buildReturnCode(sequence: number): string {
	return `XT${dayjs().unix()}${sequence}`;
}

/**
 * 新增销售退货单：基于已完成订单登记退货数量与回库库位，状态为「待确认」
 *
 * 本动作只登记单据，不回库、不冲减应收；确认时由 confirmSalesReturn 同事务完成
 * 库存回增、库位回填与来源应收冲减。
 *
 * @param orderId 来源销售订单主键（需已完成）
 * @param lines 退货行（SKU + 退货数量 + 回库库位）
 * @param reason 退货原因
 *
 * @returns 创建结果响应
 */
async function createSalesReturn(
	orderId: number,
	lines: { skuId: number; quantity: number; slotId: number }[],
	reason: string,
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const order = await db.salesOrders.get(orderId);

		if (order === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 只有完成出库并生成应收的订单才有货可退
		if (order.state !== SALES_ORDER_INFO.STATE[4]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已完成」的销售订单可登记退货！";

			return result;
		}

		if (order.outboundId === undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该订单无关联出库单，无法登记退货！";

			return result;
		}

		const trimmed = reason.trim();

		if (trimmed === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写退货原因！";

			return result;
		}

		if (trimmed.length > 200) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "退货原因不能超过 200 字！";

			return result;
		}

		// 退货数量为 0 的行视为本次不退
		const validLines = lines.filter((line) => line.quantity > 0);

		if (validLines.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写退货数量！";

			return result;
		}

		if (validLines.some((line) => !Number.isInteger(line.quantity) || line.quantity <= 0)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "退货数量必须为正整数！";

			return result;
		}

		if (new Set(validLines.map((line) => line.skuId)).size !== validLines.length) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "同一商品不能重复登记退货！";

			return result;
		}

		if (new Set(validLines.map((line) => line.slotId)).size !== validLines.length) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "同一库位不能重复回库！";

			return result;
		}

		const returns = await db.salesReturns.toArray();
		const items = await db.salesReturnItems.toArray();
		const returnable = await buildReturnableLines(order, returns, items);
		const returnableMap = new Map(returnable.map((line) => [line.skuId, line]));
		/** 回库库位编码快照：事务内按最新库位数据覆盖，避免使用事务外的过期编码 */
		const slotCodeMap = new Map<number, string>();

		for (const line of validLines) {
			const source = returnableMap.get(line.skuId);

			if (source === undefined) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "存在商品不在来源出库单内，不能登记退货！";

				return result;
			}

			if (line.quantity > source.available) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `商品「${source.name}」退货数量超过可退数量（最多 ${source.available}）！`;

				return result;
			}

			const slot = await db.shelfSlots.get(line.slotId);

			if (slot === undefined || slot.status === false) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "回库库位不存在或已停用！";

				return result;
			}

			// 一个库位最多摆放一个 SKU：空闲库位可回库，已占用库位必须同 SKU
			if (slot.skuId !== undefined && slot.skuId !== line.skuId) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `库位 ${slot.code} 已存放其他商品，请重新选择回库库位！`;

				return result;
			}

			slotCodeMap.set(line.slotId, slot.code);
		}

		const returnRows = validLines.map((line) => {
			const source = returnableMap.get(line.skuId)!;

			return {
				...line,
				goodsId: source.goodsId,
				name: source.name,
				spec: source.spec,
				unit: source.unit,
				price: source.price,
				amount: roundAmount(line.quantity * source.price),
			};
		});
		const totalAmount = roundAmount(returnRows.reduce((sum, row) => sum + row.amount, 0));

		let id = 0;
		let code = "";

		await db.transaction(
			"rw",
			[db.salesReturns, db.salesReturnItems, db.salesOrders, db.outboundItems, db.shelfSlots],
			async () => {
				// 事务内重读来源订单、已退额度与回库库位：多标签页并发登记时事务外的校验会同时通过，
				// 造成同一批货被重复退货、同一 SKU 被退到已被占用的库位
				const freshOrder = await db.salesOrders.get(orderId);

				if (
					freshOrder === undefined ||
					freshOrder.state !== SALES_ORDER_INFO.STATE[4] ||
					freshOrder.outboundId === undefined
				) {
					conflict = "订单状态已变更，请刷新后重试！";

					throw new Error(conflict);
				}

				const freshReturnable = new Map(
					(
						await buildReturnableLines(freshOrder, await db.salesReturns.toArray(), await db.salesReturnItems.toArray())
					).map((line) => [line.skuId, line]),
				);

				for (const line of validLines) {
					if (line.quantity > (freshReturnable.get(line.skuId)?.available ?? 0)) {
						conflict = "退货数量超过可退额度，请刷新后重试！";

						throw new Error(conflict);
					}

					const freshSlot = await db.shelfSlots.get(line.slotId);

					// 一个库位最多摆放一个 SKU：空闲库位可回库，已占用库位必须同 SKU
					if (
						freshSlot === undefined ||
						freshSlot.status === false ||
						(freshSlot.skuId !== undefined && freshSlot.skuId !== line.skuId)
					) {
						conflict = "回库库位已被占用，请重新选择库位！";

						throw new Error(conflict);
					}

					slotCodeMap.set(line.slotId, freshSlot.code);
				}

				// 单号在事务内生成并查重，避免同秒并发登记产生重号（code 上有唯一索引）
				let sequence = await db.salesReturns.count();

				sequence += 1;
				code = buildReturnCode(sequence);

				while ((await db.salesReturns.where("code").equals(code).count()) > 0) {
					code = buildReturnCode(++sequence);
				}

				id = await db.salesReturns.add({
					code,
					orderId: freshOrder.id,
					orderCode: freshOrder.code,
					outboundId: freshOrder.outboundId,
					outboundCode: freshOrder.outboundCode,
					customerId: freshOrder.customerId,
					customerName: freshOrder.customerName,
					amount: totalAmount,
					state: SALES_RETURN_INFO.STATE[0],
					reason: trimmed,
					remark: "",
					status: true,
					createdAt: now,
				});

				await db.salesReturnItems.bulkAdd(
					returnRows.map((row) => ({
						returnId: id,
						goodsId: row.goodsId,
						skuId: row.skuId,
						name: row.name,
						spec: row.spec,
						unit: row.unit,
						quantity: row.quantity,
						price: row.price,
						amount: row.amount,
						slotId: row.slotId,
						slotCode: slotCodeMap.get(row.slotId) ?? "",
						status: true,
						createdAt: now,
					})),
				);
			},
		);

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CREATE, { before: {}, after: { code, amount: totalAmount } });

		result.code = HTTP_CODE.CREATED;
		result.message = `已创建销售退货单 ${code}（退货金额 ${totalAmount.toFixed(2)} 元），请在列表中确认退货以回库并冲减应收！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 确认销售退货：同事务完成退货回库与来源应收冲减
 *
 * 回库口径：按明细指定库位回填——空置库位写入 SKU 快照并置数量，已占用同 SKU 库位累加数量；
 * 库存台账 quantity 与 totalInbound 同步回增，保持「当前库存 = 累计入库 − 累计出库」恒等。
 *
 * 退款口径：只冲减来源应收单金额（amount），不生成退款单、不参与收付款核销；
 * 若实收金额已超过冲减后净应收，则在退货单上标记需线下退款金额，由财务线下退回客户。
 *
 * @param id 退货单主键
 *
 * @returns 确认结果响应
 */
async function confirmSalesReturn(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.salesReturns.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== SALES_RETURN_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待确认」的退货单可确认！";

			return result;
		}

		const items = await fetchSalesReturnItems(id);

		if (items.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "退货明细为空，无法确认！";

			return result;
		}

		// 前置校验库位可用性，避免进入事务后才发现占用导致整单回滚
		for (const item of items) {
			const slot = await db.shelfSlots.get(item.slotId);

			if (slot === undefined || slot.status === false) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `回库库位 ${item.slotCode} 不存在或已停用！`;

				return result;
			}

			if (slot.skuId !== undefined && slot.skuId !== item.skuId) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `回库库位 ${slot.code} 已存放其他商品，无法回库！`;

				return result;
			}
		}

		const receivable =
			existing.outboundId === undefined
				? undefined
				: await db.receivables.where("outboundId").equals(existing.outboundId).first();

		// 冲减不得超过应收余额，否则会把应收冲成负数
		if (receivable !== undefined && existing.amount > receivable.amount) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `退货金额 ${existing.amount.toFixed(2)} 元超过应收单 ${receivable.code} 金额 ${receivable.amount.toFixed(2)} 元，无法冲减！`;

			return result;
		}

		let receivableCode = "";
		let offsetAmount = 0;
		let refundAmount = 0;

		await db.transaction("rw", [db.salesReturns, db.shelfSlots, db.inventories, db.receivables], async () => {
			// 事务内重读单据状态：确认按钮可能被重复点击，事务外读到的「待确认」快照
			// 已过期时按旧快照再执行一次，会造成商品二次回库、应收二次冲减
			const fresh = await db.salesReturns.get(id);

			if (fresh === undefined || fresh.state !== SALES_RETURN_INFO.STATE[0]) {
				conflict = "退货单已确认或已删除，请刷新后重试！";

				throw new Error(conflict);
			}

			for (const item of items) {
				const slot = await db.shelfSlots.get(item.slotId);

				if (slot === undefined) throw new Error("库位不存在");

				await db.shelfSlots.update(slot.id, {
					quantity: slot.quantity + item.quantity,
					// 空置库位回库时写入 SKU 快照；已占用同 SKU 库位保持原快照
					skuId: slot.skuId ?? item.skuId,
					goodsId: slot.goodsId ?? item.goodsId,
					name: slot.name ?? item.name,
					spec: slot.spec ?? item.spec,
					unit: slot.unit ?? item.unit,
					updatedAt: now,
				});
			}

			// 按 SKU 汇总回增，避免同一 SKU 多库位明细重复读改写造成数量覆盖
			const quantityBySku = new Map<number, number>();

			items.forEach((item) => quantityBySku.set(item.skuId, (quantityBySku.get(item.skuId) ?? 0) + item.quantity));

			for (const [skuId, quantity] of quantityBySku) {
				const inventory = await db.inventories.where("skuId").equals(skuId).first();

				if (inventory === undefined) throw new Error("库存台账不存在");

				await db.inventories.update(inventory.id, {
					quantity: inventory.quantity + quantity,
					totalInbound: inventory.totalInbound + quantity,
					updatedAt: now,
				});
			}

			if (receivable !== undefined) {
				const current = await db.receivables.get(receivable.id);

				if (current !== undefined) {
					const before = roundAmount(current.amount);
					const after = roundAmount(before - existing.amount);
					// 实收超过冲减后净应收即为多收，需线下退款；应收余额归零即已结清
					const over = roundAmount(current.receivedAmount - after);
					const state =
						over > 0 || after === 0
							? FINANCE_INFO.RECEIVABLE.STATE[2]
							: current.receivedAmount > 0
								? FINANCE_INFO.RECEIVABLE.STATE[1]
								: FINANCE_INFO.RECEIVABLE.STATE[0];
					const summary =
						over > 0
							? `销售退货单 ${existing.code} 冲减 ${existing.amount.toFixed(2)} 元，实收超出净应收 ${over.toFixed(2)} 元，需线下退款`
							: `销售退货单 ${existing.code} 冲减 ${existing.amount.toFixed(2)} 元`;

					await db.receivables.update(current.id, {
						amount: after,
						state,
						closedAt: over > 0 || after === 0 ? now : undefined,
						remark: current.remark === "" ? summary : `${current.remark}；${summary}`,
						updatedAt: now,
					});

					receivableCode = current.code;
					offsetAmount = existing.amount;
					refundAmount = over > 0 ? over : 0;
				}
			}

			await db.salesReturns.update(id, {
				state: SALES_RETURN_INFO.STATE[1],
				handledAt: now,
				handlerId: auth.employeeId,
				handlerName: auth.name,
				receivableCode: receivableCode === "" ? undefined : receivableCode,
				offsetAmount: offsetAmount === 0 ? undefined : offsetAmount,
				needOfflineRefund: refundAmount > 0,
				refundAmount: refundAmount > 0 ? refundAmount : undefined,
				remark:
					receivableCode === ""
						? "来源出库未挂应收，本次仅回库"
						: refundAmount > 0
							? `已冲减应收单 ${receivableCode}，需线下退款 ${refundAmount.toFixed(2)} 元`
							: `已冲减应收单 ${receivableCode}`,
				updatedAt: now,
			});
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CONFIRM, {
			before: { state: existing.state },
			after: { state: SALES_RETURN_INFO.STATE[1], receivableCode, offsetAmount, refundAmount },
		});

		if (receivable !== undefined && receivableCode !== "") {
			// 应收冲减属于财务动作，日志落在财务域，便于在财务管理中按「应收红字冲销」追溯
			await writeLog(receivable.id, FINANCE_BIZ_TYPE, FINANCE_OPERATE_TYPE.RECEIVABLE_OFFSET, {
				before: { amount: receivable.amount },
				after: { amount: roundAmount(receivable.amount - offsetAmount), refundAmount },
			});
		}

		result.code = HTTP_CODE.NO_CONTENT;

		if (receivableCode === "") {
			result.message = "退货单已确认，商品已回库；来源出库未挂应收，无需冲减。";
		} else if (refundAmount > 0) {
			result.message = `退货单已确认：商品已回库并冲减应收单 ${receivableCode} ${offsetAmount.toFixed(2)} 元；实收超出净应收 ${refundAmount.toFixed(2)} 元，需线下退款！`;
		} else {
			result.message = `退货单已确认：商品已回库并冲减应收单 ${receivableCode} ${offsetAmount.toFixed(2)} 元！`;
		}
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 删除销售退货单：仅「待确认」可删除
 *
 * 待确认退货单尚未回库、也未冲减应收，删除只需清理单据与明细；
 * 可退额度按「已出库 − 已退货 − 待确认」实时计算，删除后额度自动释放，
 * 因此无需回滚库存、库位或应收。
 *
 * @param id 退货单主键
 *
 * @returns 删除结果响应
 */
async function deleteSalesReturn(id: number): Promise<ResponseApi> {
	const result = responseData();

	try {
		const existing = await db.salesReturns.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== SALES_RETURN_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待确认」的退货单可删除！";

			return result;
		}

		await db.transaction("rw", db.salesReturns, db.salesReturnItems, async () => {
			await db.salesReturnItems.where("returnId").equals(id).delete();
			await db.salesReturns.delete(id);
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.DELETE, {
			before: { code: existing.code, amount: existing.amount },
			after: {},
		});

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "退货单已删除，可退额度已释放！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_RETURN_LINE,
	COLUMN_SALES_RETURN,
	COLUMN_SALES_RETURN_ITEM,
	OPERATE_TYPE,
	buildReturnableLines,
	confirmSalesReturn,
	createSalesReturn,
	deleteSalesReturn,
	fetchSalesReturnItems,
	receivableOffsetText,
	refundText,
};
