/**
 * 文件系统封装：图片选择、压缩、持久化与预览
 *
 * App 端：复制临时文件到 _doc/images/，返回可长期使用的本地路径（plus.io）
 * 微信小程序端：压缩后通过 uni.saveFile 保存到本地用户文件目录
 * H5 端：返回原 blob 临时路径（仅用于浏览器调试，刷新后失效）
 *
 * 说明：本地文件不会随结构化数据进入云数据库，换设备/清缓存后可能丢失；
 *      网络图片（http/https）始终直接保存 URL，不受本地清理影响。
 */

const IMAGE_DIR = '_doc/images/';

let isApp = false;
let isMpWeixin = false;
// #ifdef APP-PLUS
isApp = true;
// #endif
// #ifdef MP-WEIXIN
isMpWeixin = true;
// #endif

function genFileName(tempPath) {
	const ext = (tempPath.match(/\.([a-zA-Z0-9]+)(\?|$)/) || [, 'jpg'])[1].toLowerCase();
	return `img_${Date.now()}_${Math.floor(Math.random() * 1e6)}.${ext}`;
}

/** 是否为网络图片地址（无需本地持久化/删除） */
export function isNetworkUrl(p) {
	return /^https?:\/\//i.test(String(p || '').trim());
}

function resolveFS(path) {
	return new Promise((resolve, reject) => {
		plus.io.resolveLocalFileSystemURL(
			path,
			(entry) => resolve(entry),
			(e) => reject(new Error('解析路径失败: ' + JSON.stringify(e)))
		);
	});
}

function ensureDir(root, dirName) {
	return new Promise((resolve, reject) => {
		root.getDirectory(
			dirName,
			{ create: true },
			(dir) => resolve(dir),
			(e) => reject(new Error('创建目录失败: ' + JSON.stringify(e)))
		);
	});
}

async function copyApp(tempPath) {
	const source = await resolveFS(tempPath);
	const doc = await resolveFS('_doc');
	const dir = await ensureDir(doc, 'images');
	const fileName = genFileName(tempPath);
	return new Promise((resolve, reject) => {
		source.copyTo(
			dir,
			fileName,
			(newEntry) => resolve(newEntry.toLocalURL()),
			(e) => reject(new Error('复制文件失败: ' + JSON.stringify(e)))
		);
	});
}

function removeAppFile(path) {
	return resolveFS(path)
		.then(
			(entry) =>
				new Promise((resolve) => {
					entry.remove(() => resolve(), () => resolve());
				})
		)
		.catch(() => undefined);
}

/**
 * 微信小程序：压缩并保存临时图片到本地持久目录。
 * 任何一步失败都回退为原始临时路径，保证选图主流程不被阻断。
 */
function saveWeixinFile(tempPath) {
	return new Promise((resolve) => {
		const doSave = (src) => {
			uni.saveFile({
				tempFilePath: src,
				success: (res) => resolve(res.savedFilePath || tempPath),
				fail: () => resolve(tempPath),
			});
		};
		try {
			uni.compressImage({
				src: tempPath,
				quality: 72,
				success: (res) => doSave((res && res.tempFilePath) || tempPath),
				fail: () => doSave(tempPath),
			});
		} catch (e) {
			doSave(tempPath);
		}
	});
}

/**
 * 保存图片到本地持久化目录
 * @param {string} tempPath chooseImage/拍照返回的临时路径
 * @returns {Promise<string>} 持久化本地路径（失败时回退原路径）
 */
export function saveImageToLocal(tempPath) {
	if (!tempPath) return Promise.resolve(tempPath);
	if (isNetworkUrl(tempPath)) return Promise.resolve(tempPath);
	if (isApp) return copyApp(tempPath);
	if (isMpWeixin) return saveWeixinFile(tempPath);
	// H5：直接返回原路径，仅用于浏览器调试
	return Promise.resolve(tempPath);
}

/**
 * 批量保存
 */
export function saveImagesToLocal(tempPaths = []) {
	return (tempPaths || []).reduce(
		(p, tp) => p.then((acc) => saveImageToLocal(tp).then((path) => acc.concat(path))),
		Promise.resolve([])
	);
}

/**
 * 调起相册/拍照选择，并把所选图片持久化到本地。
 * 用户取消时返回空数组；单张持久化失败不影响其他图片。
 * @param {number} [count=9] 最多选择数量
 * @returns {Promise<string[]>} 持久化后的路径数组
 */
export function chooseLocalImages(count = 9) {
	return new Promise((resolve) => {
		uni.chooseImage({
			count,
			sourceType: ['album', 'camera'],
			success: async (res) => {
				const temps = (res && res.tempFilePaths) || [];
				if (!temps.length) return resolve([]);
				try {
					const saved = await saveImagesToLocal(temps);
					resolve(saved.filter(Boolean));
				} catch (e) {
					resolve(temps);
				}
			},
			fail: () => resolve([]),
		});
	});
}

/**
 * 全屏预览图片，支持本地路径与网络 URL 混合。
 * @param {string[]} urls
 * @param {string|number} [current] 当前图片 URL 或下标
 */
export function previewImages(urls, current) {
	const list = (urls || []).filter(Boolean);
	if (!list.length) return;
	let cur = current;
	if (typeof current === 'number') cur = list[current] || list[0];
	uni.previewImage({ urls: list, current: cur || list[0] });
}

/**
 * 压缩图片并返回压缩后的临时路径（App 端）
 */
export function compress(tempPath, quality = 80) {
	return new Promise((resolve) => {
		if (!isApp) {
			resolve(tempPath);
			return;
		}
		uni.compressImage({
			src: tempPath,
			quality,
			success: (res) => resolve(res.tempFilePath),
			fail: () => resolve(tempPath),
		});
	});
}

/**
 * 删除本地文件。网络 URL 直接跳过；微信端仅对已保存的本地文件生效，
 * 其他路径或删除失败均静默忽略（不影响业务数据删除）。
 */
export function removeLocalFile(path) {
	if (!path || isNetworkUrl(path)) return Promise.resolve();
	if (isApp) return removeAppFile(path);
	if (isMpWeixin) {
		return new Promise((resolve) => {
			uni.removeSavedFile({
				filePath: path,
				complete: () => resolve(),
			});
		});
	}
	return Promise.resolve();
}

export { isApp, isMpWeixin, IMAGE_DIR };
