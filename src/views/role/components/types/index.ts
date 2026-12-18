interface RoleProps<T = Role> {
	data: T[];
	menus: Menu[];
	permissions: Permission[];
}

export type { RoleProps };
