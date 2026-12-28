/**
 * 远程图片转存云函数（CloudBase PG 模式存储）
 *
 * 用途：把 AI 生图（MiniMax / 硅基 / 智谱返回的临时 URL）等远程图片
 *      下载后转存到 life-images 桶，避免临时链接过期（硅基约 1 小时）。
 *
 * 部署：
 *   1) 本函数依赖 wx-server-sdk@5.0.1-beta.1（起兼容 PG 存储桶模式），
 *      在微信开发者工具中「上传并部署：云端安装依赖」。
 *   2) 云函数超时建议在控制台调到 30 秒（下载 + 上传）。
 *
 * 入参：{ url: string, uid: string, module?: 'food'|'sport'|'common' }
 *   - uid 由前端登录态 ensureLogin() 得到，用作对象路径第一级目录，
 *     与 life-images 的 RLS（foldername(name)[1] = auth.uid()）对齐。
 *   - 云函数为管理端身份，绕过 RLS 写入；对象不记录 C 端 owner_id，
 *     因此读取鉴权依赖“路径首段 = 用户 sub”的 SELECT 策略。
 *
 * 返回：{ ok:true, fileID, cloudPath } 或 { ok:false, code, error }
 * 失败时前端应降级直接保存原始 URL，不阻断用户操作。
 */

const https = require('https');
const http = require('http');
const { URL } = require('url');

const STORAGE_BUCKET = 'life-images';
const MAX_BYTES = 10 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 3;

function isValidUid(uid) {
	return /^[A-Za-z0-9_-]{1,64}$/.test(String(uid || ''));
}

function normalizeModule(module) {
	return ['food', 'sport', 'common'].indexOf(module) >= 0 ? module : 'common';
}

function pickExt(contentType, pathname) {
	const ct = String(contentType || '').toLowerCase();
	if (ct.indexOf('png') !== -1) return 'png';
	if (ct.indexOf('webp') !== -1) return 'webp';
	if (ct.indexOf('gif') !== -1) return 'gif';
	if (ct.indexOf('jpeg') !== -1 || ct.indexOf('jpg') !== -1) return 'jpg';
	const m = String(pathname || '').match(/\.(jpe?g|png|webp|gif)(?:$|[?#])/i);
	if (m) return m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
	return 'jpg';
}

/**
 * 下载远程图片为 Buffer，跟随有限重定向，限制类型与大小。
 * @returns {Promise<{buffer:Buffer, contentType:string, finalUrl:string}>}
 */
function downloadImage(target, redirects) {
	const depth = redirects || 0;
	return new Promise((resolve, reject) => {
		let u;
		try {
			u = new URL(target);
		} catch (e) {
			const err = new Error('BAD_URL');
			err.code = 'BAD_URL';
			return reject(err);
		}
		if (u.protocol !== 'https:' && u.protocol !== 'http:') {
			const err = new Error('BAD_URL');
			err.code = 'BAD_URL';
			return reject(err);
		}

		const lib = u.protocol === 'http:' ? http : https;
		const req = lib.get(
			u,
			{
				headers: {
					'User-Agent': 'daily-assistant-image-persist/1.0',
					Accept: 'image/*,*/*;q=0.8',
				},
			},
			(res) => {
				const status = res.statusCode || 0;

				if ([301, 302, 303, 307, 308].indexOf(status) !== -1 && res.headers.location) {
					res.resume();
					if (depth >= MAX_REDIRECTS) {
						const err = new Error('TOO_MANY_REDIRECTS');
						err.code = 'DOWNLOAD_FAILED';
						return reject(err);
					}
					const next = new URL(res.headers.location, u).toString();
					return resolve(downloadImage(next, depth + 1));
				}

				if (status !== 200) {
					res.resume();
					const err = new Error(`DOWNLOAD_HTTP_${status}`);
					err.code = 'DOWNLOAD_FAILED';
					return reject(err);
				}

				const contentType = String(res.headers['content-type'] || '').toLowerCase();
				const looksImage =
					contentType.indexOf('image') !== -1 ||
					/\.(jpe?g|png|webp|gif)(?:$|[?#])/i.test(u.pathname);
				if (!looksImage) {
					res.resume();
					const err = new Error('NOT_IMAGE');
					err.code = 'NOT_IMAGE';
					return reject(err);
				}

				const declaredLen = Number(res.headers['content-length'] || 0);
				if (declaredLen && declaredLen > MAX_BYTES) {
					res.resume();
					const err = new Error('TOO_LARGE');
					err.code = 'TOO_LARGE';
					return reject(err);
				}

				const chunks = [];
				let size = 0;
				let aborted = false;

				res.on('data', (chunk) => {
					if (aborted) return;
					size += chunk.length;
					if (size > MAX_BYTES) {
						aborted = true;
						req.destroy();
						const err = new Error('TOO_LARGE');
						err.code = 'TOO_LARGE';
						reject(err);
						return;
					}
					chunks.push(chunk);
				});
				res.on('end', () => {
					if (aborted) return;
					resolve({
						buffer: Buffer.concat(chunks),
						contentType,
						finalUrl: u.toString(),
					});
				});
				res.on('error', (e) => {
					if (aborted) return;
					const err = new Error(e.message || 'DOWNLOAD_FAILED');
					err.code = 'DOWNLOAD_FAILED';
					reject(err);
				});
			}
		);

		req.on('error', (e) => {
			const err = new Error(e.message || 'DOWNLOAD_FAILED');
			err.code = 'DOWNLOAD_FAILED';
			reject(err);
		});
		req.setTimeout(DOWNLOAD_TIMEOUT_MS, () => {
			req.destroy(new Error('DOWNLOAD_TIMEOUT'));
		});
	});
}

exports.main = async (event = {}) => {
	const remoteUrl = String(event.url || '').trim();
	const uid = String(event.uid || '').trim();
	const module = normalizeModule(event.module);

	if (!/^https?:\/\//i.test(remoteUrl)) {
		return { ok: false, code: 'BAD_URL', error: '图片地址无效（仅支持 http/https）。' };
	}
	if (!isValidUid(uid)) {
		return { ok: false, code: 'BAD_UID', error: '用户标识无效，拒绝写入。' };
	}

	let cloud;
	try {
		// eslint-disable-next-line global-require
		cloud = require('wx-server-sdk');
		cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
	} catch (e) {
		return {
			ok: false,
			code: 'SDK_MISSING',
			error: '云函数缺少 wx-server-sdk 依赖，请在部署时选择「云端安装依赖」。',
		};
	}

	let file;
	try {
		file = await downloadImage(remoteUrl, 0);
	} catch (e) {
		return {
			ok: false,
			code: e.code || 'DOWNLOAD_FAILED',
			error: `下载远程图片失败：${e.message || e}`,
		};
	}

	const ext = pickExt(file.contentType, file.finalUrl);
	const now = Date.now();
	const rand = Math.random().toString(36).slice(2, 8);
	// PG 模式 cloudPath 第一段必须是桶名；桶内路径首段为 uid，供 RLS 鉴权。
	const cloudPath = `${STORAGE_BUCKET}/${uid}/${module}/${now}-${rand}.${ext}`;

	try {
		const up = await cloud.uploadFile({
			cloudPath,
			fileContent: file.buffer,
		});
		if (!up || !up.fileID) {
			return { ok: false, code: 'UPLOAD_FAILED', error: '上传完成但未返回 fileID。' };
		}
		return { ok: true, fileID: up.fileID, cloudPath };
	} catch (e) {
		return {
			ok: false,
			code: 'UPLOAD_FAILED',
			error: `转存到云存储失败：${(e && e.message) || e}`,
		};
	}
};
