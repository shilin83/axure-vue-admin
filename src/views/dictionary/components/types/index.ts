type DictKey = "category" | "unit" | "bank" | "invoice" | "settle";

interface DictTab {
	field: DictKey;
	label: string;
	items: DictOptions[];
}

export type { DictKey, DictTab };
