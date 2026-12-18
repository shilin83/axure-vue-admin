# 对账明细 规格文档

> 模块：财务管理 → 对账明细
> 目录：`src/views/reconciliation`（MPA 入口 `reconciliation`）
> 完整口径见 [`src/views/receivable/spec.md`](../receivable/spec.md) 第 7 节，本文仅记录本页差异。

## 差异点

- 菜单 id 31（`parentId: 26`），`MENU_KEY.RECONCILIATION = "reconciliation"`；
- 只读页面，无新增/编辑/删除；
- 数据源：`receiptItems` + `receipts` 与 `paymentItems` + `payments` 实时聚合，不落新表；
- 汇总卡：核销笔数、核销总金额、应收核销金额、应付核销金额；
- 列表列：方向（应收 `success` / 应付 `warning` 标签）、核销时间、往来单号、客户/供应商、收付款单号、核销金额、核销后余额、收付款方式、经办人；
- 筛选：方向（全部 / 应收 / 应付）、日期范围（收付款时间）、关键字（往来单号 / 收付款单号 / 客户 / 供应商）；
- 记录按核销时间倒序展示。
