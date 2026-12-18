interface Log extends BaseModel {
	bizId: number;
	bizType: string;
	operatorId: number;
	operatorName: string;
	operateType: string;
	operateTime: Date;
	operateContent?: {
		before: Recordable<any>;
		after: Recordable<any>;
	};
}

/**
 * 写入业务操作日志，操作人信息取自当前登录态
 *
 * 日志属于旁路记录：写入失败不应让已成功的业务操作返回失败，
 * 否则用户会重试并产生重复单据/重复记账，因此这里只吞掉异常并留痕到控制台。
 *
 * @param bizId 业务数据主键
 * @param bizType 业务类型（通常为模块名称）
 * @param operateType 操作类型（如 新增、编辑、审核通过）
 * @param operateContent 变更前后字段快照，无字段变化时可不传
 *
 * @returns 无内容
 */
async function writeLog(
	bizId: number,
	bizType: string,
	operateType: string,
	operateContent?: Log["operateContent"],
): Promise<void> {
	try {
		const { employeeId, name } = getAuth();

		await db.logs.add({
			bizId,
			bizType,
			operateType,
			operateContent,
			operatorId: employeeId,
			operatorName: name,
			operateTime: currentDate(),
		});
	} catch (e) {
		console.error(e);
	}
}

export type { Log };
export { writeLog };
