# 商品信息

> 模块：采购管理 → 商品信息；目录：`src/views/goods`

## 1. 功能

- 维护平台商品主数据：SPU（分类、名称、主图、品牌、描述、状态）与 SKU（规格、单位、状态）。
- 商品按分类与供应商经营品类（`supplier.categories`）关联，采购申请选择商品时仅展示所选供应商经营品类下、且 `status = true` 的商品。
- 商品与 SKU 为下游采购申请、询价、采购订单、入库、库存提供基础数据。

## 2. 交互

| 操作 | 说明 |
| --- | --- |
| 新增 / 编辑商品 | 基础信息 + SKU 行；SKU 可新增、修改、移除 |
| 启用 / 停用 | 切换商品 `status`，停用后不可被采购申请选用 |

## 3. 接口（helpers）

| 方法 | 说明 |
| --- | --- |
| `fetchGoods()` / `fetchSku(goodsId)` | 查询商品与 SKU |
| `saveGoodsWithSku(goods, skus)` | 同一事务内保存商品与 SKU 增删改，写日志 |

## 4. 数据

- `goods`（SPU）、`skus`（SKU，`goodsId` 外键），沿用 Dexie `db.version(1)`，无表结构变更。

## 5. 校验与边界

- 同一商品下 SKU 规格不允许重复。
- **SKU 删除引用校验（P1）**：编辑商品时若移除了已被业务单据引用的 SKU，保存会被整体拒绝并提示「该 SKU 已被采购订单、库存或入库等业务单据引用，不能删除」。
  - 校验时机：事务外预读原有 SKU，计算将被移除的集合，删除前调用 `findSkuInUse` 扫描；
  - 扫描表（均含 `skuId` 索引）：`purchaseOrderItems`、`inventories`、`stockIns`、`requisitionItems`、`inquiryItems`、`shipmentItems`、`outboundItems`、`salesOrderItems`、`salesReturnItems`、`returnOrders`、`shelfSlots`、`stocktakeItems`，覆盖采购、仓储、销售、退货全链路；
  - 命中任一引用即返回 400，不进入事务，避免产生悬空外键导致订单明细、库存台账等数据异常。

## 6. 验收标准

1. 新增商品并添加 SKU 成功；
2. 编辑商品移除未被引用的 SKU 成功；
3. 编辑商品移除已被采购订单/库存引用的 SKU 时被拦截并提示；
4. `vue-tsc --noEmit` 通过。
