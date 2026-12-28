/**
 * AI 配图生成服务
 * 通过 imageGenerate 云函数调用智谱 CogView，API Key 只保存在云函数环境变量。
 * 仅微信小程序端可用（与 ai.js / image-search.js 使用同一云环境）。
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
	console.warn('[image-generate] wx.cloud init failed', e);
}
// #endif

export function imageGenerateSupported() {
	return cloudReady;
}

/**
 * 生成一张配图
 * @param {object} options
 * @param {string} [options.prompt] 完整画面描述（优先）
 * @param {string} [options.name] 菜名/运动名（无 prompt 时由云端拼模板）
 * @param {'food'|'sport'} [options.scene]
 * @param {string} [options.size]
 * @returns {Promise<{url:string, provider:string}>}
 */
export function generateImage(options) {
	const opts = options || {};
	// #ifdef MP-WEIXIN
	if (!cloudReady) {
		return Promise.reject(new Error('云开发未就绪，请确认已开通云开发并部署 imageGenerate 云函数。'));
	}
	return wx.cloud
		.callFunction({
			name: 'imageGenerate',
			data: {
				prompt: opts.prompt || '',
				name: opts.name || '',
				scene: opts.scene || 'food',
				size: opts.size || '1024x1024',
			},
		})
		.then((res) => {
			const r = res && res.result;
			if (r && r.ok && r.url) return { url: r.url, provider: r.provider || 'AI' };
			const err = new Error((r && r.error) || 'AI 生成失败，请稍后重试。');
			err.code = r && r.code;
			throw err;
		});
	// #endif

	// #ifndef MP-WEIXIN
	return Promise.reject(new Error('AI 生图需在微信小程序中使用。'));
	// #endif
}
