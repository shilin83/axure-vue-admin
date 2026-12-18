/** 退货单字段与标签 */
const COLUMN_RETURN = {
	KEY: {
		CODE: "code",
		ORDER: "orderCode",
		SUPPLIER: "supplierName",
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		AMOUNT: "amount",
		OFFSET: "offsetAmount",
		SOURCE: "source",
		REASON: "reason",
		STATE: "state",
		CREATED_AT: "createdAt",
		HANDLED_AT: "handledAt",
		HANDLER: "handlerName",
		REMARK: "remark",
	},
	LABEL: {
		CODE: "退货单号",
		ORDER: "来源订单",
		SUPPLIER: "供应商",
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "退货数量",
		AMOUNT: "退货金额",
		OFFSET: "应付冲销",
		SOURCE: "退货来源",
		REASON: "差异原因",
		STATE: "处理状态",
		CREATED_AT: "生成时间",
		HANDLED_AT: "处理时间",
		HANDLER: "处理人",
		REMARK: "处理备注",
	},
} as const;

/** 退货单处理状态标签配色 */
const RETURN_TAG = {
	待处理: "warning",
	已确认: "success",
	已关闭: "info",
} as const;

/** 操作日志业务类型 */
const BIZ_TYPE = "采购退货";

/** 操作日志类型 */
const OPERATE_TYPE = {
	CREATE: "新增退货单",
	CONFIRM: "确认退货",
	CLOSE: "关闭退货单",
} as const;

/**
 * 应付冲销展示文案
 *
 * 到货退回确认后展示红字冲销金额与应付单号；待处理展示「确认后冲销」；
 * 短收差异货物从未入库，本就不在实收挂账口径内，展示「不涉及」。
 *
 * @param row 退货单
 *
 * @returns 冲销状态文案
 */
function payableOffsetText(row: ReturnOrder): string {
	if (row.offsetAmount !== undefined && row.offsetAmount > 0) {
		const code = row.payableCode === undefined ? "" : `（${row.payableCode}）`;

		return `红字冲销 ${formatMoney(row.offsetAmount)}${code}`;
	}

	if (row.source !== RETURN_INFO.SOURCE[1]) return "不涉及（货未入库）";

	return (row.amount ?? 0) > 0 ? "确认后冲销" : "-";
}

/**
 * 回补供应商可供库存：到货退回是把实物退回供应商，货源可供量应同步回升
 *
 * 优先按 skuId 主键匹配货源，历史无主键数据回退「名称 + 规格」匹配，
 * 仍未匹配（供应商已不供该货）时静默跳过，不影响退货主流程。
 *
 * @param supplierId 供应商主键
 * @param item 退货单（含 skuId / 名称 / 规格快照）
 * @param quantity 本次退回数量
 * @param now 更新时间
 *
 * @returns 无内容
 */
async function restockSupplierStock(
	supplierId: number,
	item: ReturnOrder,
	quantity: number,
	now: Date,
): Promise<void> {
	const goods = await db.supplierGoods.where("supplierId").equals(supplierId).toArray();
	const matched =
		goods.find((row) => row.skuId === item.skuId) ??
		goods.find((row) => row.name === item.name && row.spec === item.spec);

	if (matched === undefined) return;

	await db.supplierGoods.update(matched.id, {
		goodsId: matched.goodsId ?? item.goodsId,
		skuId: matched.skuId ?? item.skuId,
		stock: matched.stock + quantity,
		updatedAt: now,
	});
}

/**
 * 确认退货：确认供应商已接收退回/短收差异，单据流转为「已确认」
 *
 * 按退货来源分流库存处理（统一库存出口口径）：
 * - 短收差异：货物从未入库，确认只做单据流转与日志留痕，不改动库存台账，避免二次扣减；
 * - 到货退回：货物已入库，确认即「报损出库」——在同一事务内生成一张已出库的报损出库单
 *   （含库位级出库明细），按库位扣减数量、扣到 0 清空 SKU 快照，平台库存按出库口径
 *   quantity 递减、totalOutbound 累加；totalReturned 仅作退货业务统计同步累加，
 *   保持「当前库存 = 累计入库 − 累计出库」自洽，库存出口单一可追溯。
 *   同一事务内按「退货数量 × 采购单价」对来源订单的应付单做红字冲销（offsetPayableByReturn），
 *   冲销额不得超过未付余额，否则拒绝确认，避免把已付款项冲成负数应付。
 *
 * @param id 退货单主键
 * @param logistics 退货物流（到货退回必填：公司与运单号；短收差异无需填写）
 *
 * @returns 确认结果响应
 */
async function confirmReturnOrder(
	id: number,
	logistics?: { carrier: string; trackingNo: string },
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();

	try {
		const existing = await db.returnOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== RETURN_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待处理」的退货单可确认！";

			return result;
		}

		const isArrivalReturn = existing.source === RETURN_INFO.SOURCE[1];
		let deducted = false;
		let outboundCode = "";
		// 冲销金额取退货单快照单价：历史单据无 price 时为 0，只扣库存不冲销
		const offsetAmount = roundAmount(existing.quantity * (existing.price ?? 0));
		let offset: PayableOffsetResult | undefined;

		if (isArrivalReturn) {
			// 到货退回为实物退回，需登记退货物流凭证
			const carrier = logistics?.carrier.trim() ?? "";
			const trackingNo = logistics?.trackingNo.trim() ?? "";

			if (carrier === "" || trackingNo === "") {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "到货退回需填写退货物流公司与运单号！";

				return result;
			}

			// 前置校验平台库存充足，避免进入事务后才发现不足导致部分回滚
			const inventory = await db.inventories.where("skuId").equals(existing.skuId).first();

			if (inventory === undefined || inventory.quantity < existing.quantity) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "平台库存不足，无法确认到货退回！";

				return result;
			}

			// 前置校验应付可冲销额度：已付款部分无法冲减，避免确认后应付变成负数
			if (offsetAmount > 0) {
				const payable = await db.payables.where("orderId").equals(existing.orderId).first();

				if (payable !== undefined) {
					const balance = roundAmount(payable.amount - payable.paidAmount);

					if (offsetAmount > balance) {
						result.code = HTTP_CODE.BAD_REQUEST;
						result.message = `应付单 ${payable.code} 未付余额仅 ${balance} 元，不足以冲销 ${offsetAmount} 元，请先调整付款或线下退款！`;

						return result;
					}
				}
			}
		}

		const payload: Partial<ReturnOrder> = {
			state: RETURN_INFO.STATE[1],
			handledAt: now,
			handlerId: auth.employeeId,
			handlerName: auth.name,
		};

		if (isArrivalReturn && logistics !== undefined) {
			payload.carrier = logistics.carrier.trim();
			payload.trackingNo = logistics.trackingNo.trim();
		}

		// 短收差异只锁单据表；到货退回需同时锁库位、库存台账、出库单与应付，保证扣减、出库凭证与冲销原子一致
		const tables = isArrivalReturn
			? [db.returnOrders, db.shelfSlots, db.inventories, db.outbounds, db.outboundItems, db.payables, db.supplierGoods]
			: [db.returnOrders];

		await db.transaction("rw", tables, async () => {
			if (isArrivalReturn) {
				// 生成报损出库单号，同一秒内多单不重号
				const unix = dayjs(now).unix();
				let seq = (await db.outbounds.count()) + 1;
				outboundCode = `CK${unix}${seq}`;

				while ((await db.outbounds.where("code").equals(outboundCode).count()) > 0) {
					outboundCode = `CK${unix}${++seq}`;
				}

				// 按库位依次扣减并记录库位级出库明细；扣到 0 清空 SKU 快照，与出库确认口径一致
				const slots = await db.shelfSlots.where("skuId").equals(existing.skuId).toArray();
				let remaining = existing.quantity;
				const lineItems: Omit<OutboundItem, "id">[] = [];

				for (const slot of slots) {
					if (remaining <= 0) break;

					const deduct = Math.min(slot.quantity, remaining);
					const rest = slot.quantity - deduct;

					await db.shelfSlots.update(slot.id, {
						quantity: rest,
						skuId: rest > 0 ? slot.skuId : undefined,
						goodsId: rest > 0 ? slot.goodsId : undefined,
						name: rest > 0 ? slot.name : undefined,
						spec: rest > 0 ? slot.spec : undefined,
						unit: rest > 0 ? slot.unit : undefined,
						updatedAt: now,
					});

					lineItems.push({
						outboundId: 0,
						goodsId: existing.goodsId,
						skuId: existing.skuId,
						name: existing.name,
						spec: existing.spec,
						unit: existing.unit,
						quantity: deduct,
						// 到货退回属于报损出库，不形成销售应收
						price: 0,
						amount: 0,
						slotId: slot.id,
						slotCode: slot.code,
						status: true,
						createdAt: now,
					});

					remaining -= deduct;
				}

				// 防御：库位合计不足（台账与库位已不一致）时中断事务回滚，避免库存被扣成负数
				if (remaining > 0) {
					throw new Error("库位库存不足，无法完成到货退回扣减");
				}

				// 生成已出库的报损出库单与库位级明细，作为库存出口凭证
				const outboundId = await db.outbounds.add({
					code: outboundCode,
					type: OUTBOUND_INFO.TYPE[2],
					state: OUTBOUND_INFO.STATE[1],
					target: `到货退回 · ${existing.supplierName}`,
					totalAmount: 0,
					outboundAt: now,
					operatorId: auth.employeeId,
					operatorName: auth.name,
					remark: `退货单 ${existing.code} 确认自动生成`,
					status: true,
					createdAt: now,
				});

				await db.outboundItems.bulkAdd(lineItems.map((item) => ({ ...item, outboundId })));

				const inventory = await db.inventories.where("skuId").equals(existing.skuId).first();

				if (inventory !== undefined) {
					await db.inventories.update(inventory.id, {
						quantity: inventory.quantity - existing.quantity,
						// 库存减少统一计入累计出库；累计退货仅作业务统计，不进恒等式
						totalOutbound: inventory.totalOutbound + existing.quantity,
						totalReturned: inventory.totalReturned + existing.quantity,
						updatedAt: now,
					});
				}

				payload.outboundCode = outboundCode;
				deducted = true;

				// 实物退回供应商：货源可供库存同事务回补，避免平台退货后供应商货源被长期少计
				await restockSupplierStock(existing.supplierId, existing, existing.quantity, now);

				// 与库存扣减同事务冲销来源订单应付：任一失败即整体回滚，避免「货已退、账未冲」
				if (offsetAmount > 0) {
					offset = await offsetPayableByReturn(existing, offsetAmount, now);

					if (offset !== undefined) {
						payload.payableCode = offset.code;
						payload.offsetAmount = offsetAmount;
					}
				}
			}

			await db.returnOrders.update(id, {
				...payload,
				updatedAt: now,
			});
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CONFIRM, diffRecord(existing, { ...existing, ...payload }));

		if (deducted) {
			// 同步记录一笔出库日志，便于在出库管理中追溯库存出口
			const outbound = await db.outbounds.where("code").equals(outboundCode).first();

			if (outbound !== undefined) {
				await writeLog(outbound.id, OUTBOUND_BIZ_TYPE, OUTBOUND_OPERATE_TYPE.CONFIRM);
			}
		}

		if (offset !== undefined) {
			// 应付冲销属于财务动作，日志落在财务域，便于在财务管理中按「应付红字冲销」追溯
			await writeLog(offset.id, FINANCE_BIZ_TYPE, FINANCE_OPERATE_TYPE.PAYABLE_OFFSET, {
				before: { amount: offset.before, remaining: offset.balanceBefore },
				after: { amount: offset.after, remaining: offset.balanceAfter, state: offset.state },
			});
		}

		result.code = HTTP_CODE.NO_CONTENT;

		if (!deducted) {
			result.message = "退货单已确认！";
		} else if (offset !== undefined) {
			result.message = `退货单已确认：已生成报损出库单并扣减库存，应付单 ${offset.code} 红字冲销 ${offsetAmount} 元！`;
		} else if (offsetAmount > 0) {
			result.message = "退货单已确认，已生成报损出库单并扣减库存；来源订单尚未生成应付，订单完成挂账时将按净入库数量计算！";
		} else {
			result.message = "退货单已确认，已生成报损出库单并扣减库存！";
		}
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 关闭退货单：供应商补发、让步接收或已线下处理时关闭单据
 *
 * 仅「短收差异」可关闭——短收差异货物从未入库，关闭只是登记「本批不补发」；
 * 「到货退回」货物已入库，直接关闭会绕过「报损出库 + 应付冲销」，
 * 造成实物已退但库存与应付未冲减，因此必须先确认退货。
 *
 * @param id 退货单主键
 * @param remark 关闭说明
 *
 * @returns 关闭结果响应
 */
async function closeReturnOrder(id: number, remark: string): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const auth = getAuth();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.returnOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 关闭语义是「本批不退了」：仅未处理的退货单可关闭，
		// 已确认单再关闭会覆盖原处理人、处理时间与物流痕迹，破坏已发生的出库与冲销凭证
		if (existing.state !== RETURN_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待处理」的退货单可关闭，已确认或已关闭的单据不可再操作！";

			return result;
		}

		// 到货退回的实物已入库，关闭会跳过报损出库与应付冲销，必须先走「确认退货」
		if (existing.source !== RETURN_INFO.SOURCE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "「到货退回」需先确认退货（回库报损出库并冲销应付），确认后不可关闭；仅「短收差异」可关闭！";

			return result;
		}

		if (remark.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写关闭说明！";

			return result;
		}

		const payload = {
			state: RETURN_INFO.STATE[2],
			handledAt: now,
			handlerId: auth.employeeId,
			handlerName: auth.name,
			remark: remark.trim(),
		};

		await db.transaction("rw", db.returnOrders, async () => {
			// 事务内重读：并发「确认退货」与「关闭」同时操作时，后提交者必须被拦截
			const fresh = await db.returnOrders.get(id);

			if (fresh === undefined || fresh.state !== RETURN_INFO.STATE[0]) {
				conflict = "退货单已被其他人处理，请刷新后重试！";

				throw new Error(conflict);
			}

			await db.returnOrders.update(id, {
				...payload,
				updatedAt: now,
			});
		});

		await writeLog(id, BIZ_TYPE, OPERATE_TYPE.CLOSE, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "退货单已关闭！";
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 创建到货退回退货单：基于已入库明细登记退回数量，生成「待处理」退货单
 *
 * 到货退回货物已入库，本动作只登记退货单（待处理），不立即扣减库存；
 * 在退货管理列表「确认退货」时，由 confirmReturnOrder 生成已出库的报损出库单并扣减库存台账与库位，
 * 库存减少统一计入累计出库，累计退货仅作业务统计，保持「当前库存 = 累计入库 − 累计出库」自洽。
 *
 * @param orderId 采购订单主键（需为已收货/已完成）
 * @param lines 退回行（skuId + 本批退回数量）
 * @param reason 退回原因
 *
 * @returns 创建结果响应
 */
async function createReturnOrder(
	orderId: number,
	lines: { skuId: number; quantity: number }[],
	reason: string,
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const order = await db.purchaseOrders.get(orderId);

		if (order === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 只有已收货或已完成的订单才有已入库明细可登记退回
		if (order.state !== ORDER_INFO.STATE[3] && order.state !== ORDER_INFO.STATE[4]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已收货」或「已完成」的订单可登记到货退回！";

			return result;
		}

		const trimmed = reason.trim();

		if (trimmed === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写退回原因！";

			return result;
		}

		if (trimmed.length > 200) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "退回原因不能超过 200 字！";

			return result;
		}

		// 仅取退回数量大于 0 的行，0 行视为本批不退
		const validLines = lines.filter((line) => line.quantity > 0);

		if (validLines.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写退回数量！";

			return result;
		}

		const invalid = validLines.some((line) => !Number.isInteger(line.quantity) || line.quantity <= 0);

		if (invalid) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "退回数量必须为正整数！";

			return result;
		}

		// 聚合该订单各 SKU 的已入库数量与已退数量，可退 = 已入库 - 已退
		const stockIns = await db.stockIns.where("orderId").equals(orderId).toArray();
		// 只有「到货退回且未关闭」的退货才真正占用可退额度：短收差异货物从未入库，
		// 已按实收口径排除在外；已关闭单表示本批不退了，额度必须释放，
		// 否则额度会被短收差异与关闭单永久占满，到货退回无法再登记
		const returns = (await db.returnOrders.where("orderId").equals(orderId).toArray()).filter(
			(row) => row.source === RETURN_INFO.SOURCE[1] && row.state !== RETURN_INFO.STATE[2],
		);
		// 采购单价快照：退货金额 = 退回数量 × 单价，确认退货时按此金额红字冲销应付
		const orderItems = await db.purchaseOrderItems.where("orderId").equals(orderId).toArray();
		const inboundMap = new Map<number, number>();
		const returnedMap = new Map<number, number>();
		const priceMap = new Map<number, number>();

		orderItems.forEach((item) => priceMap.set(item.skuId, item.price));

		stockIns.forEach((si) => inboundMap.set(si.skuId, (inboundMap.get(si.skuId) ?? 0) + si.quantity));
		returns.forEach((r) => returnedMap.set(r.skuId, (returnedMap.get(r.skuId) ?? 0) + r.quantity));

		for (const line of validLines) {
			const inbound = inboundMap.get(line.skuId) ?? 0;

			if (inbound <= 0) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "存在 SKU 无入库记录，不能登记退回！";

				return result;
			}

			const available = inbound - (returnedMap.get(line.skuId) ?? 0);

			if (line.quantity > available) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `退回数量超过可退数量（最多 ${available}）！`;

				return result;
			}
		}

		const unix = dayjs(now).unix();
		const returnIds: number[] = [];
		let totalAmount = 0;

		// 同一事务内写入所有退回行，避免部分成功造成可退口径错乱
		await db.transaction("rw", db.returnOrders, async () => {
			let seq = await db.returnOrders.count();

			for (const line of validLines) {
				const stockIn = stockIns.find((si) => si.skuId === line.skuId);
				const price = priceMap.get(line.skuId) ?? 0;
				const amount = roundAmount(line.quantity * price);

				seq += 1;
				totalAmount = roundAmount(totalAmount + amount);

				const payload: Omit<ReturnOrder, "id"> = {
					code: `TH${unix}${seq}`,
					orderId,
					orderCode: order.code,
					supplierId: order.supplierId,
					supplierName: order.supplierName,
					goodsId: stockIn?.goodsId ?? 0,
					skuId: line.skuId,
					name: stockIn?.name ?? "",
					spec: stockIn?.spec ?? "",
					unit: stockIn?.unit ?? "",
					quantity: line.quantity,
					price,
					amount,
					reason: trimmed,
					source: RETURN_INFO.SOURCE[1],
					state: RETURN_INFO.STATE[0],
					status: true,
					createdAt: now,
				};

				returnIds.push(await db.returnOrders.add(payload));
			}
		});

		await Promise.all(returnIds.map((id) => writeLog(id, BIZ_TYPE, OPERATE_TYPE.CREATE)));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = `已创建 ${returnIds.length} 条到货退回记录（退货金额 ${totalAmount.toFixed(2)} 元），请在列表中确认退货以扣减库存与冲销应付！`;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	BIZ_TYPE,
	COLUMN_RETURN,
	OPERATE_TYPE,
	RETURN_TAG,
	closeReturnOrder,
	confirmReturnOrder,
	createReturnOrder,
	payableOffsetText,
};
