interface Menu extends BaseModel {
	parentId: number;
	code: MenuKey;
	name: string;
	icon: string;
	children?: Menu[];
}

/**
 * 初始化系统菜单种子数据
 *
 * 主键按展示顺序显式指定：目录在前、子菜单紧随其后，
 * 侧边栏按主键升序渲染，因此新增菜单时需同步维护 id 与 parentId。
 *
 * @param createdAt 创建时间
 * @param status 启用状态
 *
 * @returns 新增菜单的主键列表
 */
async function initMenu(createdAt: Date, status: boolean): Promise<number[]> {
	return await db.menus.bulkAdd(
		[
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.HOME,
				name: MENU_PATH[MENU_KEY.HOME],
				icon: "flagpack:cn",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.AUTH,
				name: MENU_PATH[MENU_KEY.AUTH],
				icon: "flagpack:hk",
			},
			{
				status,
				createdAt,
				parentId: 2,
				code: MENU_KEY.USER,
				name: MENU_PATH[MENU_KEY.USER],
				icon: "flagpack:de",
			},
			{
				status,
				createdAt,
				parentId: 2,
				code: MENU_KEY.DEPARTMENT,
				name: MENU_PATH[MENU_KEY.DEPARTMENT],
				icon: "flagpack:br",
			},
			{
				status,
				createdAt,
				parentId: 2,
				code: MENU_KEY.ROLE,
				name: MENU_PATH[MENU_KEY.ROLE],
				icon: "flagpack:es",
			},
			{
				status,
				createdAt,
				parentId: 2,
				code: MENU_KEY.PERMISSION,
				name: MENU_PATH[MENU_KEY.PERMISSION],
				icon: "flagpack:it",
			},
			{
				status,
				createdAt,
				parentId: 2,
				code: MENU_KEY.MENU,
				name: MENU_PATH[MENU_KEY.MENU],
				icon: "flagpack:nl",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.PURCHASE,
				name: MENU_PATH[MENU_KEY.PURCHASE],
				icon: "flagpack:ae",
			},
			{
				status,
				createdAt,
				parentId: 8,
				code: MENU_KEY.GOODS,
				name: MENU_PATH[MENU_KEY.GOODS],
				icon: "flagpack:ag",
			},
			{
				status,
				createdAt,
				parentId: 8,
				code: MENU_KEY.INQUIRY,
				name: MENU_PATH[MENU_KEY.INQUIRY],
				icon: "flagpack:aw",
			},
			{
				status,
				createdAt,
				parentId: 8,
				code: MENU_KEY.REQUISITION,
				name: MENU_PATH[MENU_KEY.REQUISITION],
				icon: "flagpack:ch",
			},
			{
				status,
				createdAt,
				parentId: 8,
				code: MENU_KEY.ORDER,
				name: MENU_PATH[MENU_KEY.ORDER],
				icon: "flagpack:jm",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.SUPPLIER_MGMT,
				name: MENU_PATH[MENU_KEY.SUPPLIER_MGMT],
				icon: "flagpack:jo",
			},
			{
				status,
				createdAt,
				parentId: 13,
				code: MENU_KEY.SUPPLIER,
				name: MENU_PATH[MENU_KEY.SUPPLIER],
				icon: "flagpack:as",
			},
			{
				status,
				createdAt,
				parentId: 13,
				code: MENU_KEY.PERFORMANCE,
				name: MENU_PATH[MENU_KEY.PERFORMANCE],
				icon: "flagpack:fr",
			},
			{
				status,
				createdAt,
				parentId: 13,
				code: MENU_KEY.PERFORMANCE_RULES,
				name: MENU_PATH[MENU_KEY.PERFORMANCE_RULES],
				icon: "flagpack:gb",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.WAREHOUSE,
				name: MENU_PATH[MENU_KEY.WAREHOUSE],
				icon: "flagpack:kr",
			},
			{
				status,
				createdAt,
				parentId: 17,
				code: MENU_KEY.INVENTORY,
				name: MENU_PATH[MENU_KEY.INVENTORY],
				icon: "flagpack:de",
			},
			{
				status,
				createdAt,
				parentId: 17,
				code: MENU_KEY.INBOUND,
				name: MENU_PATH[MENU_KEY.INBOUND],
				icon: "flagpack:ke",
			},
			{
				status,
				createdAt,
				parentId: 17,
				code: MENU_KEY.OUTBOUND,
				name: MENU_PATH[MENU_KEY.OUTBOUND],
				icon: "flagpack:kg",
			},
			{
				status,
				createdAt,
				parentId: 17,
				code: MENU_KEY.STOCKTAKE,
				name: MENU_PATH[MENU_KEY.STOCKTAKE],
				icon: "flagpack:kh",
			},
			{
				status,
				createdAt,
				parentId: 17,
				code: MENU_KEY.SHELF,
				name: MENU_PATH[MENU_KEY.SHELF],
				icon: "flagpack:ca",
			},
			{
				status,
				createdAt,
				parentId: 17,
				code: MENU_KEY.RETURN,
				name: MENU_PATH[MENU_KEY.RETURN],
				icon: "flagpack:ki",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.FINANCE,
				name: MENU_PATH[MENU_KEY.FINANCE],
				icon: "flagpack:za",
			},
			{
				status,
				createdAt,
				parentId: 24,
				code: MENU_KEY.RECEIVABLE,
				name: MENU_PATH[MENU_KEY.RECEIVABLE],
				icon: "flagpack:lt",
			},
			{
				status,
				createdAt,
				parentId: 24,
				code: MENU_KEY.PAYABLE,
				name: MENU_PATH[MENU_KEY.PAYABLE],
				icon: "flagpack:lu",
			},
			{
				status,
				createdAt,
				parentId: 24,
				code: MENU_KEY.RECEIPT,
				name: MENU_PATH[MENU_KEY.RECEIPT],
				icon: "flagpack:lv",
			},
			{
				status,
				createdAt,
				parentId: 24,
				code: MENU_KEY.PAYMENT,
				name: MENU_PATH[MENU_KEY.PAYMENT],
				icon: "flagpack:ma",
			},
			{
				status,
				createdAt,
				parentId: 24,
				code: MENU_KEY.RECONCILIATION,
				name: MENU_PATH[MENU_KEY.RECONCILIATION],
				icon: "flagpack:mc",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.SALES,
				name: MENU_PATH[MENU_KEY.SALES],
				icon: "flagpack:sb",
			},
			{
				status,
				createdAt,
				parentId: 30,
				code: MENU_KEY.CUSTOMER,
				name: MENU_PATH[MENU_KEY.CUSTOMER],
				icon: "flagpack:in",
			},
			{
				status,
				createdAt,
				parentId: 30,
				code: MENU_KEY.SALES_ORDER,
				name: MENU_PATH[MENU_KEY.SALES_ORDER],
				icon: "flagpack:mx",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.DICTIONARY,
				name: MENU_PATH[MENU_KEY.DICTIONARY],
				icon: "flagpack:ar",
			},
			{
				status,
				createdAt,
				parentId: 0,
				code: MENU_KEY.LOG,
				name: MENU_PATH[MENU_KEY.LOG],
				icon: "flagpack:us",
			},
			// 销售退货追加在数组末尾：保持字典（33）与日志（34）既有主键不变，parentId 指向销售管理目录 30
			{
				status,
				createdAt,
				parentId: 30,
				code: MENU_KEY.SALES_RETURN,
				name: MENU_PATH[MENU_KEY.SALES_RETURN],
				icon: "flagpack:kr",
			},
		],
		{
			allKeys: true,
		},
	);
}

export type { Menu };
export { initMenu };
