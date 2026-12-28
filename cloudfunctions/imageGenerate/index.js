/**
 * 生活库 AI 配图生成云函数（服务端代理，Key 不进小程序包）
 *
 * 支持三家国内通道，按环境变量自动选择，也可用 IMAGE_PROVIDER 强制：
 *
 *   1) MiniMax image-01（约 0.025 元/张，便宜稳定，默认优先）
 *        MINIMAX_API_KEY   必填
 *        MINIMAX_MODEL     选填，默认 image-01
 *
 *   2) 硅基流动 SiliconFlow 可图 Kolors（当前模型免费，低频个人可用；URL 仅约 1 小时有效）
 *        SILICONFLOW_API_KEY 必填
 *        SILICONFLOW_MODEL   选填，默认 Kwai-Kolors/Kolors
 *
 *   3) 智谱 CogView-4（约 0.06 元/张，中文/美食质感更好）
 *        ZHIPU_API_KEY    必填
 *        ZHIPU_MODEL      选填，默认 cogview-4-250304
 *
 *   IMAGE_PROVIDER  选填，minimax | siliconflow | zhipu；不填则按已配置 Key 自动选择
 *
 * 入参：{ prompt?: string, name?: string, scene?: 'food'|'sport', size?: string }
 * 返回：{ ok: true, url, provider } 或 { ok:false, code, error }
 *
 * 注意：
 * - 生图通常需要 5~15 秒，请在云开发控制台把本函数超时调到 30 秒。
 * - 各家返回的多为临时 URL（硅基流动约 1 小时、MiniMax/智谱数小时至 30 天不等），
 *   长期保存需后续在云函数内下载并转存到微信云存储。
 * - 国内通道默认会带“AI 生成”标识，建议保留以满足内容标识与小程序审核要求。
 */

const https = require('https');

const REQ_TIMEOUT_MS = 25000;
const DEFAULT_SIZE = '1024x1024';

function buildPromptByName(name, scene) {
	const n = String(name || '').trim();
	if (scene === 'sport') {
		const subject = n ? `「${n}」` : '健身运动';
		return (
			`${subject}健身运动动作示范，人物姿态标准、结构自然，` +
			'明亮简洁的运动场景，健康积极的氛围，高清写实风格，构图居中，无文字无水印'
		);
	}
	const dish = n ? `一道名为「${n}」的菜品` : '一道家常美食';
	return (
		`${dish}，美食摄影，色泽诱人，新鲜食材，自然柔和光线，浅景深，` +
		'高清细节，盛放在合适餐具中，画面干净有食欲，无文字无水印'
	);
}

function requestJson(method, url, headers, payload) {
	return new Promise((resolve, reject) => {
		const body = payload ? JSON.stringify(payload) : '';
		const u = new URL(url);
		const req = https.request(
			{
				hostname: u.hostname,
				path: u.pathname + u.search,
				method,
				headers: Object.assign(
					{
						'Content-Type': 'application/json',
					},
					body ? { 'Content-Length': Buffer.byteLength(body) } : {},
					headers || {}
				),
			},
			(res) => {
				let raw = '';
				res.on('data', (c) => (raw += c));
				res.on('end', () => {
					let json = null;
					try {
						json = raw ? JSON.parse(raw) : {};
					} catch (e) {
						return reject(new Error(`服务返回异常（HTTP ${res.statusCode}）：${raw.slice(0, 200)}`));
					}
					if (res.statusCode >= 200 && res.statusCode < 300) {
						resolve(json);
					} else {
						const msg =
							(json && (json.message || (json.error && (json.error.message || json.error.code)))) ||
							`HTTP ${res.statusCode}`;
						const err = new Error(msg);
						err.providerCode = json && (json.code || (json.error && json.error.code));
						reject(err);
					}
				});
			}
		);
		req.on('error', reject);
		req.setTimeout(REQ_TIMEOUT_MS, () => req.destroy(new Error('生图请求超时，请稍后重试')));
		if (body) req.write(body);
		req.end();
	});
}

function aspectRatioOf(size) {
	// 前端目前统一传方图；保留按宽高比映射，缺省 1:1。
	const m = /^(\d+)x(\d+)$/.exec(String(size || ''));
	if (!m) return '1:1';
	const w = Number(m[1]);
	const h = Number(m[2]);
	if (w === h) return '1:1';
	if (w / h >= 1.6) return '16:9';
	if (w > h) return '4:3';
	if (h / w >= 1.6) return '9:16';
	return '3:4';
}

async function generateMinimax(prompt, size) {
	const key = process.env.MINIMAX_API_KEY;
	if (!key) {
		const e = new Error('未配置 MINIMAX_API_KEY');
		e.code = 'NO_KEY';
		throw e;
	}
	const model = process.env.MINIMAX_MODEL || 'image-01';
	const data = await requestJson(
		'POST',
		'https://api.minimaxi.com/v1/image_generation',
		{ Authorization: `Bearer ${key}` },
		{
			model,
			prompt,
			aspect_ratio: aspectRatioOf(size),
			response_format: 'url',
			n: 1,
		}
	);
	const status = data && data.base_resp && data.base_resp.status_code;
	if (status !== 0 && status !== undefined) {
		const e = new Error((data.base_resp && data.base_resp.status_msg) || 'MiniMax 生成失败');
		e.providerCode = String(status);
		throw e;
	}
	const url = data && data.data && Array.isArray(data.data.image_urls) && data.data.image_urls[0];
	if (!url) throw new Error('MiniMax 未返回图片地址，可能是内容未通过审核，请调整描述后重试。');
	return { url, provider: 'MiniMax image-01' };
}

async function generateSiliconFlow(prompt, size) {
	const key = process.env.SILICONFLOW_API_KEY;
	if (!key) {
		const e = new Error('未配置 SILICONFLOW_API_KEY');
		e.code = 'NO_KEY';
		throw e;
	}
	const model = process.env.SILICONFLOW_MODEL || 'Kwai-Kolors/Kolors';
	const data = await requestJson(
		'POST',
		'https://api.siliconflow.cn/v1/images/generations',
		{ Authorization: `Bearer ${key}` },
		{
			model,
			prompt,
			image_size: size || DEFAULT_SIZE,
		}
	);
	const url = data && Array.isArray(data.images) && data.images[0] && data.images[0].url;
	if (!url) {
		throw new Error((data && data.message) || '硅基流动未返回图片，请调整描述或稍后重试。');
	}
	return { url, provider: 'SiliconFlow Kolors' };
}

async function generateZhipu(prompt, size) {
	const key = process.env.ZHIPU_API_KEY;
	if (!key) {
		const e = new Error('未配置 ZHIPU_API_KEY');
		e.code = 'NO_KEY';
		throw e;
	}
	const model = process.env.ZHIPU_MODEL || 'cogview-4-250304';
	const allowed = new Set([
		'1024x1024',
		'768x1344',
		'864x1152',
		'1344x768',
		'1152x864',
		'1440x720',
		'720x1440',
	]);
	const data = await requestJson(
		'POST',
		'https://open.bigmodel.cn/api/paas/v4/images/generations',
		{ Authorization: `Bearer ${key}` },
		{ model, prompt, size: allowed.has(size) ? size : DEFAULT_SIZE }
	);
	const url = data && Array.isArray(data.data) && data.data[0] && data.data[0].url;
	if (!url) {
		throw new Error((data && data.error && data.error.message) || '智谱未返回图片，请调整描述后重试。');
	}
	return { url, provider: 'CogView-4' };
}

function pickProvider() {
	const forced = String(process.env.IMAGE_PROVIDER || '').trim().toLowerCase();
	if (forced === 'minimax' || forced === 'siliconflow' || forced === 'zhipu') return forced;
	// 默认优先便宜稳定的 MiniMax，其次免费的硅基流动，最后智谱。
	if (process.env.MINIMAX_API_KEY) return 'minimax';
	if (process.env.SILICONFLOW_API_KEY) return 'siliconflow';
	if (process.env.ZHIPU_API_KEY) return 'zhipu';
	return 'none';
}

exports.main = async (event = {}) => {
	let prompt = String(event.prompt || '').trim();
	if (!prompt) prompt = buildPromptByName(event.name, event.scene);
	if (!prompt) return { ok: false, code: 'NO_PROMPT', error: '请输入想要生成的画面描述。' };
	if (prompt.length > 1500) prompt = prompt.slice(0, 1500);

	const size = String(event.size || DEFAULT_SIZE);
	const provider = pickProvider();

	if (provider === 'none') {
		return {
			ok: false,
			code: 'NO_KEY',
			error:
				'AI 生图未配置 Key。请在云开发控制台为 imageGenerate 配置以下任一环境变量：' +
				'MINIMAX_API_KEY（约0.025元/张）、SILICONFLOW_API_KEY（Kolors 免费）或 ZHIPU_API_KEY。',
		};
	}

	try {
		const result =
			provider === 'minimax'
				? await generateMinimax(prompt, size)
				: provider === 'siliconflow'
					? await generateSiliconFlow(prompt, size)
					: await generateZhipu(prompt, size);
		return { ok: true, provider: result.provider, url: result.url };
	} catch (e) {
		console.error('[imageGenerate] failed', provider, e);
		return {
			ok: false,
			code: e.code || e.providerCode || 'GENERATE_FAILED',
			provider,
			error: e.message || 'AI 生成失败，请稍后重试。',
		};
	}
};
