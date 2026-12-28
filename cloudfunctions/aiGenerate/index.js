/**
 * 生活库 AI 生成云函数
 * 作用：在服务端调用 DeepSeek，把菜名 / 运动名结构化为可直接入库的 JSON。
 *
 * 环境变量（在微信云开发控制台配置，切勿把 Key 写进代码或小程序包）：
 *   DEEPSEEK_API_KEY  必填，DeepSeek API Key
 *   DEEPSEEK_MODEL    选填，默认 deepseek-chat
 *
 * 说明：优先尝试 DeepSeek 服务端联网工具 + JSON 输出；
 *      若当前模型/接口不支持该组合，则自动降级为纯结构化生成。
 */

const https = require('https');

const API_HOST = 'api.deepseek.com';
const API_PATH = '/chat/completions';
const REQ_TIMEOUT = 28000;

const RECIPE_SCHEMA = {
	title: '菜名',
	category: '分类，只能是：家常菜|快手菜|汤羹|早餐|低脂餐|烘焙|其他',
	difficulty: '难度，只能是：简单|中等|较难',
	durationMin: '预计耗时（分钟，数字）',
	servings: '份量（人份，数字）',
	ingredients: [{ name: '食材名', amount: '用量，如 2个、300克' }],
	steps: [{ text: '一个做法步骤，包含火候/时间等关键信息' }],
	tips: '实用小贴士（字符串，可为空）',
	videoKeyword: '用于在视频平台搜索做法的中文关键词，不要编造网址',
};

const EXERCISE_SCHEMA = {
	name: '运动名称',
	category: '分类，只能是：有氧|力量|拉伸瑜伽|球类|户外|其他',
	difficulty: '难度，只能是：简单|中等|较难',
	durationMin: '建议单次时长（分钟，数字）',
	calories: '估算消耗（千卡，数字或字符串，不确定可留空）',
	targetMuscle: '主要锻炼部位/肌群',
	equipment: '所需器械，无器械填“无”',
	sets: '组数与频率建议，如 3组×12次，每周3次',
	steps: [{ text: '一个动作步骤：起始姿势、发力过程、呼吸节奏' }],
	precautions: '注意事项与常见错误、安全提示',
	videoKeyword: '用于搜索动作示范视频的中文关键词，不要编造网址',
};

function postJSON(payload, apiKey) {
	return new Promise((resolve, reject) => {
		const body = JSON.stringify(payload);
		const req = https.request(
			{
				hostname: API_HOST,
				path: API_PATH,
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${apiKey}`,
					'Content-Length': Buffer.byteLength(body),
				},
			},
			(res) => {
				let raw = '';
				res.on('data', (chunk) => (raw += chunk));
				res.on('end', () => {
					if (res.statusCode >= 200 && res.statusCode < 300) {
						try {
							resolve(JSON.parse(raw));
						} catch (e) {
							reject(new Error('DeepSeek 返回不是合法 JSON：' + raw.slice(0, 300)));
						}
					} else {
						reject(new Error(`DeepSeek HTTP ${res.statusCode}：${raw.slice(0, 500)}`));
					}
				});
			}
		);
		req.on('error', reject);
		req.setTimeout(REQ_TIMEOUT, () => req.destroy(new Error('DeepSeek 请求超时')));
		req.write(body);
		req.end();
	});
}

function buildMessages(kind, keyword) {
	const isRecipe = kind === 'recipe';
	const schema = isRecipe ? RECIPE_SCHEMA : EXERCISE_SCHEMA;
	const target = isRecipe ? '一道菜的食谱' : '一项运动的动作拆解与训练建议';
	const system =
		'你是严谨的中文生活助手，擅长把需求整理成结构化资料。' +
		'只输出一个 JSON 对象，不要输出解释、markdown 代码块或多余文字。' +
		'内容要具体、可执行、符合大众常识；涉及运动安全时给出保守提示；' +
		'不要编造具体视频网址，只给搜索关键词。';
	const user =
		`请为「${keyword}」生成${target}，严格按以下 JSON 结构输出（字段名保持一致）：\n` +
		JSON.stringify(schema, null, 2) +
		'\n若某些信息不确定，可给出合理默认值或空字符串，但结构必须完整。';
	return [
		{ role: 'system', content: system },
		{ role: 'user', content: user },
	];
}

function extractJSON(text) {
	if (!text) throw new Error('模型返回为空');
	let s = String(text).trim();
	s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
	try {
		return JSON.parse(s);
	} catch (e) {
		const start = s.indexOf('{');
		const end = s.lastIndexOf('}');
		if (start >= 0 && end > start) {
			return JSON.parse(s.slice(start, end + 1));
		}
		throw new Error('无法解析 AI 返回的 JSON：' + s.slice(0, 200));
	}
}

async function generate(kind, keyword, apiKey, useWebTool) {
	const payload = {
		model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
		messages: buildMessages(kind, keyword),
		temperature: 0.7,
		max_tokens: 3500,
		response_format: { type: 'json_object' },
	};
	if (useWebTool) {
		payload.tools = [{ type: 'deepseek_web_search' }];
	}
	const resp = await postJSON(payload, apiKey);
	const content = resp && resp.choices && resp.choices[0] && resp.choices[0].message && resp.choices[0].message.content;
	return extractJSON(content);
}

exports.main = async (event = {}) => {
	const kind = event.kind === 'exercise' ? 'exercise' : 'recipe';
	const keyword = String(event.keyword || '').trim();
	const apiKey = process.env.DEEPSEEK_API_KEY;

	if (!apiKey) {
		return {
			ok: false,
			code: 'NO_KEY',
			error: '云函数未配置 DEEPSEEK_API_KEY 环境变量，请在云开发控制台配置后重试。',
		};
	}
	if (!keyword) {
		return { ok: false, code: 'NO_KEYWORD', error: '请输入名称后再生成。' };
	}
	if (keyword.length > 60) {
		return { ok: false, error: '名称过长，请控制在 60 字以内。' };
	}

	try {
		let data;
		let searched = false;
		try {
			data = await generate(kind, keyword, apiKey, true);
			searched = true;
		} catch (firstErr) {
			console.warn('[aiGenerate] web-tool 模式失败，降级纯 JSON：', firstErr.message);
			data = await generate(kind, keyword, apiKey, false);
		}
		return { ok: true, data, searched };
	} catch (e) {
		console.error('[aiGenerate] failed', e);
		return { ok: false, error: e.message || 'AI 服务异常，请稍后重试。' };
	}
};
