interface UserProps<T = User> {
	data: T[];
	roles: Role[];
	departments: Department[];
}

export type { UserProps };
