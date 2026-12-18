type SettleDay = Exclude<(typeof DICT_DATA.SETTLE)[number], "">;

interface SupplierProps<T = Supplier> {
	data: T[];
	contacts: Contact[];
	contracts: Contract[];
	users: SupplierUser[];
}

interface LevelProps {
	level: SupplierLevel;
}

export type { SettleDay, SupplierProps, LevelProps };
