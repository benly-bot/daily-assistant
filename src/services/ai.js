/**
 * AI 生成服务
 * 小程序端通过微信云函数 aiGenerate 中转 DeepSeek：
 *  - API Key 只保存在云函数环境变量 DEEPSEEK_API_KEY，不进入小程序包
 *  - 云函数服务端请求不受小程序 request 合法域名限制
 * 其他端（H5/App）暂不支持云函数调用，给出明确提示
 */

// 微信云开发环境 ID（云开发控制台 -> 环境设置）
const CLOUD_ENV_ID = 'daily-d1ghkhqgi5fef5032';

let cloudReady = false;
// #ifdef MP-WEIXIN
try {
	if (typeof wx !== 'undefined' && wx.cloud) {
		if (CLOUD_ENV_ID) {
			wx.cloud.init({ env: CLOUD_ENV_ID, traceUser: true });
		} else {
			wx.cloud.init({ traceUser: true });
		}
		cloudReady = true;
	}
} catch (e) {
	console.warn('[ai] wx.cloud init failed', e);
}
// #endif

export function aiSupported() {
	return cloudReady;
}

/**
 * 调用云函数生成结构化内容
 * @param {'recipe'|'exercise'} kind
 * @param {string} keyword 菜名 / 运动名
 * @returns {Promise<object>} 与编辑页表单对齐的对象
 */
export function generateLifeContent(kind, keyword) {
	// #ifdef MP-WEIXIN
	if (!cloudReady) {
		return Promise.reject(new Error('云开发未就绪，请先在微信开发者工具中开通云开发并部署 aiGenerate 云函数'));
	}
	return wx.cloud
		.callFunction({
			name: 'aiGenerate',
			data: { kind, keyword: String(keyword || '').trim() },
		})
		.then((res) => {
			const r = res && res.result;
			if (r && r.ok) return r.data;
			throw new Error((r && r.error) || 'AI 生成失败，请稍后重试');
		});
	// #endif

	// #ifndef MP-WEIXIN
	return Promise.reject(new Error('AI 生成需在微信小程序中使用（通过云函数安全调用）'));
	// #endif
}

/* AI 草稿：生成结果先暂存，跳转编辑页让用户核对后再入库 */
const DRAFT_KEY = 'ai_draft_life_v2';

export function saveDraft(kind, data) {
	uni.setStorageSync(DRAFT_KEY, { kind, data, at: Date.now() });
}

export function takeDraft(kind) {
	const d = uni.getStorageSync(DRAFT_KEY);
	if (d && d.kind === kind) {
		uni.removeStorageSync(DRAFT_KEY);
		return d.data;
	}
	return null;
}
