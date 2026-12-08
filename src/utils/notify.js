/**
 * 本地通知封装
 * App 端：plus.push 本地通知，按待办提醒时间调度
 * H5 端：浏览器 Notification API，不可用时仅记录日志（调试用）
 * 策略：增删改待办后统一重排（clear + 重新调度全部待触发），保证状态一致
 */

let isApp = false;
// #ifdef APP-PLUS
isApp = true;
// #endif

/* ---------------- 权限 ---------------- */
export function checkPermission() {
	if (isApp) {
		// App 端通知权限由系统管理，这里返回 plus.push 是否可用
		return Promise.resolve(typeof plus !== 'undefined' && !!plus.push);
	}
	if (typeof Notification === 'undefined') return Promise.resolve(false);
	if (Notification.permission === 'granted') return Promise.resolve(true);
	if (Notification.permission === 'denied') return Promise.resolve(false);
	return new Promise((resolve) => Notification.requestPermission().then((p) => resolve(p === 'granted')));
}

/* ---------------- App 端 ---------------- */
function scheduleApp(task) {
	const when = new Date(task.remindTime).getTime();
	plus.push.createMessage(
		task.title,
		JSON.stringify({ taskId: task.id, type: 'task' }),
		{
			title: '个人日常助手',
			when,
			sound: 'system',
			cover: false,
		}
	);
}

function clearAllApp() {
	try {
		plus.push.clear();
	} catch (e) {
		console.warn('[notify] clear 失败', e);
	}
}

/* ---------------- H5 端 ---------------- */
function scheduleH5(task) {
	const delay = new Date(task.remindTime).getTime() - Date.now();
	if (delay <= 0) return;
	if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
		console.log('[notify] 模拟通知:', task.title, task.remindTime);
		return;
	}
	setTimeout(() => {
		new Notification('个人日常助手', { body: task.title });
	}, delay);
}

/* ---------------- 对外 API ---------------- */

/**
 * 重排全部待触发通知
 * @param {Array} tasks 待办列表，仅处理 remind=true 且未完成、提醒时间在未来的项
 */
export function rescheduleAll(tasks = []) {
	const pending = tasks.filter(
		(t) => t.remind && !t.done && new Date(t.remindTime).getTime() > Date.now()
	);
	console.log(`[notify] 重排 ${pending.length} 条通知`);
	if (isApp) {
		clearAllApp();
		pending.forEach(scheduleApp);
	} else {
		pending.forEach(scheduleH5);
	}
	return pending.length;
}

/**
 * 单条数据变更后重排（传入最新全量待办即可）
 */
export function syncWithTasks(tasks) {
	return rescheduleAll(tasks);
}

export function clearAll() {
	if (isApp) clearAllApp();
}

export { isApp };
