/**
 * 联网配图搜索服务
 * 通过 imageSearch 云函数代理访问 Pixabay/Pexels，图库 Key 只保存在云函数环境变量。
 * 仅微信小程序端可用（与 ai.js 使用同一云环境）。
 */

const CLOUD_ENV_ID = 'daily-d1ghkhqgi5fef5032';

let cloudReady = false;
// #ifdef MP-WEIXIN
try {
	if (typeof wx !== 'undefined' && wx.cloud) {
		wx.cloud.init({ env: CLOUD_ENV_ID, traceUser: true });
		cloudReady = true;
	}
} catch (e) {
	console.warn('[image-search] wx.cloud init failed', e);
}
// #endif

export function imageSearchSupported() {
	return cloudReady;
}

/**
 * 搜索正版图库图片
 * @param {object} options
 * @param {string} options.query 关键词（美食/运动名，中文优先走 Pixabay）
 * @param {number} [options.page=1]
 * @param {number} [options.perPage=30]
 * @returns {Promise<{provider:string,page:number,hasMore:boolean,images:Array}>}
 */
export function searchOnlineImages(options) {
	const opts = options || {};
	// #ifdef MP-WEIXIN
	if (!cloudReady) {
		return Promise.reject(new Error('云开发未就绪，请确认已开通云开发并部署 imageSearch 云函数。'));
	}
	return wx.cloud
		.callFunction({
			name: 'imageSearch',
			data: {
				action: 'search',
				query: String(opts.query || '').trim(),
				page: opts.page || 1,
				perPage: opts.perPage || 30,
			},
		})
		.then((res) => {
			const r = res && res.result;
			if (r && r.ok) return r;
			const err = new Error((r && r.error) || '图片搜索失败，请稍后重试。');
			err.code = r && r.code;
			throw err;
		});
	// #endif

	// #ifndef MP-WEIXIN
	return Promise.reject(new Error('联网搜图需在微信小程序中使用。'));
	// #endif
}
