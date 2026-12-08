/**
 * 网络请求统一封装（基于 uni.request）
 * 统一 baseURL、超时、header、错误处理；支持静默模式（不弹错误提示）
 */

const DEFAULT_TIMEOUT = 10000;

// 全局基础配置，可在应用启动时通过 setBaseConfig 修改
// 注意：默认不强制 Content-Type，避免 GET 请求触发 CORS 预检
const config = {
	baseURL: '',
	header: {},
};

export function setBaseConfig(options = {}) {
	Object.assign(config, options);
}

/**
 * 发起请求
 * @param {Object} options
 * @param {string} options.url 接口地址（完整 url 或相对 baseURL 的路径）
 * @param {string} [options.method] GET/POST/PUT/DELETE
 * @param {Object} [options.data] 请求参数
 * @param {Object} [options.header] 额外请求头
 * @param {number} [options.timeout] 超时毫秒
 * @param {boolean} [options.silent] 静默模式，失败不弹 toast
 */
export function request(options = {}) {
	const {
		url,
		method = 'GET',
		data = {},
		header = {},
		timeout = DEFAULT_TIMEOUT,
		silent = false,
	} = options;

	const fullURL = /^https?:\/\//.test(url) ? url : config.baseURL + url;
	const upperMethod = method.toUpperCase();
	// 写请求（POST/PUT 等）且带数据时，默认 JSON 头；GET 不带头以保持简单请求
	const defaultHeader = {};
	const hasData = data && !(Array.isArray(data) ? data.length === 0 : Object.keys(data).length === 0);
	if (upperMethod !== 'GET' && hasData) {
		defaultHeader['Content-Type'] = 'application/json';
	}
	const finalHeader = Object.assign({}, config.header, defaultHeader, header);

	return new Promise((resolve, reject) => {
		uni.request({
			url: fullURL,
			method: upperMethod,
			data,
			header: finalHeader,
			timeout,
			success: (res) => {
				if (res.statusCode >= 200 && res.statusCode < 300) {
					resolve(res.data);
				} else {
					const err = new Error(`请求失败，状态码 ${res.statusCode}`);
					err.statusCode = res.statusCode;
					err.data = res.data;
					if (!silent) showError(err.message);
					reject(err);
				}
			},
			fail: (err) => {
				const error = new Error(networkMessage(err));
				if (!silent) showError(error.message);
				reject(error);
			},
		});
	});
}

function networkMessage(err) {
	const msg = (err && err.errMsg) || '';
	if (msg.indexOf('timeout') >= 0) return '请求超时，请检查网络后重试';
	if (msg.indexOf('fail') >= 0) return '网络连接失败，请检查网络设置';
	return '网络异常，请稍后重试';
}

function showError(title) {
	uni.showToast({ title, icon: 'none', duration: 1800 });
}

// 便捷方法
export const get = (url, data, options = {}) => request(Object.assign({ url, data, method: 'GET' }, options));
export const post = (url, data, options = {}) => request(Object.assign({ url, data, method: 'POST' }, options));

export default {
	request,
	get,
	post,
	setBaseConfig,
};
