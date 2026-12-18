/** 我的订单字段与标签 */
const COLUMN_MY_ORDERS = {
	KEY: {
		CODE: "code",
		REQUISITION: "requisitionCode",
		EXPECT_DATE: "expectDate",
		AMOUNT: "totalAmount",
		STATE: "state",
		CONFIRMED_AT: "confirmedAt",
		SHIPPED_AT: "shippedAt",
		CARRIER: "carrier",
		TRACKING_NO: "trackingNo",
		ESTIMATED_ARRIVAL: "estimatedArrival",
	},
	LABEL: {
		CODE: "订单编码",
		REQUISITION: "来源申请",
		EXPECT_DATE: "期望到货日",
		AMOUNT: "订单金额",
		STATE: "状态",
		CONFIRMED_AT: "确认时间",
		SHIPPED_AT: "发货时间",
		CARRIER: "物流公司",
		TRACKING_NO: "运单号",
		ESTIMATED_ARRIVAL: "预计到货日",
	},
} as const;

/** 订单明细字段与标签 */
const COLUMN_MY_ORDER_ITEM = {
	KEY: {
		NAME: "name",
		SPEC: "spec",
		UNIT: "unit",
		QUANTITY: "quantity",
		PRICE: "price",
		AMOUNT: "amount",
	},
	LABEL: {
		NAME: "商品名称",
		SPEC: "规格",
		UNIT: "单位",
		QUANTITY: "订单数量",
		PRICE: "采购单价（元）",
		AMOUNT: "小计（元）",
	},
} as const;

/** 订单状态标签配色：统一取自全局常量，避免各端重复维护导致新增状态漏补 */
const MY_ORDER_TAG = ORDER_STATE_TAG;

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
 * 供应商确认订单：待确认 → 待发货
 *
 * @param id 订单主键
 * @param supplierId 当前供应商主键
 *
 * @returns 确认结果响应
 */
async function confirmOrder(id: number, supplierId: number): Promise<ResponseApi> {
	const result = responseData();
	const now = currentDate();

	try {
		const existing = await db.purchaseOrders.get(id);

		if (existing === undefined) {
			result.code = HTTP_CODE.NOT_FOUND;
			result.message = RESPONSE_MESSAGE.NOT_FOUND;

			return result;
		}

		if (existing.supplierId !== supplierId) {
			result.code = HTTP_CODE.FORBIDDEN;
			result.message = "无权操作其他供应商的订单！";

			return result;
		}

		if (existing.state !== ORDER_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待确认」的订单可确认！";

			return result;
		}

		await db.purchaseOrders.update(id, {
			state: ORDER_INFO.STATE[1],
			confirmedAt: now,
			updatedAt: now,
		});

		await writeLog(
			id,
			ORDER_BIZ_TYPE,
			ORDER_OPERATE_TYPE.CONFIRM,
			diffRecord(existing, { ...existing, state: ORDER_INFO.STATE[1], confirmedAt: now }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message = "订单已确认，请尽快发货！";
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

/**
 * 供应商拒绝订单：必须填写拒绝原因，拒绝后不再参与履约
 *
 * @param id 订单主键
 * @param supplierId 当前供应商主键
 * @param rejectReason 拒绝原因
 *
 * @returns 拒绝结果响应
 */
/** 拒绝订单回退采购申请的日志操作类型（业务类型取「采购申请」菜单名，与申请模块口径一致） */
const REQUISITION_REJECT_ROLLBACK = "订单拒绝回退";

async function rejectOrder(id: number, supplierId: number, rejectReason: string): Promise<ResponseApi> {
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

		if (existing.supplierId !== supplierId) {
			result.code = HTTP_CODE.FORBIDDEN;
			result.message = "无权操作其他供应商的订单！";

			return result;
		}

		if (existing.state !== ORDER_INFO.STATE[0]) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待确认」的订单可拒绝！";

			return result;
		}

		if (rejectReason.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写拒绝原因！";

			return result;
		}

		const payload = {
			state: ORDER_INFO.STATE[5],
			rejectReason: rejectReason.trim(),
		};
		// 来源申请回退快照，供事务外写日志与提示使用
		let rollback: { id: number; before: Requisition; after: Requisition } | undefined;

		await db.transaction("rw", db.purchaseOrders, db.requisitions, async () => {
			// 事务内重读订单：并发重复拒绝会重复回写来源申请，导致申请状态与订单数错乱
			const fresh = await db.purchaseOrders.get(id);

			if (fresh === undefined || fresh.state !== ORDER_INFO.STATE[0] || fresh.supplierId !== supplierId) {
				conflict = "订单状态已变更，请刷新后重试！";

				throw new Error(conflict);
			}

			await db.purchaseOrders.update(id, {
				...payload,
				updatedAt: now,
			});

			if (fresh.requisitionId > 0) {
				const source = await db.requisitions.get(fresh.requisitionId);

				if (source !== undefined) {
					const siblings = await db.purchaseOrders.where("requisitionId").equals(source.id).toArray();
					const orderCount = siblings.filter(
						(row) => row.state !== ORDER_INFO.STATE[7] && row.state !== ORDER_INFO.STATE[5],
					).length;
					// 全部订单被取消或拒绝时申请回退为「已通过」，恢复「生成采购订单」入口，
					// 否则供应商全拒后需求会永久停在「已生成订单」，只能逐单重新下单
					const state = orderCount === 0 ? REQUISITION_INFO.STATE[1] : REQUISITION_INFO.STATE[3];
					const after = { ...source, state, orderCount, updatedAt: now };

					await db.requisitions.update(source.id, { state, orderCount, updatedAt: now });

					rollback = { id: source.id, before: source, after };
				}
			}
		});

		await writeLog(id, ORDER_BIZ_TYPE, ORDER_OPERATE_TYPE.REJECT, diffRecord(existing, { ...existing, ...payload }));

		if (rollback !== undefined) {
			// 申请回退必须留痕：否则平台侧只看到申请变回「已通过」，无法知道是供应商全拒导致
			await writeLog(
				rollback.id,
				MENU_PATH[MENU_KEY.REQUISITION],
				REQUISITION_REJECT_ROLLBACK,
				diffRecord(rollback.before, rollback.after),
			);
		}

		result.code = HTTP_CODE.NO_CONTENT;
		result.message =
			rollback === undefined
				? "订单已拒绝！"
				: rollback.after.state === REQUISITION_INFO.STATE[1]
					? "订单已拒绝，来源申请已回退为「已通过」，可重新生成采购订单！"
					: `订单已拒绝，来源申请仍有 ${rollback.after.orderCount} 张有效订单！`;
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

/**
 * 供应商发货：支持分批发货，逐行登记本批数量并生成发货批次与明细
 *
 * 一笔订单可拆多批发货：每批记录独立物流凭证（shipments + shipmentItems），
 * 订单明细累计已发数量逐批累加；未收货订单按是否发齐流转「已发货 / 部分发货」，
 * 已有收货的订单保持「部分收货」，确保后续发货不覆盖平台收货进度。
 * 订单主表记录最新一批物流信息，便于列表与在途跟踪。
 *
 * @param id 订单主键
 * @param supplierId 当前供应商主键
 * @param info 物流信息（本批）
 * @param rows 本批发货行（订单明细主键与本批数量，0 表示本批不发）
 *
 * @returns 发货结果响应
 */
async function shipOrder(
	id: number,
	supplierId: number,
	info: { carrier: string; trackingNo: string; estimatedArrival: Date },
	rows: { id: number; quantity: number }[],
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

		if (existing.supplierId !== supplierId) {
			result.code = HTTP_CODE.FORBIDDEN;
			result.message = "无权操作其他供应商的订单！";

			return result;
		}

		// 待发货、部分发货与部分收货均可继续发货，平台收货不应阻断后续批次
		if (
			existing.state !== ORDER_INFO.STATE[1] &&
			existing.state !== ORDER_INFO.STATE[8] &&
			existing.state !== ORDER_INFO.STATE[6]
		) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "仅「待发货」「部分发货」或「部分收货」的订单可发货！";

			return result;
		}

		if (info.carrier.trim() === "" || info.trackingNo.trim() === "") {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写物流公司与运单号！";

			return result;
		}

		const items = await fetchOrderItems(id);
		const rowIds = new Set(rows.map((row) => row.id));

		// 行主键与订单明细一一对应，本批数量为 0 到剩余可发数量之间的整数
		const coversAllItems = items.length > 0 && rows.length === items.length && rowIds.size === items.length;
		const invalid = rows.some((row) => {
			const item = items.find((detail) => detail.id === row.id);

			if (item === undefined) return true;
			if (!Number.isInteger(row.quantity)) return true;

			const remaining = item.quantity - item.shippedQuantity;

			return row.quantity < 0 || row.quantity > remaining;
		});

		if (!coversAllItems || invalid) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "发货明细必须与订单明细一一对应，且本批数量为 0 到剩余可发数量之间的整数！";

			return result;
		}

		const hasShipped = rows.some((row) => row.quantity > 0);

		if (!hasShipped) {
			result.code = HTTP_CODE.BAD_REQUEST;
			result.message = "请填写本批发货数量！";

			return result;
		}

		// 本批发完后是否全部发齐：全部明细的「已发 + 本批」等于订单数量
		const allShippedAfter = items.every((item) => {
			const batch = rows.find((row) => row.id === item.id)?.quantity ?? 0;

			return item.shippedQuantity + batch === item.quantity;
		});
		// 已有收货时保持「部分收货」，避免后续发货覆盖平台的收货进度；尚未收货才按发货进度流转
		const hasReceived = items.some((item) => item.receivedQuantity > 0);
		const nextState = hasReceived ? ORDER_INFO.STATE[6] : allShippedAfter ? ORDER_INFO.STATE[2] : ORDER_INFO.STATE[8];
		const unix = dayjs(now).unix();
		// 事务内重算后的订单状态，供事务外的日志与提示使用
		let nextStateNow = nextState;

		await db.transaction("rw", [db.purchaseOrders, db.purchaseOrderItems, db.shipments, db.shipmentItems], async () => {
			// 事务内重读订单与明细：分批发货可被重复提交或多标签页并发操作，
			// 事务外的已发数量快照已过期时按旧快照累加，会超发并覆盖前一批发货进度
			const fresh = await db.purchaseOrders.get(id);
			const freshItems = await db.purchaseOrderItems.where("orderId").equals(id).toArray();
			const freshMap = new Map(freshItems.map((item) => [item.id, item]));

			if (fresh === undefined || fresh.supplierId !== supplierId) {
				conflict = "订单不存在或无权操作，请刷新后重试！";

				throw new Error(conflict);
			}

			if (
				fresh.state !== ORDER_INFO.STATE[1] &&
				fresh.state !== ORDER_INFO.STATE[8] &&
				fresh.state !== ORDER_INFO.STATE[6]
			) {
				conflict = "订单状态已变更，请刷新后重试！";

				throw new Error(conflict);
			}

			// 本批数量必须重新对账：同一明细可能已被其他批次发走部分数量
			const stale = rows.some((row) => {
				const item = freshMap.get(row.id);

				if (item === undefined) return true;

				return row.quantity > Math.max(0, item.quantity - item.shippedQuantity);
			});

			if (stale) {
				conflict = "发货数量已被其他操作更新，请刷新后重试！";

				throw new Error(conflict);
			}

			// 按重读后的明细重算「是否发齐」与目标状态，避免用过期进度写回订单
			const allShippedNow = freshItems.every(
				(item) => item.shippedQuantity + (rows.find((row) => row.id === item.id)?.quantity ?? 0) === item.quantity,
			);
			const hasReceivedNow = freshItems.some((item) => item.receivedQuantity > 0);

			nextStateNow = hasReceivedNow ? ORDER_INFO.STATE[6] : allShippedNow ? ORDER_INFO.STATE[2] : ORDER_INFO.STATE[8];

			// 生成发货批次号，同一秒内多批不重号
			let seq = (await db.shipments.count()) + 1;
			let code = `FH${unix}${seq}`;

			while ((await db.shipments.where("code").equals(code).count()) > 0) {
				code = `FH${unix}${++seq}`;
			}

			const shipmentId = await db.shipments.add({
				code,
				orderId: id,
				orderCode: fresh.code,
				supplierId,
				supplierName: fresh.supplierName,
				carrier: info.carrier.trim(),
				trackingNo: info.trackingNo.trim(),
				estimatedArrival: info.estimatedArrival,
				shippedAt: now,
				status: true,
				createdAt: now,
			});

			for (const row of rows) {
				const item = freshMap.get(row.id)!;

				// 已发数量累加：本批 + 事务内重读的历史已发，避免分批发货覆盖前一批
				await db.purchaseOrderItems.update(row.id, {
					shippedQuantity: item.shippedQuantity + row.quantity,
					updatedAt: now,
				});

				if (row.quantity > 0) {
					await db.shipmentItems.add({
						shipmentId,
						orderItemId: item.id,
						goodsId: item.goodsId,
						skuId: item.skuId,
						name: item.name,
						spec: item.spec,
						unit: item.unit,
						quantity: row.quantity,
						status: true,
						createdAt: now,
					});
				}
			}

			// 订单记录最新一批物流信息；状态同时保留已有收货进度
			await db.purchaseOrders.update(id, {
				state: nextStateNow,
				carrier: info.carrier.trim(),
				trackingNo: info.trackingNo.trim(),
				estimatedArrival: info.estimatedArrival,
				shippedAt: now,
				updatedAt: now,
			});
		});

		await writeLog(
			id,
			ORDER_BIZ_TYPE,
			ORDER_OPERATE_TYPE.SHIP,
			diffRecord(existing, { ...existing, state: nextStateNow, shippedAt: now }),
		);

		result.code = HTTP_CODE.NO_CONTENT;
		result.message =
			nextStateNow === ORDER_INFO.STATE[2] ? "已全部发货，等待平台收货！" : "本批发货成功，订单为部分发货，可继续发货！";
	} catch {
		result.code = conflict === "" ? HTTP_CODE.SERVER_ERROR : HTTP_CODE.BAD_REQUEST;
		result.message = conflict === "" ? RESPONSE_MESSAGE.SERVER_ERROR : conflict;
	}

	return result;
}

export {
	COLUMN_MY_ORDERS,
	COLUMN_MY_ORDER_ITEM,
	MY_ORDER_TAG,
	confirmOrder,
	fetchOrderItems,
	rejectOrder,
	shipOrder,
};
