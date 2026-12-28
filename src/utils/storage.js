/**
 * 本地存储统一适配层
 * App 端：plus.sqlite（真 SQLite），表内以 id + JSON 数据承载，字段变更无需改表结构
 * H5 / 小程序端：uni.storage 模拟同名表，保证多端可调试
 * 上层 store 只调用本模块，不感知平台差异
 */

const DB_NAME = 'daily_assistant';
const DB_PATH = `_doc/${DB_NAME}.db`;
// 实体表（每行一条记录）
const TABLES = [
	'task',
	'note',
	'advice',
	'file_object',
	'weather_snapshot',
	// V2 生活库
	'recipe',
	'exercise',
	'routine_block',
	'routine_checkin',
];
// 单例 key（整条对象，如 profile）
const SINGLE_KEYS = ['profile', 'app_meta'];

let isApp = false;
// #ifdef APP-PLUS
isApp = true;
// #endif

/* ---------------- App 端 SQLite 实现 ---------------- */
function openDatabase() {
	return new Promise((resolve, reject) => {
		plus.sqlite.openDatabase({
			name: DB_NAME,
			path: DB_PATH,
			success: () => resolve(),
			fail: (e) => reject(new Error('打开数据库失败: ' + JSON.stringify(e))),
		});
	});
}

function execute(sql) {
	return new Promise((resolve, reject) => {
		plus.sqlite.executeSql({
			name: DB_NAME,
			sql,
			success: () => resolve(),
			fail: (e) => reject(new Error('执行SQL失败: ' + sql + ' ' + JSON.stringify(e))),
		});
	});
}

function select(sql) {
	return new Promise((resolve, reject) => {
		plus.sqlite.selectSql({
			name: DB_NAME,
			sql,
			success: (data) => resolve(data || []),
			fail: (e) => reject(new Error('查询SQL失败: ' + sql + ' ' + JSON.stringify(e))),
		});
	});
}

async function initApp() {
	await openDatabase();
	for (const t of TABLES) {
		await execute(`CREATE TABLE IF NOT EXISTS ${t} (id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
	}
	// 单例对象表（profile、app_meta 等）
	await execute('CREATE TABLE IF NOT EXISTS app_meta (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
}

async function getAllApp(table) {
	const rows = await select(`SELECT data FROM ${table}`);
	return rows.map((r) => JSON.parse(r.data));
}

async function putApp(table, row) {
	const id = String(row.id);
	const data = JSON.stringify(row).replace(/'/g, "''");
	await execute(`INSERT OR REPLACE INTO ${table} (id, data) VALUES ('${id}', '${data}')`);
	return row;
}

async function deleteApp(table, id) {
	await execute(`DELETE FROM ${table} WHERE id = '${String(id).replace(/'/g, "''")}'`);
}

async function clearApp(table) {
	await execute(`DELETE FROM ${table}`);
}

/* ---------------- H5 / 小程序 storage 实现 ---------------- */
const tableKey = (t) => `db_table_${t}`;
const singleKey = (k) => `db_single_${k}`;

function initH5() {
	TABLES.forEach((t) => {
		if (!uni.getStorageSync(tableKey(t))) uni.setStorageSync(tableKey(t), []);
	});
	SINGLE_KEYS.forEach((k) => {
		if (uni.getStorageSync(singleKey(k)) === '') uni.setStorageSync(singleKey(k), null);
	});
	return Promise.resolve();
}

function getAllH5(table) {
	return Promise.resolve(uni.getStorageSync(tableKey(table)) || []);
}

function putH5(table, row) {
	const list = uni.getStorageSync(tableKey(table)) || [];
	const i = list.findIndex((r) => String(r.id) === String(row.id));
	if (i >= 0) list[i] = row;
	else list.push(row);
	uni.setStorageSync(tableKey(table), list);
	return Promise.resolve(row);
}

function deleteH5(table, id) {
	const list = (uni.getStorageSync(tableKey(table)) || []).filter((r) => String(r.id) !== String(id));
	uni.setStorageSync(tableKey(table), list);
	return Promise.resolve();
}

function clearH5(table) {
	uni.setStorageSync(tableKey(table), []);
	return Promise.resolve();
}

/* ---------------- 对外统一 API ---------------- */
export function initStorage() {
	console.log('[storage] init, platform isApp =', isApp);
	return isApp ? initApp() : initH5();
}

export function getAll(table) {
	return isApp ? getAllApp(table) : getAllH5(table);
}

export function getById(table, id) {
	return getAll(table).then((list) => list.find((r) => String(r.id) === String(id)) || null);
}

export function put(table, row) {
	if (row.id === undefined || row.id === null) {
		return Promise.reject(new Error('put 失败：记录缺少 id'));
	}
	return isApp ? putApp(table, row) : putH5(table, row);
}

export function bulkPut(table, rows) {
	return rows.reduce((p, row) => p.then(() => put(table, row)), Promise.resolve());
}

export function remove(table, id) {
	return isApp ? deleteApp(table, id) : deleteH5(table, id);
}

export function clearTable(table) {
	return isApp ? clearApp(table) : clearH5(table);
}

/* 单例对象读写（profile 等） */
export function getSingle(key) {
	if (isApp) {
		return select(`SELECT data FROM app_meta WHERE id = '${key}'`)
			.then((rows) => (rows.length ? JSON.parse(rows[0].data) : null))
			.catch(() => null);
	}
	return Promise.resolve(uni.getStorageSync(singleKey(key)) || null);
}

export function setSingle(key, value) {
	if (isApp) {
		const data = JSON.stringify(value).replace(/'/g, "''");
		return execute(`INSERT OR REPLACE INTO app_meta (id, data) VALUES ('${key}', '${data}')`);
	}
	uni.setStorageSync(singleKey(key), value);
	return Promise.resolve();
}

export { isApp, TABLES, SINGLE_KEYS };
