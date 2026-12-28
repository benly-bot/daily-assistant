/**
 * 图片云存储服务（CloudBase PG 模式桶：life-images）
 *
 * 路径约定（与 cloudbase/sql/002_storage_life_images_rls.sql 对齐）：
 *   life-images/<uid>/<module>/<日期-时间-随机>.<ext>
 *   - 第一段 life-images 是桶名（PG 模式 cloudPath 必须以桶名为前缀）
 *   - 第二段 uid 是 CloudBase 登录 JWT sub，即 RLS 校验的用户目录
 *
 * 记录的 images 数组中可能出现：
 *   - cloud:// 开头的云文件 ID（本服务上传产物，推荐，跨设备/长期有效）
 *   - http(s):// 网络图片（图库 / AI 临时链接 / 用户粘贴链接）
 *   - 本地路径（wxfile、saveFile 持久路径、App _doc 路径，仅本机）
 *
 * 说明：
 *   - 微信 <image> 与 uni.previewImage 可直接使用 cloud fileID；
 *     私有读场景若个别基础库不自动带凭证，可用 getTempFileUrls 换临时 https。
 *   - AI / 网络图片的服务端转存（imagePersist 云函数）在后续接入，
 *     当前远程 URL 原样保存。
 */
import { CLOUD_ENV_ID } from './cloud-config.js';
import { ensureLogin, getCurrentUid } from './cloud-auth.js';

export const STORAGE_BUCKET = 'life-images';

let cloudReady = false;
// #ifdef MP-WEIXIN
try {
	if (typeof wx !== 'undefined' && wx.cloud && CLOUD_ENV_ID) {
		wx.cloud.init({ env: CLOUD_ENV_ID, traceUser: true });
		cloudReady = true;
	}
} catch (e) {
	console.warn('[image-storage] wx.cloud init failed', e);
}
// #endif

// 当前登录 uid 内存缓存（仅本运行周期）
let uidCache = '';

// fileID -> { url, expireAt } 临时链接缓存，避免列表反复换链
const tempUrlCache = new Map();
const TEMP_URL_TTL_MS = 50 * 60 * 1000;

/** 是否为云存储文件 ID */
export function isCloudFileId(value) {
	return /^cloud:\/\//i.test(String(value || '').trim());
}

/** 是否为 http(s) 网络地址 */
function isHttpUrl(value) {
	return /^https?:\/\//i.test(String(value || '').trim());
}

function extOf(path) {
	const clean = String(path || '').split('?')[0].split('#')[0];
	const m = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
	let ext = m ? m[1].toLowerCase() : 'jpg';
	if (ext === 'jpeg') ext = 'jpg';
	if (['jpg', 'png', 'webp', 'gif'].indexOf(ext) === -1) ext = 'jpg';
	return ext;
}

function normalizeModule(module) {
	return ['food', 'sport', 'common'].indexOf(module) >= 0 ? module : 'common';
}

async function resolveUid() {
	if (uidCache) return uidCache;
	let uid = await getCurrentUid();
	if (!uid) {
		const login = await ensureLogin();
		uid = login && login.uid;
	}
	if (!uid) throw new Error('未获取到登录用户标识，无法上传到个人目录');
	uidCache = String(uid);
	return uidCache;
}

/** 仅供测试/预演：生成桶内对象路径（cloudPath，含桶名前缀） */
export function buildCloudPath(uid, module, localPath) {
	const mod = normalizeModule(module);
	const d = new Date();
	const ymd =
		`${d.getFullYear()}` +
		`${String(d.getMonth() + 1).padStart(2, '0')}` +
		`${String(d.getDate()).padStart(2, '0')}`;
	const rand = Math.random().toString(36).slice(2, 8);
	return `${STORAGE_BUCKET}/${uid}/${mod}/${ymd}-${Date.now()}-${rand}.${extOf(localPath)}`;
}

/**
 * 上传单张本地图片到云存储。
 * 已经是 cloud fileID 或网络 URL 时原样返回，不重复上传。
 * 非微信小程序端直接返回原路径（H5/App 调试）。
 *
 * @param {string} localPath chooseImage / saveFile 得到的本地路径
 * @param {'food'|'sport'|'common'} [module]
 * @returns {Promise<string>} fileID 或原始可显示地址
 */
export async function uploadLocalImage(localPath, module = 'common') {
	const value = String(localPath || '').trim();
	if (!value) return value;
	if (isCloudFileId(value) || isHttpUrl(value)) return value;

	// #ifdef MP-WEIXIN
	if (!cloudReady) throw new Error('云存储未初始化（wx.cloud 不可用）');
	const uid = await resolveUid();
	const cloudPath = buildCloudPath(uid, module, value);
	const res = await wx.cloud.uploadFile({ cloudPath, filePath: value });
	if (res && res.fileID) return res.fileID;
	throw new Error('上传成功但未返回 fileID');
	// #endif

	// #ifndef MP-WEIXIN
	return value;
	// #endif
}

/**
 * 顺序上传多张图片；单张失败不影响其他图片，失败项降级保留原本地路径。
 * @param {string[]} paths
 * @param {'food'|'sport'|'common'} [module]
 * @param {(done:number,total:number)=>void} [onProgress]
 * @returns {Promise<string[]>}
 */
export async function uploadLocalImages(paths, module = 'common', onProgress) {
	const list = Array.isArray(paths) ? paths.filter(Boolean) : [];
	const result = [];
	for (let i = 0; i < list.length; i += 1) {
		try {
			// eslint-disable-next-line no-await-in-loop
			const uploaded = await uploadLocalImage(list[i], module);
			result.push(uploaded);
		} catch (e) {
			console.warn('[image-storage] upload failed, fallback to local path', e);
			result.push(list[i]);
		}
		if (typeof onProgress === 'function') onProgress(i + 1, list.length);
	}
	return result;
}

/**
 * 把远程图片（AI 临时 URL 等）通过 imagePersist 云函数转存到自己的桶目录。
 * 已是 fileID / 非小程序端时原样返回；转存失败时抛出异常，由调用方降级保存原 URL。
 *
 * @param {string} remoteUrl
 * @param {'food'|'sport'|'common'} [module]
 * @returns {Promise<string>} 转存后的 fileID（失败抛错）
 */
export async function persistRemoteImage(remoteUrl, module = 'common') {
	const value = String(remoteUrl || '').trim();
	if (!value) throw new Error('缺少待转存的图片地址');
	if (isCloudFileId(value)) return value;

	// #ifdef MP-WEIXIN
	if (!cloudReady) throw new Error('云存储未初始化（wx.cloud 不可用）');
	const uid = await resolveUid();
	const res = await wx.cloud.callFunction({
		name: 'imagePersist',
		data: { url: value, uid, module: normalizeModule(module) },
	});
	const r = res && res.result;
	if (r && r.ok && r.fileID) return r.fileID;
	const err = new Error((r && r.error) || '云端转存失败');
	err.code = r && r.code;
	throw err;
	// #endif

	// #ifndef MP-WEIXIN
	return value;
	// #endif
}

/**
 * 批量把 cloud fileID 换成临时 https 链接（带内存缓存）。
 * 非 fileID 的输入不会出现在返回 map 中。
 * @param {string[]} fileIds
 * @returns {Promise<Record<string,string>>} fileID -> tempURL
 */
export async function getTempFileUrls(fileIds) {
	const ids = (fileIds || []).filter(isCloudFileId);
	const unique = Array.from(new Set(ids));
	const map = {};
	if (!unique.length) return map;

	// #ifdef MP-WEIXIN
	if (!cloudReady) return map;
	const now = Date.now();
	const missing = [];
	unique.forEach((id) => {
		const cached = tempUrlCache.get(id);
		if (cached && cached.expireAt > now) {
			map[id] = cached.url;
		} else {
			missing.push(id);
		}
	});

	for (let i = 0; i < missing.length; i += 50) {
		const batch = missing.slice(i, i + 50);
		try {
			// eslint-disable-next-line no-await-in-loop
			const res = await wx.cloud.getTempFileURL({ fileList: batch });
			const fileList = (res && res.fileList) || [];
			fileList.forEach((item) => {
				if (item && item.fileID && item.tempFileURL) {
					map[item.fileID] = item.tempFileURL;
					tempUrlCache.set(item.fileID, {
						url: item.tempFileURL,
						expireAt: now + TEMP_URL_TTL_MS,
					});
				}
			});
		} catch (e) {
			console.warn('[image-storage] getTempFileURL failed', e);
		}
	}
	// #endif

	return map;
}

/**
 * 把图片数组中的 cloud fileID 解析为可显示的临时 URL；
 * 本地路径、http 链接及解析失败的 fileID 原样返回（<image> 本身也支持 fileID）。
 * @param {string[]} values
 * @returns {Promise<string[]>}
 */
export async function resolveDisplayUrls(values) {
	const arr = Array.isArray(values) ? values : [];
	const map = await getTempFileUrls(arr);
	return arr.map((v) => {
		const s = String(v || '');
		if (isCloudFileId(s) && map[s]) return map[s];
		return s;
	});
}
