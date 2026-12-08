/**
 * 文件系统封装：图片持久化到应用私有目录
 * App 端：复制临时文件到 _doc/images/，返回可长期使用的本地路径
 * H5 端：返回原临时路径（blob URL，仅用于调试，刷新后失效）
 */

const IMAGE_DIR = '_doc/images/';

let isApp = false;
// #ifdef APP-PLUS
isApp = true;
// #endif

function genFileName(tempPath) {
	const ext = (tempPath.match(/\.([a-zA-Z0-9]+)(\?|$)/) || [, 'jpg'])[1].toLowerCase();
	return `img_${Date.now()}_${Math.floor(Math.random() * 1e6)}.${ext}`;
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

/**
 * 保存图片到本地持久化目录
 * @param {string} tempPath chooseImage/拍照返回的临时路径
 * @returns {Promise<string>} 持久化本地路径
 */
export function saveImageToLocal(tempPath) {
	if (!isApp) {
		// H5：直接返回原路径，仅用于浏览器调试
		return Promise.resolve(tempPath);
	}
	return copyApp(tempPath);
}

/**
 * 批量保存
 */
export function saveImagesToLocal(tempPaths = []) {
	return tempPaths.reduce(
		(p, tp) => p.then((acc) => saveImageToLocal(tp).then((path) => acc.concat(path))),
		Promise.resolve([])
	);
}

/**
 * 压缩图片并返回压缩后的临时路径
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
 * 删除本地文件
 */
export function removeLocalFile(path) {
	if (!isApp || !path) return Promise.resolve();
	return resolveFS(path)
		.then(
			(entry) =>
				new Promise((resolve) => {
					entry.remove(() => resolve(), () => resolve());
				})
		)
		.catch(() => undefined);
}

export { isApp, IMAGE_DIR };
