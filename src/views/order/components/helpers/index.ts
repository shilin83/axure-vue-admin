/**
 * 取消订单回退采购申请的日志操作类型
 *
 * 业务类型取「采购申请」菜单名（与 requisition 模块日志口径一致），
 * 避免 order 模块反向依赖 requisition 的本地常量。
 */
const REQUISITION_ROLLBACK = "订单取消回退";

/** 采购订单字段与标签 */
const COLUMN_ORDER = {	KEY: {
		CODE: "code",
		REQUISITION: "requisitionCode",
		SUPPLIER: "supplierName",
		LINES: "lineCount",
		AMOUNT: "totalAmount",
		EXPECT_DATE: "expectDate",
		STATE: "state",
		SHIPPED_AT: "shippedAt",
		RECEIVED_AT: "receivedAt",
		CARRIER: "carrier",
		TRACKING_NO: "trackingNo",
		CONFIRMED_AT: "confirmedAt",
		COMPLETED_AT: "completedAt",
		ESTIMATED_ARRIVAL: "estimatedArrival",
		REJECT_REASON: "rejectReason",
	},
	LABEL: {
		CODE: "订单编码",
		REQUISITION: "来源申请",
		SUPPLIER: "供应商",
		LINES: "商品行数",
		AMOUNT: "订单金额",
		EXPECT_DATE: "期望到货日",
		STATE: "状态",
		SHIPPED_AT: "发货时间",
		RECEIVED_AT: "收货时间",
		CARRIER: "物流公司",
		TRACKING_NO: "运单号",
		CONFIRMED_AT: "确认时间",
		COMPLETED_AT: "完成时间",
		ESTIMATED_ARRIVAL: "预计到货日",
		REJECT_REASON: "拒绝原因",
	},
} as const;

/** 采购订单明细字段与标签 */
const COLUMN_ORDER_ITEM = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		PRICE: "price",
		AMOUNT: "amount",
		RECEIVED: "receivedQuantity",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "订单数量",
		PRICE: "采购单价（元）",
		AMOUNT: "小计（元）",
		RECEIVED: "实收数量",
	},
} as const;

/** 订单状态标签配色：统一取自全局常量，避免各端重复维护导致新增状态漏补 */
const ORDER_TAG = ORDER_STATE_TAG;

/**
 * 查询采购订单明细
 *
 * @param orderId 订单主键
 *
 * @returns 订单明细列表
 */
async function fetchOrderItems(orderId: number): Promise<PurchaseOrderItem[]> {
	return db.purchaseOrderItems.where("orderId").equals(orderId).toArray();
}

/**
 * 同步供应商可供库存：优先按 skuId 主键定位货源，历史无主键数据回退名称 + 规格匹配
 *
 * 命中后同时回填 goodsId / skuId：平台 SKU 与货源的关联一次建立后，
 * 后续收货扣减与退货回补不再依赖名称文本，商品改名也不会失配。
 *
 * @param supplierId 供应商主键
 * @param item 订单明细
 * @param quantity 本次收货数量
 * @param now 更新时间
 *
 * @returns 无内容
 */
async function syncSupplierStock(
	supplierId: number,
	item: PurchaseOrderItem,
	quantity: number,
	now: Date,
): Promise<void> {
	const goods = await db.supplierGoods.where("supplierId").equals(supplierId).toArray();
	const matched =
		goods.find((good) => good.skuId === item.skuId) ??
		goods.find((good) => good.name === item.name && good.spec === item.spec) ??
		goods.find((good) => good.spec === item.spec);

	if (matched === undefined) return;

	await db.supplierGoods.update(matched.id, {
		goodsId: matched.goodsId ?? item.goodsId,
		skuId: matched.skuId ?? item.skuId,
		// 供应商货源已被平台收货消耗，可供库存同步扣减且不为负
		stock: Math.max(0, matched.stock - quantity),
		updatedAt: now,
	});
}

/**
 * 平台登记收货：支持分批累加收货，可勾选将剩余未收数量按短收结案
 *
 * 每次收货为本批数量，累加到明细的实收数量；未收齐时订单保持「部分收货」可再次收货。
 * 收货只登记到货事实并生成「待入库」入库单（含预分配库位与批次效期），
 * 库存台账与库位数量由入库管理「确认入库」写入，避免到货即入账造成虚假库存。
 * 勾选结案后，剩余未收数量生成短收退货单，订单流转为「已收货」；短收货物从未入库，
 * 退货单只登记数量，不扣减库存台账与累计退货。
 *
 * @param id 订单主键
 * @param rows 本批接收数量行（明细主键与本批接收数量，0 表示本批不收）
 * @param diffReason 短收差异原因，结案存在剩余时必填
 * @param closeRemaining 是否将剩余未收数量按短收结案
 *
 * @returns 收货结果响应
 */
async function receiveOrder(
	id: number,
	rows: { id: number; receivedQuantity: number }[],
	diffReason: string,
	closeRemaining: boolean,
): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.purchaseOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 已发货、部分发货与部分收货均可登记收货：供应商分批发货后，平台可就已到货物收货
		if (
			existing.state !== ORDER_INFO.STATE[2] &&
			existing.state !== ORDER_INFO.STATE[8] &&
			existing.state !== ORDER_INFO.STATE[6]
		) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已发货」「部分发货」或「部分收货」的订单可收货！";

			return result;
		}

		const items = await fetchOrderItems(id);
		const rowIds = new Set(rows.map((row) => row.id));

		// 行主键必须与订单明细一一对应：重复行会让同一明细被多次累加库存与入库数量
		const coversAllItems = items.length > 0 && rows.length === items.length && rowIds.size === items.length;
		const invalid = rows.some((row) => {
			const item = items.find((detail) => detail.id === row.id);

			if (item === undefined) return true;
			if (!Number.isInteger(row.receivedQuantity)) return true;

			// 本批数量不能为负，也不能超过该明细的已发未收数量，避免接收尚未发出的货物
			const remaining = Math.max(0, item.shippedQuantity - item.receivedQuantity);

			return row.receivedQuantity < 0 || row.receivedQuantity > remaining;
		});

		if (!coversAllItems || invalid) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "收货明细必须与订单明细一一对应，且本批数量为 0 到已发未收数量之间的整数！";

			return result;
		}

		const reason = diffReason.trim();
		const hasReceived = rows.some((row) => row.receivedQuantity > 0);
		// 收完本批后是否全部收齐：全部明细的「已收 + 本批」等于订单数量
		const allReceivedAfter = items.every((item) => {
			const batch = rows.find((row) => row.id === item.id)?.receivedQuantity ?? 0;

			return item.receivedQuantity + batch === item.quantity;
		});
		// 勾选结案且仍有剩余时，剩余数量生成短收退货单并结案
		const willClose = closeRemaining && !allReceivedAfter;
		// 全部收齐或结案后置为已收货，否则保持部分收货以待下一批
		const nextState = allReceivedAfter || willClose ? ORDER_INFO.STATE[3] : ORDER_INFO.STATE[6];

		// 既无本批收货又不结案，属于空操作，直接拦截
		if (!hasReceived && !willClose) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写本批收货数量，或勾选「剩余按短收结案」！";

			return result;
		}

		if (willClose && reason === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "存在短收差异，请填写差异原因！";

			return result;
		}

		if (reason.length > 200) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "差异原因不能超过 200 字！";

			return result;
		}

		const { employeeId: operatorId, name: operatorName } = getAuth();
		const unix = dayjs(now).unix();
		const returnIds: number[] = [];

		// 库位分配依赖货架分类与当前占用情况，事务外一次性读取，事务内只写库位
		const [shelves, slotList, goodsList] = await Promise.all([
			db.shelves.toArray(),
			db.shelfSlots.toArray(),
			db.goods.bulkGet([...new Set(items.map((item) => item.goodsId))]),
		]);

		/**
		 * 为入库行分配库位：优先同 SKU 已有库位，其次该品类货架的空闲库位
		 *
		 * @param item 订单明细
		 *
		 * @returns 可写入的库位，无可用库位时为 undefined
		 */
		const pickSlot = (pool: ShelfSlot[], item: PurchaseOrderItem): Optional<ShelfSlot> => {
			const same = pool.find((slot) => slot.skuId === item.skuId);

			if (same !== undefined) return same;

			const category = goodsList.find((goods) => goods?.id === item.goodsId)?.category;
			const shelfIds = new Set(
				shelves.filter((shelf) => shelf.category === category && shelf.status !== false).map((shelf) => shelf.id),
			);

			return pool.find((slot) => slot.skuId === undefined && slot.status !== false && shelfIds.has(slot.shelfId));
		};

		// 收货前预演库位分配：待入库单必须携带可写入的库位，否则确认入库时必然失败，
		// 因此某行分配不到库位时整单拦截，先让用户补库位再收货
		const previewPool = slotList.map((slot) => ({ ...slot }));

	for (const row of rows) {
		if (row.receivedQuantity <= 0) continue;

		const previewItem = items.find((detail) => detail.id === row.id);

		if (previewItem === undefined) continue;

		const previewSlot = pickSlot(previewPool, previewItem);

		if (previewSlot === undefined) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `商品「${previewItem.name}」暂无可用库位，请先在货架管理中预留空库位后再收货！`;

			return result;
		}

		// 预演占用：对象字面量在赋值前求值，quantity 仍基于占用前的旧快照计算
		Object.assign(previewSlot, {
			skuId: previewItem.skuId,
			goodsId: previewItem.goodsId,
			name: previewItem.name,
			spec: previewItem.spec,
			unit: previewItem.unit,
			quantity: (previewSlot.skuId === previewItem.skuId ? previewSlot.quantity : 0) + row.receivedQuantity,
		});
	}

	let inboundId = 0;
		// 事务内重算后的订单状态，供事务外的日志与提示使用
		let nextStateNow = nextState;

		await db.transaction(
			"rw",
			[
				db.purchaseOrders,
				db.purchaseOrderItems,
				db.goods,
				db.stockIns,
				db.returnOrders,
				db.supplierGoods,
				db.inbounds,
				db.shelfSlots,
			],
			async () => {
				// 事务内重读订单与明细：多标签页并发收货时事务外的校验快照可能已过期，
				// 若仍按旧快照累加会出现超收与重复入库
				const fresh = await db.purchaseOrders.get(id);
				const freshItems = await db.purchaseOrderItems.where("orderId").equals(id).toArray();
				const freshMap = new Map(freshItems.map((item) => [item.id, item]));

				// 库位是库存的实物载体，必须在事务内重读：事务外的预演快照可能已被其他收货或上架占用
				const freshSlotList = await db.shelfSlots.toArray();

				if (fresh === undefined) {
					conflict = "订单不存在，请刷新后重试！";

					throw new Error(conflict);
				}

				if (
					fresh.state !== ORDER_INFO.STATE[2] &&
					fresh.state !== ORDER_INFO.STATE[8] &&
					fresh.state !== ORDER_INFO.STATE[6]
				) {
					conflict = "订单状态已变更，请刷新后重试！";

					throw new Error(conflict);
				}

				const stale = rows.some((row) => {
					const item = freshMap.get(row.id);

					if (item === undefined) return true;

					return row.receivedQuantity > Math.max(0, item.shippedQuantity - item.receivedQuantity);
				});

				if (stale) {
					conflict = "收货数量已被其他操作更新，请刷新后重试！";

					throw new Error(conflict);
				}

				// 按重读后的明细重算「是否全部收齐」与目标状态，避免使用过期快照
				const allReceivedNow = freshItems.every((item) => {
					const batch = rows.find((row) => row.id === item.id)?.receivedQuantity ?? 0;

					return item.receivedQuantity + batch === item.quantity;
				});
				const willCloseNow = closeRemaining && !allReceivedNow;

				nextStateNow = allReceivedNow || willCloseNow ? ORDER_INFO.STATE[3] : ORDER_INFO.STATE[6];

				// 单号序号以当前表内数据量为基准递增，保证同一秒内多次收货也不重号
				let returnSeq = await db.returnOrders.count();
				let inboundSeq = (await db.inbounds.count()) + 1;
				let inboundCode = `RK${unix}${inboundSeq}`;

				while ((await db.inbounds.where("code").equals(inboundCode).count()) > 0) {
					inboundCode = `RK${unix}${++inboundSeq}`;
				}

				// 一次收货生成一张「待入库」入库单，明细按实收行写入并携带预分配库位；
				// 收货只登记到货事实，库存与库位由入库管理「确认入库」写入，避免到货即入账
				inboundId = hasReceived
					? await db.inbounds.add({
							code: inboundCode,
							type: INBOUND_INFO.TYPE[0],
							state: INBOUND_INFO.STATE[0],
							supplierId: fresh.supplierId,
							supplierName: fresh.supplierName,
							orderId: id,
							orderCode: fresh.code,
							inboundAt: now,
							operatorId,
							operatorName,
							remark: "采购订单收货自动生成",
							status: true,
							createdAt: now,
						})
					: 0;

				let lineNo = 0;
				// 批次序号以当日已有批次为基准递增，保证同一天多次收货的批次号不重复
				let batchSeq = await currentBatchSeq(now);

				for (const row of rows) {
					const item = freshMap.get(row.id)!;
					// 实收数量累加：本批 + 历史已收，避免分批收货覆盖前一批
					const newReceived = item.receivedQuantity + row.receivedQuantity;

					await db.purchaseOrderItems.update(row.id, {
						receivedQuantity: newReceived,
						updatedAt: now,
					});

					if (row.receivedQuantity > 0) {
						lineNo += 1;

						const slot = pickSlot(freshSlotList, item);

						// 事务内重新分配仍无库位：说明库位被并发占用，整单回滚避免产生无库位的待入库单
						if (slot === undefined) {
							conflict = `商品「${item.name}」暂无可用库位，请刷新后重试！`;

							throw new Error(conflict);
						}

						const goods = await db.goods.get(item.goodsId);

						batchSeq += 1;

						const { productionDate, expiryDate } = buildBatchDates(now, goods?.category);

						await db.stockIns.add({
							code: `${inboundCode}-${lineNo}`,
							inboundId,
							orderId: id,
							orderCode: fresh.code,
							supplierId: fresh.supplierId,
							supplierName: fresh.supplierName,
							goodsId: item.goodsId,
							skuId: item.skuId,
							name: item.name,
							spec: item.spec,
							unit: item.unit,
							quantity: row.receivedQuantity,
							slotId: slot.id,
							slotCode: slot.code,
							receivedAt: now,
							batchNo: formatBatchNo(now, batchSeq),
							productionDate,
							expiryDate,
							operatorId,
							operatorName,
							status: true,
							createdAt: now,
						});

						// 只同步内存快照，防止同批次后续行重复占用同一空闲库位；
						// 库位数量与库存台账留待「确认入库」写入，收货阶段不改变账面库存
						Object.assign(slot, {
							skuId: item.skuId,
							goodsId: item.goodsId,
							name: item.name,
							spec: item.spec,
							unit: item.unit,
							quantity: (slot.skuId === item.skuId ? slot.quantity : 0) + row.receivedQuantity,
						});

						await syncSupplierStock(fresh.supplierId, item, row.receivedQuantity, now);
					}

					// 仅勾选结案时，剩余未收数量才生成短收退货单；未结案的剩余留待下一批收货
					const difference = item.quantity - newReceived;

					if (willCloseNow && difference > 0) {
						returnSeq += 1;

						// 短收货物从未入库，退货单只登记差异数量，不扣减库存台账与累计退货
						const returnPayload: Omit<ReturnOrder, "id"> = {
							code: `TH${unix}${returnSeq}`,
							orderId: id,
							orderCode: fresh.code,
							supplierId: fresh.supplierId,
							supplierName: fresh.supplierName,
							goodsId: item.goodsId,
							skuId: item.skuId,
							name: item.name,
							spec: item.spec,
							unit: item.unit,
							quantity: difference,
							price: item.price,
							amount: roundAmount(difference * item.price),
							reason,
							source: RETURN_INFO.SOURCE[0],
							state: RETURN_INFO.STATE[0],
							status: true,
							createdAt: now,
						};

						returnIds.push(await db.returnOrders.add(returnPayload));
					}
				}

				await db.purchaseOrders.update(id, {
					state: nextStateNow,
					receivedAt: now,
					updatedAt: now,
				});
			},
		);

		await writeLog(
			id,
			ORDER_BIZ_TYPE,
			ORDER_OPERATE_TYPE.RECEIVE,
			diffRecord(existing, { ...existing, state: nextStateNow, receivedAt: now }),
		);

		await Promise.all([
			...(inboundId === 0 ? [] : [writeLog(inboundId, INBOUND_BIZ_TYPE, INBOUND_OPERATE_TYPE.RECEIVE)]),
			...returnIds.map((returnId) => writeLog(returnId, RETURN_BIZ_TYPE, RETURN_OPERATE_TYPE.CREATE)),
		]);

		// 已收货 = 全部收齐或已结案；部分收货 = 仍有剩余待下一批
		const closed = nextStateNow === ORDER_INFO.STATE[3];
		result.code = HTTP_CODE.NO_CONTENT;
		result.message = hasReceived
			? returnIds.length > 0
				? `收货登记成功，生成 1 张待入库单、${returnIds.length} 张退货单，订单已${closed ? "收货" : "部分收货"}！`
				: `收货登记成功，已生成 1 张待入库单，请到入库管理确认入库，订单已${closed ? "收货" : "部分收货"}！`
			: `收货登记成功，已生成 ${returnIds.length} 张退货单，订单已收货！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 完成履约：仅「已收货」且入库单全部确认入库的订单可完成，完成后参与绩效交付统计
 *
 * @param id 订单主键
 *
 * @returns 完成结果响应
 */
async function completeOrder(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.purchaseOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== ORDER_INFO.STATE[3]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已收货」的订单可完成！";

			return result;
		}

		const pending = await db.inbounds
			.filter((item) => item.orderId === id && item.state === INBOUND_INFO.STATE[0])
			.count();

		// 完成订单会立即按实收数量挂应付：入库单未确认时货物尚未入账，
		// 先挂账会出现「已付款但库存未增加」的账实错位
		if (pending > 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = `该订单还有 ${pending} 张入库单待入库，请先到入库管理确认入库后再完成订单！`;

			return result;
		}

		const items = await db.purchaseOrderItems.where("orderId").equals(id).toArray();

		let payable: Payable | undefined;

		// 订单完成与应付账款同事务生成：按实收数量入账，短收部分自然少付；
		// 事务需包含 returnOrders —— 挂账时扣除已确认的到货退回，避免先退货后完成订单多挂账
		await db.transaction(
			"rw",
			[db.purchaseOrders, db.payables, db.suppliers, db.returnOrders, db.inbounds],
			async () => {
				// 事务内重读订单与待入库单：多标签页并发操作时，[完成] 与 [确认入库] 可能交错，
				// 若仍按旧快照放行，会绕过「入库完成才可完成订单」的前置约束
				const fresh = await db.purchaseOrders.get(id);

				if (fresh === undefined || fresh.state !== ORDER_INFO.STATE[3]) {
					conflict = "订单状态已变更，请刷新后重试！";

					throw new Error(conflict);
				}

				const pendingNow = await db.inbounds
					.filter((item) => item.orderId === id && item.state === INBOUND_INFO.STATE[0])
					.count();

				if (pendingNow > 0) {
					conflict = `该订单还有 ${pendingNow} 张入库单待入库，请先确认入库后再完成订单！`;

					throw new Error(conflict);
				}

				await db.purchaseOrders.update(id, {
					state: ORDER_INFO.STATE[4],
					completedAt: now,
					updatedAt: now,
				});

				payable = await buildPayableByOrder({ ...existing, state: ORDER_INFO.STATE[4], completedAt: now }, items, now);
			},
		);

		await writeLog(
			id,
			ORDER_BIZ_TYPE,
			ORDER_OPERATE_TYPE.COMPLETE,
			diffRecord(existing, { ...existing, state: ORDER_INFO.STATE[4], completedAt: now }),
		);

		if (payable !== undefined) {
			await writeLog(payable.id, FINANCE_BIZ_TYPE, FINANCE_OPERATE_TYPE.PAYABLE_GENERATE, {
				before: {},
				after: { code: payable.code, amount: payable.amount, supplierName: payable.supplierName },
			});
		}

		result.code = HTTP_CODE.NO_CONTENT;
		result.message =
			payable === undefined
				? "订单履约已完成！"
				: `订单履约已完成，已生成应付单 ${payable.code}！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 判断某张被拒绝订单是否已派生出重新下单的新订单
 *
 * `sourceOrderId` 未建索引（数据库版本固定为 version(1)，不新增索引），因此全表扫描；
 * 原型数据量为演示规模，开销可忽略。
 *
 * @param id 原采购订单主键
 *
 * @returns 已存在派生订单返回 true
 */
async function hasReorderedOrder(id: number): Promise<boolean> {
	return (await db.purchaseOrders.toArray()).some((row) => row.sourceOrderId === id);
}

/**
 * 已拒绝订单重新下单：复制原订单明细与单价，向指定供应商生成一张新的「待确认」订单
 *
 * 供应商拒绝后原订单为终态，若不重新下单，来源申请的需求会永久悬空；
 * 原订单保留「已拒绝」用于履约统计，新订单重新走确认、发货与收货流程。
 *
 * @param id 原采购订单主键
 * @param supplierId 目标供应商主键
 *
 * @returns 重新下单结果响应
 */
async function reorderRejectedOrder(id: number, supplierId: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();
	const unix = dayjs(now).unix();
	// 事务内二次校验失败时写入提示语：需在 catch 中读取，故声明在 try 外
	let conflict = "";

	try {
		const existing = await db.purchaseOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== ORDER_INFO.STATE[5]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「已拒绝」的订单可重新下单！";

			return result;
		}

		const supplier = await db.suppliers.get(supplierId);

		if (supplier === undefined || supplier.state !== SUPPLIER_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请选择「合作」状态的供应商！";

			return result;
		}

		const items = await fetchOrderItems(id);

		if (items.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "原订单没有商品明细，无法重新下单！";

			return result;
		}

		// 一张被拒订单只允许派生出一次新订单：重复点击会生成多张同需求订单，
		// 造成重复采购与重复应付，因此按「来源订单」反查下游是否已存在
		if (await hasReorderedOrder(id)) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "该订单已重新下单，请勿重复操作！";

			return result;
		}

		let newId = 0;

		await db.transaction("rw", db.purchaseOrders, db.purchaseOrderItems, db.requisitions, async () => {
			// 事务内重读原订单：并发重新下单会同时通过事务外的状态校验，各建一张新订单
			const fresh = await db.purchaseOrders.get(id);

			if (fresh === undefined || fresh.state !== ORDER_INFO.STATE[5]) {
				conflict = "订单状态已变更，请刷新后重试！";

				throw new Error(conflict);
			}

			if (await hasReorderedOrder(id)) {
				conflict = "该订单已重新下单，请勿重复操作！";

				throw new Error(conflict);
			}

			let sequence = 1;
			let code = `CG${unix}${sequence}`;

			while ((await db.purchaseOrders.where("code").equals(code).count()) > 0) {
				code = `CG${unix}${++sequence}`;
			}

			newId = await db.purchaseOrders.add({
				code,
				requisitionId: existing.requisitionId,
				requisitionCode: existing.requisitionCode,
				// 记录派生来源，供「重复重新下单」校验与台账追溯使用
				sourceOrderId: id,
				supplierId,
				supplierName: supplier.name,
				expectDate: existing.expectDate,
				totalAmount: existing.totalAmount,
				state: ORDER_INFO.STATE[0],
				carrier: "",
				trackingNo: "",
				estimatedArrival: null,
				rejectReason: "",
				status: true,
				createdAt: now,
			});

			await db.purchaseOrderItems.bulkAdd(
				items.map((item) => ({
					orderId: newId,
					requisitionItemId: item.requisitionItemId,
					goodsId: item.goodsId,
					skuId: item.skuId,
					name: item.name,
					spec: item.spec,
					unit: item.unit,
					quantity: item.quantity,
					price: item.price,
					amount: item.amount,
					receivedQuantity: 0,
					shippedQuantity: 0,
					status: true,
					createdAt: now,
				})),
			);

			// 回写来源申请：重新下单产生新的有效订单，申请必须回到「已生成订单」并刷新有效订单数，
			// 否则申请台账与实际订单数长期不一致，取消回退时也会把订单数算错
			if (fresh.requisitionId > 0) {
				const siblings = await db.purchaseOrders.where("requisitionId").equals(fresh.requisitionId).toArray();

				await db.requisitions.update(fresh.requisitionId, {
					state: REQUISITION_INFO.STATE[3],
					orderCount: siblings.filter(
						(row) => row.state !== ORDER_INFO.STATE[7] && row.state !== ORDER_INFO.STATE[5],
					).length,
					updatedAt: now,
				});
			}
		});

		await Promise.all([
			writeLog(newId, ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE.CREATE),
			writeLog(id, ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE.REORDER),
		]);

		result.code = HTTP_CODE.CREATED;
		result.message = `已向「${supplier.name}」重新下单，请等待供应商确认！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 取消采购订单：仅「待确认」或「待发货」可取消，取消后为终态「已取消」
 *
 * 已发货及以后阶段订单已产生在途或入库业务，不允许取消，需走退货或差异流程；
 * 待确认、待发货尚未产生实际履约，可由采购方撤回，供应商端同步只读展示；
 * 取消后在同一事务内回退来源采购申请：同申请下已无有效订单时申请回到「已通过」，允许重新生成采购订单。
 *
 * @param id 订单主键
 *
 * @returns 取消结果响应
 */
async function cancelOrder(id: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.purchaseOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		// 仅待确认、待发货可取消；已发货起已有在途或入库业务，不可撤回
		if (existing.state !== ORDER_INFO.STATE[0] && existing.state !== ORDER_INFO.STATE[1]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待确认」或「待发货」的订单可取消！";

			return result;
		}

		const payload = { state: ORDER_INFO.STATE[7], updatedAt: now };
		let rollback: { id: number; before: Requisition; after: Requisition } | undefined;

		await db.transaction("rw", [db.purchaseOrders, db.requisitions], async () => {
			await db.purchaseOrders.update(id, payload);

			if (!(existing.requisitionId > 0)) return;

			const source = await db.requisitions.get(existing.requisitionId);

			if (source === undefined) return;

			// 有效订单 = 同一申请下除本单外、未取消且未拒绝的订单；
			// 全部取消/拒绝时申请回到「已通过」，否则停在「已生成订单」无法再次生成，需求会永久挂空
			const siblings = await db.purchaseOrders.where("requisitionId").equals(source.id).toArray();
			const orderCount = siblings.filter(
				(row) => row.id !== id && row.state !== ORDER_INFO.STATE[7] && row.state !== ORDER_INFO.STATE[5],
			).length;
			const state = orderCount === 0 ? REQUISITION_INFO.STATE[1] : REQUISITION_INFO.STATE[3];

			await db.requisitions.update(source.id, { state, orderCount, updatedAt: now });

			rollback = { id: source.id, before: source, after: { ...source, state, orderCount, updatedAt: now } };
		});

		await writeLog(id, ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE.CANCEL, diffRecord(existing, { ...existing, ...payload }));

		if (rollback !== undefined) {
			await writeLog(
				rollback.id,
				MENU_PATH[MENU_KEY.REQUISITION],
				REQUISITION_ROLLBACK,
				diffRecord(rollback.before, rollback.after),
			);
		}

		result.code = HTTP_CODE.NO_CONTENT;
		result.message =
			rollback === undefined
				? "订单已取消！"
				: rollback.after.state === REQUISITION_INFO.STATE[1]
					? `订单已取消，来源申请已回退为「${rollback.after.state}」，可重新生成采购订单！`
					: `订单已取消，来源申请仍有 ${rollback.after.orderCount} 张有效订单，保持「${rollback.after.state}」！`;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 编辑采购订单：仅「待确认」可编辑期望到货日与明细数量/单价，覆盖式重建明细
 *
 * 订单尚未经供应商确认，明细仍可调整；供应商确认后价格与数量即锁定。
 * 保存时重算每行小计与订单总额，保证金额与明细一致。
 *
 * @param id 订单主键
 * @param expectDate 期望到货日
 * @param items 订单明细（含最新数量与单价）
 *
 * @returns 更新结果响应
 */
async function updateOrder(id: number, expectDate: Date, items: PurchaseOrderItem[]): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.purchaseOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.state !== ORDER_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待确认」的订单可编辑！";

			return result;
		}

		if (items.length === 0) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "订单至少保留一行商品明细！";

			return result;
		}

		// 数量为正整数、单价大于 0，且同一 SKU 不允许重复
		const skuSet = new Set<number>();

		for (const item of items) {
			if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "商品数量必须为正整数！";

				return result;
			}

			if (item.price <= 0) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "采购单价必须大于 0！";

				return result;
			}

			if (skuSet.has(item.skuId)) {
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = "同一 SKU 不允许重复！";

				return result;
			}

			skuSet.add(item.skuId);
		}

		// 总额必须由已取整的行小计累加后再取整，否则与明细 amount 之和不一致
		const totalAmount = roundAmount(items.reduce((sum, item) => sum + roundAmount(item.quantity * item.price), 0));
		const payload = { expectDate, totalAmount, updatedAt: now };

		await db.transaction("rw", db.purchaseOrders, db.purchaseOrderItems, async () => {
			await db.purchaseOrders.update(id, payload);

			// 覆盖式重建明细：小计按最新数量与单价重算，实收数量重置为 0
			await db.purchaseOrderItems.where("orderId").equals(id).delete();
			await db.purchaseOrderItems.bulkAdd(
				items.map((item) => ({
					orderId: id,
					requisitionItemId: item.requisitionItemId,
					goodsId: item.goodsId,
					skuId: item.skuId,
					name: item.name,
					spec: item.spec,
					unit: item.unit,
					quantity: item.quantity,
					price: item.price,
					amount: roundAmount(item.quantity * item.price),
					receivedQuantity: 0,
					shippedQuantity: 0,
					status: true,
					createdAt: now,
				})),
			);
		});

		await writeLog(id, ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE.UPDATE, diffRecord(existing, { ...existing, ...payload }));

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "订单已更新！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export {
	COLUMN_ORDER,
	COLUMN_ORDER_ITEM,
	ORDER_TAG,
	cancelOrder,
	completeOrder,
	fetchOrderItems,
	receiveOrder,
	reorderRejectedOrder,
	updateOrder,
};
