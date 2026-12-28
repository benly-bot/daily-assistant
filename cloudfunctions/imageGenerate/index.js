/**
 * 生活库 AI 配图生成云函数（服务端代理，Key 不进小程序包）
 *
 * 默认接入智谱 CogView-4（约 0.06 元/张，中文/美食场景表现好）。
 * 环境变量：
 *   ZHIPU_API_KEY   必填，智谱开放平台 API Key
 *   ZHIPU_MODEL     选填，默认 cogview-4-250304
 *
 * 入参：{ prompt?: string, name?: string, scene?: 'food'|'sport', size?: string }
 * 返回：{ ok: true, url, provider } 或 { ok:false, code, error }
 *
 * 注意：生图通常需要 5~15 秒，请在云开发控制台把本函数超时时间调到 30 秒
 * （函数配置 timeout 仅为声明，免费体验版若不允许调大，需以控制台实际为准）。
 * 生成结果为厂商临时 URL（智谱约 30 天有效），长期保存需后续转存云存储。
 */

const https = require('https');

const REQ_TIMEOUT_MS = 25000;
const DEFAULT_MODEL = 'cogview-4-250304';
const ENDPOINT = 'https://open.bigmodel.cn/api/paas/v4/images/generations';
const ALLOWED_SIZES = new Set([
	'1024x1024',
	'768x1344',
	'864x1152',
	'1344x768',
	'1152x864',
	'1440x720',
	'720x1440',
]);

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

function postJson(url, headers, payload) {
	return new Promise((resolve, reject) => {
		const body = JSON.stringify(payload);
		const u = new URL(url);
		const req = https.request(
			{
				hostname: u.hostname,
				path: u.pathname + u.search,
				method: 'POST',
				headers: Object.assign(
					{
						'Content-Type': 'application/json',
						'Content-Length': Buffer.byteLength(body),
					},
					headers
				),
			},
			(res) => {
				let raw = '';
				res.on('data', (c) => (raw += c));
				res.on('end', () => {
					let json = null;
					try {
						json = JSON.parse(raw);
					} catch (e) {
						return reject(new Error(`生图服务返回异常（HTTP ${res.statusCode}）：${raw.slice(0, 200)}`));
					}
					if (res.statusCode >= 200 && res.statusCode < 300) {
						resolve(json);
					} else {
						const msg =
							(json && json.error && (json.error.message || json.error.code)) ||
							`HTTP ${res.statusCode}`;
						const err = new Error(msg);
						err.providerCode = json && json.error && json.error.code;
						reject(err);
					}
				});
			}
		);
		req.on('error', reject);
		req.setTimeout(REQ_TIMEOUT_MS, () => req.destroy(new Error('生图请求超时，请稍后重试')));
		req.write(body);
		req.end();
	});
}

exports.main = async (event = {}) => {
	const apiKey = process.env.ZHIPU_API_KEY;
	if (!apiKey) {
		return {
			ok: false,
			code: 'NO_KEY',
			error:
				'AI 生图未配置 Key。请在云开发控制台为 imageGenerate 云函数配置 ZHIPU_API_KEY 环境变量（智谱开放平台）。',
		};
	}

	let prompt = String(event.prompt || '').trim();
	if (!prompt) {
		prompt = buildPromptByName(event.name, event.scene);
	}
	if (!prompt) {
		return { ok: false, code: 'NO_PROMPT', error: '请输入想要生成的画面描述。' };
	}
	if (prompt.length > 800) prompt = prompt.slice(0, 800);

	const size = ALLOWED_SIZES.has(event.size) ? event.size : '1024x1024';
	const model = process.env.ZHIPU_MODEL || DEFAULT_MODEL;

	try {
		const data = await postJson(
			ENDPOINT,
			{ Authorization: `Bearer ${apiKey}` },
			{ model, prompt, size }
		);
		const url = data && Array.isArray(data.data) && data.data[0] && data.data[0].url;
		if (!url) {
			return {
				ok: false,
				code: 'EMPTY_RESULT',
				error:
					(data && data.error && data.error.message) ||
					'生图服务未返回图片，可能是内容未通过审核，请调整描述后重试。',
			};
		}
		return { ok: true, provider: 'CogView-4', url };
	} catch (e) {
		console.error('[imageGenerate] failed', e);
		return {
			ok: false,
			code: e.providerCode || 'GENERATE_FAILED',
			error: e.message || 'AI 生成失败，请稍后重试。',
		};
	}
};
