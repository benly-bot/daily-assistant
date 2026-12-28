/**
 * 云端备份 / 恢复（按微信账号 + PostgreSQL RLS 隔离）
 *
 * 数据模型：本地每张业务表 / 每个单例，统一映射为云端 user_data 的一行：
 *   { owner_id, entity, record_id, data, deleted }
 *   - entity    本地表名（task/note/recipe/...）或 '__single__'
 *   - record_id 业务记录 id（单例时为 profile / app_meta）
 *   - data      整条 JSON 记录
 * RLS 保证每个微信用户只能读写自己的行。
 *
 * 本期为“手动全量备份 + 全量恢复”：
 *   - 备份采用 upsert 合并上传，不会删除云端已有而本机已删的记录（删除同步在后续增量阶段）。
 *   - 恢复以云端为准，先清空本机对应表再整体写回；恢复完成后需重启小程序，
 *     避免各 Pinia store 内存中的旧数据覆盖刚写回的内容。
 *   - 图片/附件文件本身暂不上传，仅同步其中的文字字段与本地路径；跨设备图片需后续接入云存储。
 */
import {
	TABLES,
	SINGLE_KEYS,
	getAll,
	bulkPut,
	clearTable,
	getSingle,
	setSingle,
} from '@/utils/storage.js';
import { ensureLogin, getCurrentUid, isCloudConfigured, getCloudApp } from './cloud-auth.js';
import {
	CLOUD_TABLE,
	SINGLE_ENTITY,
	BATCH_SIZE,
	PAGE_SIZE,
	LAST_BACKUP_KEY,
} from './cloud-config.js';

function errorMessage(e, fallback) {
	if (!e) return fallback;
	if (typeof e === 'string') return e;
	return e.message || e.error_description || e.errMsg || fallback;
}

function rdb() {
	return getCloudApp().rdb();
}

/** 分批 upsert，冲突键为联合主键 (owner_id, entity, record_id) */
async function upsertRows(db, rows) {
	for (let i = 0; i < rows.length; i += BATCH_SIZE) {
		const batch = rows.slice(i, i + BATCH_SIZE);
		let res;
		try {
			res = await db
				.from(CLOUD_TABLE)
				.upsert(batch, { onConflict: 'owner_id,entity,record_id' });
		} catch (e) {
			throw new Error(errorMessage(e, '云端写入失败'));
		}
		if (res && res.error) {
			throw new Error(errorMessage(res.error, '云端写入失败'));
		}
	}
}

/** 分页拉取某个 entity 下当前用户的全部未删除行（RLS 自动过滤 owner） */
async function fetchEntityRows(db, entity) {
	const all = [];
	let start = 0;
	for (;;) {
		let res;
		try {
			res = await db
				.from(CLOUD_TABLE)
				.select('record_id,data,deleted')
				.eq('entity', entity)
				.range(start, start + PAGE_SIZE - 1);
		} catch (e) {
			throw new Error(errorMessage(e, '读取云端数据失败'));
		}
		if (res && res.error) {
			throw new Error(errorMessage(res.error, '读取云端数据失败'));
		}
		const rows = (res && res.data) || [];
		all.push(...rows);
		if (rows.length < PAGE_SIZE) break;
		start += PAGE_SIZE;
	}
	return all;
}

/**
 * 全量备份本机数据到云端（合并 upsert）。
 * @param {(p:{phase:string, entity?:string, count?:number, total:number})=>void} [onProgress]
 */
export async function backupAll(onProgress) {
	const { uid } = await ensureLogin();
	const db = rdb();

	const detail = {};
	let total = 0;

	// 1. 实体表
	for (const entity of TABLES) {
		const list = (await getAll(entity)) || [];
		const rows = list
			.filter((r) => r && r.id !== undefined && r.id !== null)
			.map((r) => ({
				owner_id: uid,
				entity,
				record_id: String(r.id),
				data: r,
				deleted: false,
			}));

		if (rows.length) await upsertRows(db, rows);

		detail[entity] = rows.length;
		total += rows.length;
		if (onProgress) onProgress({ phase: 'table', entity, count: rows.length, total });
	}

	// 2. 单例（profile / app_meta）
	let singles = 0;
	for (const key of SINGLE_KEYS) {
		const value = await getSingle(key);
		if (value === null || value === undefined) continue;

		await upsertRows(db, [
			{
				owner_id: uid,
				entity: SINGLE_ENTITY,
				record_id: key,
				data: value,
				deleted: false,
			},
		]);
		singles += 1;
		total += 1;
		if (onProgress) onProgress({ phase: 'single', entity: key, count: 1, total });
	}

	const at = Date.now();
	try {
		uni.setStorageSync(LAST_BACKUP_KEY, at);
	} catch (e) {
		// 记录时间失败不影响备份结果
	}

	return { uid, total, tables: detail, singles, at };
}

/**
 * 从云端恢复到本机：逐表清空后整体写回，单例覆盖。
 * 注意：调用方应在成功后重启小程序（uni.reLaunch），避免内存 store 旧数据回写。
 * @param {(p:{phase:string, entity?:string, count?:number})=>void} [onProgress]
 */
export async function restoreAll(onProgress) {
	await ensureLogin();
	const db = rdb();

	const detail = {};
	let restored = 0;

	// 1. 实体表：以云端为准
	for (const entity of TABLES) {
		const rows = await fetchEntityRows(db, entity);
		const active = rows
			.filter((r) => r && !r.deleted && r.data && r.data.id !== undefined)
			.map((r) => r.data);

		await clearTable(entity);
		if (active.length) await bulkPut(entity, active);

		detail[entity] = active.length;
		restored += active.length;
		if (onProgress) onProgress({ phase: 'table', entity, count: active.length });
	}

	// 2. 单例
	let singles = 0;
	const singleRows = await fetchEntityRows(db, SINGLE_ENTITY);
	for (const r of singleRows) {
		if (r && !r.deleted && r.data && r.record_id) {
			await setSingle(r.record_id, r.data);
			singles += 1;
		}
	}
	if (onProgress) onProgress({ phase: 'single', count: singles });

	return { restored, singles, detail, at: Date.now() };
}

/** 当前云同步配置与登录状态（不主动拉起登录） */
export async function getSyncStatus() {
	const configured = isCloudConfigured();
	let uid = null;
	if (configured) {
		try {
			uid = await getCurrentUid();
		} catch (e) {
			uid = null;
		}
	}
	let lastBackupAt = null;
	try {
		lastBackupAt = uni.getStorageSync(LAST_BACKUP_KEY) || null;
	} catch (e) {
		lastBackupAt = null;
	}
	return { configured, loggedIn: Boolean(uid), uid, lastBackupAt };
}
