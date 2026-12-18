interface LogProps<T = Log> {
	data: T[];
	/** 是否还有更早的日志未加载 */
	hasMore?: boolean;
}

interface ContentProps {
	content: Log["operateContent"];
	bizType: string;
}

export type { LogProps, ContentProps };
