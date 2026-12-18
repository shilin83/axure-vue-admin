type Nullable<T> = T | null;

type Optional<T> = T | undefined;

type Arrayable<T> = T | T[];

type Recordable<T = unknown, K extends PropertyKey = string> = Record<K, T>;

type PrimaryKey = "id";

type CommonExpose<T = unknown> = {
	open: (row?: T) => void;
};

type DictOptions = {
	id: number;
	label: string;
	value: string;
};

type UserType = "employee" | "supplier";
