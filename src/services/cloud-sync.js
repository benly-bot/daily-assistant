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
 * 备份的两种模式：
 *   - 合并模式（prune=false，自动备份默认）：只 upsert 本机现存记录，不删除云端行。
 *     即使本机读到空集合（例如存储异常/刚清缓存），也不会误删云端数据，最安全。
 *   - 对齐模式（prune=true，用户手动「备份并对齐」）：upsert 后，把云端该 entity 下
 *     存在、但本机已不存在的 record_id 分批删除，使云端备份成为本机的完整镜像，
 *     这样本机删除的记录在恢复时不会“复活”。
 *
 * 恢复以云端为准，先清空本机对应表再整体写回；恢复完成后需重启小程序，
 * 避免各 Pinia store 内存中的旧数据覆盖刚写回的内容。
 *
 * 注意：单例（profile/app_meta）只有固定 key 且没有删除入口，读取层在 App 端还会
 * 把异常吞成 null，因此单例只做 upsert，不参与 prune 删除，避免误删档案。
 *
 * 图片/附件文件本身暂不上传，仅同步其中的文字字段与本地路径；跨设备图片需后续接入云存储。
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

/** 分页拉取某个 entity 下当前用户的全部行（RLS 自动过滤 owner） */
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

/** 分页拉取某个 entity 下当前用户的全部 record_id（用于镜像 diff） */
async function fetchEntityRecordIds(db, ownerId, entity) {
	const ids = [];
	let start = 0;
	for (;;) {
		let res;
		try {
			res = await db
				.from(CLOUD_TABLE)
				.select('record_id')
				.eq('owner_id', ownerId)
				.eq('entity', entity)
				.range(start, start + PAGE_SIZE - 1);
		} catch (e) {
			throw new Error(errorMessage(e, '读取云端记录标识失败'));
		}
		if (res && res.error) {
			throw new Error(errorMessage(res.error, '读取云端记录标识失败'));
		}
		const rows = (res && res.data) || [];
		rows.forEach((r) => {
			if (r && r.record_id !== undefined && r.record_id !== null) {
				ids.push(String(r.record_id));
			}
		});
		if (rows.length < PAGE_SIZE) break;
		start += PAGE_SIZE;
	}
	return ids;
}

/** 分批删除某个 entity 下指定 record_id 的云端行（RLS delete 策略限定本人） */
async function deleteRecordIds(db, ownerId, entity, ids) {
	let removed = 0;
	for (let i = 0; i < ids.length; i += BATCH_SIZE) {
		const batch = ids.slice(i, i + BATCH_SIZE);
		let res;
		try {
			res = await db
				.from(CLOUD_TABLE)
				.delete()
				.eq('owner_id', ownerId)
				.eq('entity', entity)
				.in('record_id', batch);
		} catch (e) {
			throw new Error(errorMessage(e, '删除云端过期记录失败'));
		}
		if (res && res.error) {
			throw new Error(errorMessage(res.error, '删除云端过期记录失败'));
		}
		removed += batch.length;
	}
	return removed;
}

/**
 * 同步一张实体表：upsert 本机记录；prune 时删除云端残留 id。
 * @returns {Promise<{count:number, removed:number}>}
 */
async function syncTable(db, ownerId, entity, list, prune) {
	const rows = (list || [])
		.filter((r) => r && r.id !== undefined && r.id !== null)
		.map((r) => ({
			owner_id: ownerId,
			entity,
			record_id: String(r.id),
			data: r,
			deleted: false,
		}));

	if (rows.length) await upsertRows(db, rows);

	let removed = 0;
	if (prune) {
		const localIds = new Set(rows.map((r) => r.record_id));
		const cloudIds = await fetchEntityRecordIds(db, ownerId, entity);
		const staleIds = cloudIds.filter((id) => !localIds.has(id));
		if (staleIds.length) {
			removed = await deleteRecordIds(db, ownerId, entity, staleIds);
		}
	}

	return { count: rows.length, removed };
}

/**
 * 全量备份本机数据到云端。
 *
 * @param {object|Function} [options]
 *   兼容旧签名 backupAll(onProgress)。
 * @param {boolean} [options.prune=false] 是否删除云端本机已不存在的记录（手动对齐时为 true）。
 * @param {(p:{phase:string, entity?:string, count?:number, removed?:number, total:number})=>void} [options.onProgress]
 */
export async function backupAll(options) {
	let opts = options;
	if (typeof options === 'function') {
		opts = { onProgress: options };
	}
	opts = opts || {};
	const prune = opts.prune === true;
	const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

	const { uid } = await ensureLogin();
	const db = rdb();

	const detail = {};
	let total = 0;
	let deleted = 0;

	// 1. 实体表
	for (const entity of TABLES) {
		// getAll 失败会 reject 并中止备份，不会带着“空集合”继续执行删除，避免误清云端。
		const list = (await getAll(entity)) || [];
		const { count, removed } = await syncTable(db, uid, entity, list, prune);

		detail[entity] = count;
		total += count;
		deleted += removed;
		if (onProgress) {
			onProgress({ phase: 'table', entity, count, removed, total });
		}
	}

	// 2. 单例（profile / app_meta）：仅 upsert，不做删除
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
		if (onProgress) onProgress({ phase: 'single', entity: key, count: 1, removed: 0, total });
	}

	const at = Date.now();
	try {
		uni.setStorageSync(LAST_BACKUP_KEY, at);
	} catch (e) {
		// 记录时间失败不影响备份结果
	}

	return { uid, total, singles, deleted, prune, tables: detail, at };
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
