/**
 * 自动备份调度（轻量、安全）
 *
 * 小程序无法在后台长期运行定时任务，因此这里的“自动”采用：
 *   - 用户在云同步页开启开关后；
 *   - 每次进入云同步页 / 页面停留期间定时检查；
 *   - 距上次成功备份超过 AUTO_BACKUP_INTERVAL_MS 且当前有登录态时，
 *     在后台静默执行一次“合并备份”。
 *
 * 安全边界：
 *   自动备份固定使用 prune=false，只新增/更新云端记录，不删除云端行。
 *   删除对齐（prune=true）只由用户手动「备份并对齐」确认后执行，
 *   避免本机存储异常读到空集合时，静默把云端备份清空。
 */
import { isCloudConfigured, getCurrentUid } from './cloud-auth.js';
import { backupAll } from './cloud-sync.js';
import { LAST_BACKUP_KEY } from './cloud-config.js';

const AUTO_ENABLED_KEY = 'cloud_auto_backup_enabled';

/** 自动备份最小间隔：30 分钟 */
export const AUTO_BACKUP_INTERVAL_MS = 30 * 60 * 1000;

let inflight = null;

function readFlag() {
	try {
		const v = uni.getStorageSync(AUTO_ENABLED_KEY);
		return v === true || v === '1';
	} catch (e) {
		return false;
	}
}

/** 是否开启自动备份（默认关闭，需用户主动打开） */
export function isAutoBackupEnabled() {
	return readFlag();
}

/** 持久化自动备份开关 */
export function setAutoBackupEnabled(enabled) {
	try {
		uni.setStorageSync(AUTO_ENABLED_KEY, enabled ? '1' : '0');
	} catch (e) {
		// 存储失败不影响本次内存状态
	}
}

/** 上次成功备份时间（手动/自动共用） */
export function getLastBackupAt() {
	try {
		return Number(uni.getStorageSync(LAST_BACKUP_KEY)) || null;
	} catch (e) {
		return null;
	}
}

/** 是否已有一次自动备份在进行 */
export function isAutoBackupRunning() {
	return Boolean(inflight);
}

/**
 * 按节流条件尝试一次静默自动备份。永远不会向调用方抛错（失败仅告警），
 * 适合在页面 onShow / 定时器中直接调用而不影响界面。
 *
 * @param {object} [options]
 * @param {boolean} [options.force=false] 忽略间隔限制（仍要求开关与登录态）。
 * @returns {Promise<object>} 备份结果，或 { skipped: reason } / { error }。
 */
export function maybeAutoBackup(options) {
	const opts = options || {};
	const force = opts.force === true;

	if (inflight) return inflight;

	const task = (async () => {
		if (!isAutoBackupEnabled()) return { skipped: 'disabled' };
		if (!isCloudConfigured()) return { skipped: 'unconfigured' };

		let uid = null;
		try {
			uid = await getCurrentUid();
		} catch (e) {
			uid = null;
		}
		if (!uid) return { skipped: 'anonymous' };

		if (!force) {
			const last = getLastBackupAt();
			if (last && Date.now() - last < AUTO_BACKUP_INTERVAL_MS) {
				return { skipped: 'throttled', last };
			}
		}

		// 自动备份只合并，不做删除对齐。
		const res = await backupAll({ prune: false, source: 'auto' });
		return res;
	})()
		.catch((e) => {
			console.warn('[cloud-auto] 自动备份失败', e);
			return { error: e && e.message ? e.message : String(e) };
		})
		.finally(() => {
			inflight = null;
		});

	inflight = task;
	return task;
}
