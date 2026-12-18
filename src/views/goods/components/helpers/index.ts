import { omit, forEachAsync } from "es-toolkit";

const INITIAL_GOODS: Goods = {
	id: 0,
	category: "",
	name: "",
	image: "",
	brand: "",
	desc: "",
	status: true,
};

const INITIAL_SKU: Sku = {
	id: 0,
	goodsId: 0,
	unit: "",
	spec: "",
	salePrice: 0,
	status: true,
};

const COLUMN_GOODS = {
	KEY: {
		CATEGORY: "category",
		NAME: "name",
		IMAGE: "image",
		BRAND: "brand",
		DESC: "desc",
	},
	LABEL: {
		CATEGORY: "分类",
		NAME: "名称",
		IMAGE: "图片",
		BRAND: "品牌",
		DESC: "描述",
	},
} as const;

const COLUMN_SKU = {
	KEY: {
		UNIT: "unit",
		SPEC: "spec",
		SALE_PRICE: "salePrice",
	},
	LABEL: {
		UNIT: "单位",
		SPEC: "规格",
		SALE_PRICE: "销售价",
	},
} as const;

const UNIQUE_FIELDS = [
	{
		field: COLUMN_GOODS.KEY.NAME,
		label: COLUMN_GOODS.LABEL.NAME,
	},
] as const;

/** SKU 操作类型：与商品（SPU）日志共用业务类型，通过操作类型区分 */
const OPERATE_SKU = {
	CREATE: "新增 SKU",
	UPDATE: "编辑 SKU",
	DELETE: "删除 SKU",
} as const;

/**
 * 判断字段值是否已存在
 *
 * @param field 字段名
 * @param value 字段值
 * @param excludeId 需要排除 ID，(编辑时排除自身)
 *
 * @returns 存在返回 true，不存在返回 false
 */
async function fieldExist(
	field: (typeof UNIQUE_FIELDS)[number]["field"],
	value: string,
	excludeId?: number,
): Promise<boolean> {
	const query = await db.goods.where(field).equals(value).toArray();

	return query.some((item) => item.id !== excludeId);
}

/**
 * 获取已分配的商品 ID 列表
 *
 * @returns 已分配的商品 ID 数组
 */
async function assignedGoods(): Promise<number[]> {
	return (await db.skus.orderBy("goodsId").uniqueKeys()) as number[];
}

/**
 * 根据商品 ID 查询 SKU 列表
 *
 * @param goodsId 商品 ID
 *
 * @returns SKU 数组
 */
async function fetchSku(goodsId: number): Promise<Sku[]> {
	return db.skus.where("goodsId").equals(goodsId).toArray();
}

/**
 * 查找被业务单据引用的 SKU：删除前调用，命中任一引用即返回该 SKU 主键
 *
 * 被引用的 SKU 一旦删除，会导致采购订单明细、库存台账、入库明细等表的 skuId 悬空，
 * 因此删除前必须拦截。覆盖采购链路中所有持有 skuId 外键的业务表。
 *
 * @param skuIds 待删除的 SKU 主键列表
 *
 * @returns 首个被引用的 SKU 主键，均未引用时返回 undefined
 */
async function findSkuInUse(skuIds: number[]): Promise<number | undefined> {
	if (skuIds.length === 0) return undefined;

	// 按引用产生的业务先后顺序排列，命中即返回，避免无谓扫描；
	// 必须覆盖采购、仓储、销售、退货全链路持有 skuId 外键的表，
	// 漏掉任一张都会让 SKU 被删后留下悬空外键（单据详情取不到商品、库存与库位对不上）
	const tables = [
		db.purchaseOrderItems,
		db.inventories,
		db.stockIns,
		db.requisitionItems,
		db.inquiryItems,
		db.shipmentItems,
		db.outboundItems,
		db.salesOrderItems,
		db.salesReturnItems,
		db.returnOrders,
		db.shelfSlots,
		db.stocktakeItems,
	];

	for (const table of tables) {
		const row = await table.where("skuId").anyOf(skuIds).first();

		if (row !== undefined) return row.skuId;
	}

	return undefined;
}

/**
 * 保存商品及其 SKU：同一事务内完成 商品 新增/更新、SKU 增删改，成功后分别写入商品与 SKU 操作日志
 *
 * @param goods 商品数据（id 为 0 表示新增）
 * @param skus 商品下的 SKU 列表（id 为 0 表示新增，未出现在列表中的已存在 SKU 会被删除）
 *
 * @returns 保存结果响应
 */
async function saveGoodsWithSku(goods: Goods, skus: Sku[]): Promise<ResponseApi> {
	const result = responseData();
	const isCreate = goods.id === 0;
	const payload = omit(goods, [TABLE_COLUMN.KEY.ID]);
	const skuLogs: {
		bizId: number;
		operateType: string;
		content?: NonNullable<Log["operateContent"]>;
	}[] = [];

	let goodsId = goods.id;
	let existing: Optional<Goods>;

	try {
		if (isCreate) {
			for (const { field, label } of UNIQUE_FIELDS) {
				if (await fieldExist(field, goods[field])) {
					result.code = HTTP_CODE.BAD_REQUEST;
					result.message = `${label}已存在`;
					return result;
				}
			}
		} else {
			existing = await db.goods.get(goods.id);
			if (existing === undefined) {
				result.code = HTTP_CODE.NOT_FOUND;
				result.message = RESPONSE_MESSAGE.NOT_FOUND;
				return result;
			}

			for (const { field, label } of UNIQUE_FIELDS) {
				if (await fieldExist(field, goods[field], goods.id)) {
					result.code = HTTP_CODE.BAD_REQUEST;
					result.message = `${label}已存在`;
					return result;
				}
			}
		}

		// 事务外预读原有 SKU：删除前需校验引用，事务内用于生成变更快照
		const previousSkus = isCreate ? [] : await db.skus.where("goodsId").equals(goodsId).toArray();
		const previousMap = new Map(previousSkus.map((sku) => [sku.id, sku]));
		const keptIds = skus.filter((sku) => sku.id !== 0).map((sku) => sku.id);
		const removedSkus = previousSkus.filter((sku) => !keptIds.includes(sku.id));

		// 删除 SKU 前校验业务引用，命中则整体拒绝，避免产生悬空外键
		if (removedSkus.length > 0) {
			const inUseId = await findSkuInUse(removedSkus.map((sku) => sku.id));

			if (inUseId !== undefined) {
				const inUse = removedSkus.find((sku) => sku.id === inUseId);
				result.code = HTTP_CODE.BAD_REQUEST;
				result.message = `SKU「${inUse?.spec ?? inUseId}」已被采购订单、库存或入库等业务单据引用，不能删除！`;

				return result;
			}
		}

		await db.transaction("rw", db.goods, db.skus, async () => {
			if (isCreate) {
				goodsId = await db.goods.add({
					...payload,
					createdAt: currentDate(),
				});
			} else {
				await db.goods.update(goods.id, {
					...payload,
					updatedAt: currentDate(),
				});
			}

			if (removedSkus.length > 0) {
				await db.skus.bulkDelete(removedSkus.map((sku) => sku.id));

				// 删除 SKU 不记录操作内容
				removedSkus.forEach((sku) => {
					skuLogs.push({
						bizId: sku.id,
						operateType: OPERATE_SKU.DELETE,
					});
				});
			}

			await forEachAsync(
				skus,
				async (sku) => {
					const skuPayload = {
						...omit(sku, [TABLE_COLUMN.KEY.ID]),
						goodsId,
					};

					if (sku.id === 0) {
						const id = await db.skus.add({
							...skuPayload,
							createdAt: currentDate(),
						});

						skuLogs.push({
							bizId: id,
							operateType: OPERATE_SKU.CREATE,
						});
					} else {
						await db.skus.update(sku.id, {
							...skuPayload,
							updatedAt: currentDate(),
						});

						const before = previousMap.get(sku.id);
						if (before === undefined) return;

						const content = diffRecord(before, skuPayload);
						if (content !== undefined && Object.keys(content.after).length > 0) {
							skuLogs.push({
								bizId: sku.id,
								operateType: OPERATE_SKU.UPDATE,
								content,
							});
						}
					}
				},
				{
					concurrency: 1,
				},
			);
		});

		if (isCreate) {
			await writeLog(goodsId, MENU_PATH[MENU_KEY.GOODS], BUTTON_ATTR.ADD.TEXT);
		} else if (existing !== undefined) {
			const content = diffRecord(existing, payload);

			// 仅当商品字段实际发生变化时才记录 SPU 日志，避免与 SKU 日志重复产生空内容
			if (content !== undefined && Object.keys(content.after).length > 0) {
				await writeLog(goodsId, MENU_PATH[MENU_KEY.GOODS], BUTTON_ATTR.EDIT.TEXT, content);
			}
		}

		// SKU 变更逐条写入日志，业务类型与商品一致，通过操作类型区分
		await forEachAsync(
			skuLogs,
			async ({ bizId, operateType, content }) => {
				await writeLog(bizId, MENU_PATH[MENU_KEY.GOODS], operateType, content);
			},
			{
				concurrency: 1,
			},
		);

		result.code = isCreate ? HTTP_CODE.CREATED : HTTP_CODE.NO_CONTENT;
		result.message = isCreate ? RESPONSE_MESSAGE.CREATED : RESPONSE_MESSAGE.UPDATED;
	} catch {
		result.code = HTTP_CODE.SERVER_ERROR;
		result.message = RESPONSE_MESSAGE.SERVER_ERROR;
	}

	return result;
}

export { COLUMN_GOODS, COLUMN_SKU, INITIAL_GOODS, INITIAL_SKU, assignedGoods, fetchSku, saveGoodsWithSku };
