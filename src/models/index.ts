import Dexie, { type EntityTable } from "dexie";

interface BaseModel {
	id: number;
	status?: boolean;
	createdAt?: Date;
	updatedAt?: Date;
}

const DB_NAME = "axure";

const db = new Dexie(DB_NAME) as Dexie & {
	logs: EntityTable<Log, PrimaryKey>;
	menus: EntityTable<Omit<Menu, "children">, PrimaryKey>;
	permissions: EntityTable<Omit<Permission, "children">, PrimaryKey>;
	departments: EntityTable<Department, PrimaryKey>;
	roles: EntityTable<Role, PrimaryKey>;
	users: EntityTable<User, PrimaryKey>;
	goods: EntityTable<Goods, PrimaryKey>;
	skus: EntityTable<Sku, PrimaryKey>;
	suppliers: EntityTable<Supplier, PrimaryKey>;
	contacts: EntityTable<Contact, PrimaryKey>;
	contracts: EntityTable<Contract, PrimaryKey>;
	supplierUsers: EntityTable<SupplierUser, PrimaryKey>;
	supplierGoods: EntityTable<SupplierGoods, PrimaryKey>;
	inquiries: EntityTable<Inquiry, PrimaryKey>;
	inquiryItems: EntityTable<InquiryItem, PrimaryKey>;
	quotes: EntityTable<Quote, PrimaryKey>;
	quoteItems: EntityTable<QuoteItem, PrimaryKey>;
	performances: EntityTable<SupplierPerformance, PrimaryKey>;
	requisitions: EntityTable<Requisition, PrimaryKey>;
	requisitionItems: EntityTable<RequisitionItem, PrimaryKey>;
	purchaseOrders: EntityTable<PurchaseOrder, PrimaryKey>;
	purchaseOrderItems: EntityTable<PurchaseOrderItem, PrimaryKey>;
	shipments: EntityTable<Shipment, PrimaryKey>;
	shipmentItems: EntityTable<ShipmentItem, PrimaryKey>;
	inventories: EntityTable<Inventory, PrimaryKey>;
	stockIns: EntityTable<StockIn, PrimaryKey>;
	returnOrders: EntityTable<ReturnOrder, PrimaryKey>;
	inbounds: EntityTable<Inbound, PrimaryKey>;
	outbounds: EntityTable<Outbound, PrimaryKey>;
	outboundItems: EntityTable<OutboundItem, PrimaryKey>;
	customers: EntityTable<Customer, PrimaryKey>;
	salesOrders: EntityTable<SalesOrder, PrimaryKey>;
	salesOrderItems: EntityTable<SalesOrderItem, PrimaryKey>;
	salesOrderReservations: EntityTable<SalesOrderReservation, PrimaryKey>;
	salesReturns: EntityTable<SalesReturn, PrimaryKey>;
	salesReturnItems: EntityTable<SalesReturnItem, PrimaryKey>;
	stocktakes: EntityTable<Stocktake, PrimaryKey>;
	stocktakeItems: EntityTable<StocktakeItem, PrimaryKey>;
	shelves: EntityTable<Shelf, PrimaryKey>;
	shelfSlots: EntityTable<ShelfSlot, PrimaryKey>;
	receivables: EntityTable<Receivable, PrimaryKey>;
	payables: EntityTable<Payable, PrimaryKey>;
	receipts: EntityTable<Receipt, PrimaryKey>;
	receiptItems: EntityTable<ReceiptItem, PrimaryKey>;
	payments: EntityTable<Payment, PrimaryKey>;
	paymentItems: EntityTable<PaymentLine, PrimaryKey>;
};

db.version(1).stores({
	logs: "++id",
	menus: "++id, &code, &name, parentId",
	permissions: "++id, &code, &name, parentId",
	departments: "++id, &name",
	roles: "++id, &name, *permissions, *menus",
	users: "++id, &account, &email, &phone, department, *roles, [account+password]",
	goods: "++id, category, &name",
	skus: "++id, goodsId, unit",
	suppliers: "++id, &code, &name, &address, &taxNo, &bankAccount, *categories",
	contacts: "++id, supplierId, &name, &phone",
	contracts: "++id, supplierId, &code",
	supplierUsers: "++id, &supplierId, &account, [account+password]",
	supplierGoods: "++id, supplierId, code",
	inquiries: "++id, &code, state, *supplierIds",
	inquiryItems: "++id, inquiryId, goodsId, skuId",
	quotes: "++id, inquiryId, supplierId, &[inquiryId+supplierId]",
	quoteItems: "++id, quoteId, inquiryItemId",
	performances: "++id, supplierId, period, &[supplierId+period]",
	requisitions: "++id, &code, state, applicantId",
	requisitionItems: "++id, requisitionId, supplierId, goodsId, skuId",
	purchaseOrders: "++id, &code, requisitionId, supplierId, state",
	purchaseOrderItems: "++id, orderId, skuId",
	shipments: "++id, &code, orderId, supplierId",
	shipmentItems: "++id, shipmentId, skuId, orderItemId",
	inventories: "++id, &skuId, goodsId",
	stockIns: "++id, &code, orderId, skuId, inboundId, supplierId",
	returnOrders: "++id, &code, orderId, skuId, supplierId, state",
	inbounds: "++id, &code, state, type",
	outbounds: "++id, &code, state, type",
	outboundItems: "++id, outboundId, skuId, slotId",
	customers: "++id, &code, &name",
	salesOrders: "++id, &code, customerId, state, [customerId+state]",
	salesOrderItems: "++id, orderId, skuId",
	salesOrderReservations: "++id, orderId, skuId, state, [orderId+skuId]",
	salesReturns: "++id, &code, orderId, outboundId, state, [orderId+state]",
	salesReturnItems: "++id, returnId, skuId, slotId",
	stocktakes: "++id, &code, shelfId, state",
	stocktakeItems: "++id, stocktakeId, slotId, skuId",
	shelves: "++id, &code, category",
	shelfSlots: "++id, &code, shelfId, skuId, layer",
	receivables: "++id, &code, state, customerName, outboundId",
	payables: "++id, &code, state, supplierId, orderId",
	receipts: "++id, &code, customerName",
	receiptItems: "++id, receiptId, receivableId",
	payments: "++id, &code, supplierId",
	paymentItems: "++id, paymentId, payableId",
});

/**
 * 初始化数据库
 *
 * @returns 无内容
 */
async function initDexie(): Promise<void> {
	if (!(await Dexie.exists(DB_NAME))) {
		const createdAt = currentDate();
		const status = true;
		// 密码摘要必须在事务外计算：Web Crypto 的异步等待会让 Dexie 事务提前提交
		const passwordHash = await hashPassword(DEFAULT_USER.PASSWORD);

		try {
			await db.transaction("rw", [db.menus, db.permissions, db.departments, db.roles, db.users], async () => {
				const menus = await initMenu(createdAt, status);
				const permissions = await initPermission(createdAt, status);
				const department = await initDepartment(createdAt, status);
				const role = await initRole(createdAt, status, menus, permissions);
				await initUser(createdAt, status, department, role, passwordHash);
			});

			await db.transaction("rw", [db.goods, db.skus], async () => {
				const goods = await initGoods(createdAt, status);
				await initSku(createdAt, status, goods);
			});

			// 客户主数据：销售订单的往来方，独立于采购链路先行初始化
			await db.transaction("rw", db.customers, async () => {
				await initCustomer(createdAt, status);
			});

			await db.transaction("rw", [db.suppliers, db.contacts, db.contracts, db.supplierUsers, db.supplierGoods, db.goods, db.skus], async () => {
				const suppliers = await initSupplier(createdAt);
				await initContact(createdAt, status, suppliers);
				await initContract(createdAt, status, suppliers);

				// 供货商品覆盖全部供应商：仅首家供应商有货源时，其他供应商的收货无法扣减可供库存
				for (const supplier of suppliers) {
					await initSupplierGoods(createdAt, status, supplier);
				}

				// 供应商账号以首个供应商为样板，供应商种子为空时跳过，避免下标越界中断初始化
				const [primarySupplier] = suppliers;

				if (primarySupplier !== undefined) {
					await initSupplierUser(createdAt, status, primarySupplier, passwordHash);
				}
			});

			await db.transaction(
				"rw",
				[
					db.suppliers,
					db.goods,
					db.skus,
					db.inquiries,
					db.inquiryItems,
					db.quotes,
					db.quoteItems,
					db.performances,
				],
				async () => {
					const supplier = await db.suppliers.orderBy(TABLE_COLUMN.KEY.ID).first();

					if (supplier === undefined) return;

					await initInquiry(createdAt, status);
					await initPerformance(createdAt, status, supplier.id, supplier.name);
				},
			);

			// 采购链路：先写采购申请，再依据「已生成订单」的申请构造采购订单
			await db.transaction(
				"rw",
				[
					db.requisitions,
					db.requisitionItems,
					db.purchaseOrders,
					db.purchaseOrderItems,
					db.suppliers,
					db.goods,
					db.skus,
				],
				async () => {
					const seeds = await initRequisition(createdAt, status);

					await initPurchaseOrder(createdAt, status, seeds);
				},
			);

			// 发货链路：为已发货/已完成订单生成发货批次与库位无关的发货明细
			await db.transaction("rw", [db.shipments, db.shipmentItems, db.purchaseOrders, db.purchaseOrderItems], async () => {
				await initShipment(createdAt, status);
			});

			// 库存链路：基于已完成订单生成平台库存台账与短收退货单
			await db.transaction(
				"rw",
				[db.inventories, db.purchaseOrders, db.purchaseOrderItems, db.returnOrders],
				async () => {
					await initInventory(status);
				},
			);

			// 仓储链路：生成货架与库位，并依据库存 SKU 的品类预置摆放
			await db.transaction(
				"rw",
				[db.shelves, db.shelfSlots, db.inventories, db.goods],
				async () => {
					await initShelf(createdAt, status);
				},
			);

			// 入库链路：依据已完成订单生成采购入库单与库位明细，并生成待入库的其他入库单；
			// 批次效期需要读取商品品类与货架分类，事务必须声明对应表
			await db.transaction(
				"rw",
				[db.inbounds, db.stockIns, db.purchaseOrders, db.purchaseOrderItems, db.shelfSlots, db.goods, db.shelves],
				async () => {
					await initInbound(status);
				},
			);

			// 出库链路：生成已出库销售单与待出库领用单，已出库单同步扣减库存与库位
			await db.transaction(
				"rw",
				[db.outbounds, db.outboundItems, db.inventories, db.shelfSlots],
				async () => {
					await initOutbound(createdAt, status);
				},
			);

			// 销售订单链路：基于已生成的客户与出库单构造全状态演示数据，回写出库单来源关联
			await db.transaction(
				"rw",
				[
					db.salesOrders,
					db.salesOrderItems,
					db.salesOrderReservations,
					db.outbounds,
					db.outboundItems,
					db.customers,
					db.inventories,
					db.shelfSlots,
				],
				async () => {
					await initSalesOrder(createdAt, status);
				},
			);

			// 财务链路：依据已出库销售单与已完成采购订单生成应收应付及核销记录
			await db.transaction(
				"rw",
				[
					db.receivables,
					db.payables,
					db.receipts,
					db.receiptItems,
					db.payments,
					db.paymentItems,
					db.outbounds,
					db.purchaseOrders,
					db.purchaseOrderItems,
					db.suppliers,
					// 挂账需扣除已确认的到货退回，事务必须声明该表
					db.returnOrders,
					// 种子应收/收款需建立客户主键外键，事务必须声明客户表
					db.customers,
				],
				async () => {
					await initFinance(createdAt, status);
				},
			);

			// 销售退货链路：基于已完成销售订单生成待确认与已退货单据，已退货单同步回库并冲减应收
			await db.transaction(
				"rw",
				[
					db.salesReturns,
					db.salesReturnItems,
					db.salesOrders,
					db.outbounds,
					db.outboundItems,
					db.shelfSlots,
					db.inventories,
					db.receivables,
				],
				async () => {
					await initSalesReturn(createdAt, status);
				},
			);

			// 盘点链路：必须放在销售退货之后生成盘点快照，
			// 否则退货回库会改变库位数量，导致待审核盘点单的账面数量与现状不一致、审核必被拦截
			await db.transaction(
				"rw",
				[db.stocktakes, db.stocktakeItems, db.shelves, db.shelfSlots],
				async () => {
					await initStocktake(createdAt, status);
				},
			);
		} catch (e) {
			console.error(e);

			throw new Error("初始数据库失败！");
		}
	}
}

/**
 * 删除数据库
 *
 * @returns 无内容
 */
async function deleteDexie(): Promise<void> {
	db.close();
	await Dexie.delete(DB_NAME);
}

export type { BaseModel };
export { db, initDexie, deleteDexie };
