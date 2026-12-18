import type {
	ElMessageBoxOptions,
	MessageBoxData,
	MessageHandler,
	MessageOptions,
	NotificationHandle,
	NotificationOptions,
} from "element-plus";

type DefaultProps = "title" | "message";

interface MessageType {
	success: (message: string, options?: Omit<MessageOptions, DefaultProps>) => MessageHandler;
	error: (message: string, options?: Omit<MessageOptions, DefaultProps>) => MessageHandler;
	info: (message: string, options?: Omit<MessageOptions, DefaultProps>) => MessageHandler;
	warning: (message: string, options?: Omit<MessageOptions, DefaultProps>) => MessageHandler;
}

interface NotificationType {
	success: (message: string, title?: string, options?: Omit<NotificationOptions, DefaultProps>) => NotificationHandle;
	error: (message: string, title?: string, options?: Omit<NotificationOptions, DefaultProps>) => NotificationHandle;
	info: (message: string, title?: string, options?: Omit<NotificationOptions, DefaultProps>) => NotificationHandle;
	warning: (message: string, title?: string, options?: Omit<NotificationOptions, DefaultProps>) => NotificationHandle;
}

interface MessageBoxType {
	confirm: (
		message?: string,
		title?: string,
		options?: Omit<ElMessageBoxOptions, DefaultProps>,
	) => Promise<MessageBoxData>;
	prompt: (
		message?: string,
		title?: string,
		options?: Omit<ElMessageBoxOptions, DefaultProps>,
	) => Promise<MessageBoxData>;
}

/**
 * 创建消息提示方法集合
 *
 * @returns 包含 success、error、info、warning 四种消息提示的方法对象
 */
function useMessage(): MessageType {
	const success = (message: string, options?: Omit<MessageOptions, DefaultProps>): MessageHandler =>
		ElMessage.success({
			...options,
			message,
			duration: DELAY_TIME,
		});

	const error = (message: string, options?: Omit<MessageOptions, DefaultProps>): MessageHandler =>
		ElMessage.error({
			...options,
			message,
			duration: DELAY_TIME,
		});

	const info = (message: string, options?: Omit<MessageOptions, DefaultProps>): MessageHandler =>
		ElMessage.info({
			...options,
			message,
			duration: DELAY_TIME,
		});

	const warning = (message: string, options?: Omit<MessageOptions, DefaultProps>): MessageHandler =>
		ElMessage.warning({
			...options,
			message,
			duration: DELAY_TIME,
		});

	return { success, error, info, warning };
}

/**
 * 创建通知提示方法集合
 *
 * @returns 包含 success、error、info、warning 四种通知提示的方法对象
 */
function useNotification(): NotificationType {
	const success = (
		message: string,
		title?: string,
		options?: Omit<NotificationOptions, DefaultProps>,
	): NotificationHandle =>
		ElNotification.success({
			...options,
			title,
			message,
			duration: DELAY_TIME,
		});

	const error = (
		message: string,
		title?: string,
		options?: Omit<NotificationOptions, DefaultProps>,
	): NotificationHandle =>
		ElNotification.error({
			...options,
			title,
			message,
			duration: DELAY_TIME,
		});

	const info = (
		message: string,
		title?: string,
		options?: Omit<NotificationOptions, DefaultProps>,
	): NotificationHandle =>
		ElNotification.info({
			...options,
			title,
			message,
			duration: DELAY_TIME,
		});

	const warning = (
		message: string,
		title?: string,
		options?: Omit<NotificationOptions, DefaultProps>,
	): NotificationHandle =>
		ElNotification.warning({
			...options,
			title,
			message,
			duration: DELAY_TIME,
		});

	return { success, error, info, warning };
}

/**
 * 创建消息框方法集合：统一确认框与输入框的按钮文案与默认样式
 *
 * @returns 包含 confirm 与 prompt 方法的对象
 */
function useMessageBox(): MessageBoxType {
	const confirm = (
		message: string = "此操作不可恢复，确定删除吗？",
		title: string = "温馨提示",
		options?: Omit<ElMessageBoxOptions, DefaultProps>,
	): Promise<MessageBoxData> =>
		ElMessageBox.confirm(message, title, {
			type: "warning",
			confirmButtonText: BUTTON_ATTR.CONFIRM.TEXT,
			cancelButtonText: BUTTON_ATTR.CANCEL.TEXT,
			...options,
		});

	const prompt = (
		message: string = "请输入内容",
		title: string = "温馨提示",
		options?: Omit<ElMessageBoxOptions, DefaultProps>,
	): Promise<MessageBoxData> =>
		ElMessageBox.prompt(message, title, {
			confirmButtonText: BUTTON_ATTR.CONFIRM.TEXT,
			cancelButtonText: BUTTON_ATTR.CANCEL.TEXT,
			...options,
		});

	return { confirm, prompt };
}

export { useMessageBox, useMessage, useNotification };
