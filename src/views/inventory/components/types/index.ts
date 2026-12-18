interface InventoryProps {
	/** 全部库存台账 */
	inventories: Inventory[];
	/** 全部货架库位，用于展示 SKU 的所在库位 */
	slots: ShelfSlot[];
	/** 全部入库明细，用于计算最近到期日 */
	stockIns: StockIn[];
	/** 全部入库单，用于过滤出已入库批次 */
	inbounds: Inbound[];
}

/** 库位分布行：某个 SKU 在单一库位上的在架数量 */
interface ShelfSlotLine {
	/** 库位编码，格式 {货架编码}-{层号}-{列号} */
	slotCode: string;
	/** 该库位在架数量 */
	quantity: number;
}

/** 出入库流水行：由入库明细（stockIns）与出库明细（outboundItems）合并而成 */
interface StockFlowLine {
	/** 业务发生时间：入库取收货时间，出库取确认出库时间（缺失时回落创建时间） */
	time: Date;
	/** 库存方向 */
	direction: "入库" | "出库";
	/** 单据号：入库为入库单号，出库为出库单号 */
	code: string;
	/** 业务类型文字：采购入库 / 其他入库 / 销售出库 / 领用出库 / 报损出库 */
	type: InboundType | OutboundType;
	/** 发生数量（恒为正数，方向由 direction 表达） */
	quantity: number;
}

/** 批次明细行：某个 SKU 的一条已入库批次记录 */
interface StockBatchLine {
	/** 批次号，格式 P{yyyyMMdd}{序号} */
	batchNo: string;
	/** 来源入库单号 */
	inboundCode: string;
	/** 该批次入库数量 */
	quantity: number;
	/** 生产日期 */
	productionDate?: Date;
	/** 到期日 */
	expiryDate?: Date;
	/** 入库时间 */
	receivedAt: Date;
}

export type { InventoryProps, ShelfSlotLine, StockBatchLine, StockFlowLine };
