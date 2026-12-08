/**
 * 日期工具：统一本地日期字符串与分段判断
 */

function pad(n) {
	return String(n).padStart(2, '0');
}

/** 本地日期字符串 YYYY-MM-DD */
export function toDateStr(date) {
	const d = date instanceof Date ? date : new Date(date);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 今天的日期字符串 */
export function todayStr() {
	return toDateStr(new Date());
}

/** 偏移 n 天的日期字符串（n 可为负） */
export function offsetDateStr(n) {
	const d = new Date();
	d.setDate(d.getDate() + n);
	return toDateStr(d);
}

/**
 * 由日期字符串 + HH:mm 得到本地时间的 Date 对象
 */
export function combineDateTime(dateStr, timeStr) {
	return new Date(`${dateStr}T${timeStr || '09:00'}:00`);
}

/** 友好显示：M月D日 */
export function friendlyDate(dateStr) {
	const d = new Date(`${dateStr}T00:00:00`);
	return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 星期几（中文） */
export function weekdayCN(dateStr) {
	const d = new Date(`${dateStr}T00:00:00`);
	return ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
}

/**
 * 返回本周一到周日的日期字符串数组
 */
export function weekRange(base = new Date()) {
	const d = new Date(base);
	const day = d.getDay();
	const diffToMonday = day === 0 ? -6 : 1 - day;
	d.setDate(d.getDate() + diffToMonday);
	const result = [];
	for (let i = 0; i < 7; i++) {
		const cur = new Date(d);
		cur.setDate(d.getDate() + i);
		result.push(toDateStr(cur));
	}
	return result;
}

/** 判断日期字符串是否在本周 */
export function isInThisWeek(dateStr) {
	return weekRange().includes(dateStr);
}

/** 生成唯一 id */
export function genId(prefix = 'id') {
	return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
}
