/**
 * 生活库配图搜索云函数（服务端代理，避免把图库 Key 放进小程序包）
 *
 * 支持两家免费正版图库，按环境变量自动选择，也可用 IMAGE_PROVIDER 强制指定：
 *   1) Pixabay（默认优先）：注册即得 Key，支持中文检索
 *        PIXABAY_API_KEY  必填（provider=pixabay 时）
 *   2) Pexels：
 *        PEXELS_API_KEY   必填（provider=pexels 时）
 *   IMAGE_PROVIDER        选填，pixabay | pexels；不填则按已配置的 Key 自动选择
 *
 * 入参：{ action: 'search', query, page, perPage, orientation }
 * 统一返回：{ ok, provider, page, hasMore, images: [{ id, thumb, url, author, pageUrl, source, alt }] }
 *
 * 说明：免费体验版云函数执行时间较短，这里把外部请求超时控制在 2.5s 内。
 */

const https = require('https');

const REQ_TIMEOUT_MS = 2500;
const DEFAULT_PER_PAGE = 30;
const MAX_PER_PAGE = 40;

function httpGetJson(url, headers) {
	return new Promise((resolve, reject) => {
		const req = https.get(url, { headers: headers || {} }, (res) => {
			let raw = '';
			res.on('data', (chunk) => (raw += chunk));
			res.on('end', () => {
				if (res.statusCode >= 200 && res.statusCode < 300) {
					try {
						resolve(JSON.parse(raw));
					} catch (e) {
						reject(new Error('图库返回不是合法 JSON：' + raw.slice(0, 200)));
					}
				} else {
					reject(new Error(`图库 HTTP ${res.statusCode}：${raw.slice(0, 300)}`));
				}
			});
		});
		req.on('error', reject);
		req.setTimeout(REQ_TIMEOUT_MS, () => req.destroy(new Error('图库请求超时')));
	});
}

function normalizeOrientation(o) {
	if (o === 'horizontal' || o === 'landscape') return 'horizontal';
	if (o === 'vertical' || o === 'portrait') return 'vertical';
	return 'all';
}

async function searchPixabay(query, page, perPage, orientation) {
	const key = process.env.PIXABAY_API_KEY;
	if (!key) {
		const e = new Error('未配置 PIXABAY_API_KEY');
		e.code = 'NO_KEY';
		throw e;
	}
	const ori = orientation === 'vertical' ? 'vertical' : orientation === 'horizontal' ? 'horizontal' : 'all';
	const params = new URLSearchParams({
		key,
		q: query,
		image_type: 'photo',
		lang: 'zh',
		safesearch: 'true',
		order: 'popular',
		page: String(page),
		per_page: String(perPage),
		orientation: ori,
	});
	const data = await httpGetJson(`https://pixabay.com/api/?${params.toString()}`);
	const hits = Array.isArray(data.hits) ? data.hits : [];
	const images = hits.map((h) => ({
		id: String(h.id),
		// 列表用小图省流量，选中入库用约 640px 的 webformatURL
		thumb: h.previewURL || h.webformatURL || '',
		url: h.webformatURL || h.largeImageURL || '',
		author: h.user || '',
		pageUrl: h.pageURL || '',
		alt: h.tags || '',
		source: 'Pixabay',
	}));
	const total = Number(data.totalHits) || 0;
	return {
		provider: 'Pixabay',
		images,
		hasMore: page * perPage < total,
	};
}

async function searchPexels(query, page, perPage, orientation) {
	const key = process.env.PEXELS_API_KEY;
	if (!key) {
		const e = new Error('未配置 PEXELS_API_KEY');
		e.code = 'NO_KEY';
		throw e;
	}
	const ori =
		orientation === 'vertical'
			? 'portrait'
			: orientation === 'horizontal'
				? 'landscape'
				: undefined;
	const params = new URLSearchParams({
		query,
		page: String(page),
		per_page: String(perPage),
	});
	if (ori) params.set('orientation', ori);
	const data = await httpGetJson(
		`https://api.pexels.com/v1/search?${params.toString()}`,
		{ Authorization: key }
	);
	const photos = Array.isArray(data.photos) ? data.photos : [];
	const images = photos.map((p) => ({
		id: String(p.id),
		thumb: (p.src && (p.src.medium || p.src.small)) || '',
		url: (p.src && (p.src.large || p.src.medium)) || '',
		author: p.photographer || '',
		pageUrl: p.url || '',
		alt: p.alt || '',
		source: 'Pexels',
	}));
	const total = Number(data.total_results) || 0;
	return {
		provider: 'Pexels',
		images,
		hasMore: page * perPage < total,
	};
}

function pickProvider() {
	const forced = String(process.env.IMAGE_PROVIDER || '').trim().toLowerCase();
	if (forced === 'pixabay' || forced === 'pexels') return forced;
	if (process.env.PIXABAY_API_KEY) return 'pixabay';
	if (process.env.PEXELS_API_KEY) return 'pexels';
	return 'none';
}

exports.main = async (event = {}) => {
	const action = event.action || 'search';
	if (action !== 'search') {
		return { ok: false, error: `不支持的操作：${action}` };
	}

	const query = String(event.query || '').trim();
	if (!query) {
		return { ok: false, code: 'NO_QUERY', error: '请输入搜索关键词。' };
	}
	if (query.length > 60) {
		return { ok: false, error: '关键词过长，请控制在 60 字以内。' };
	}

	const page = Math.max(1, parseInt(event.page, 10) || 1);
	const perPage = Math.min(
		MAX_PER_PAGE,
		Math.max(1, parseInt(event.perPage, 10) || DEFAULT_PER_PAGE)
	);
	const orientation = normalizeOrientation(event.orientation);
	const provider = pickProvider();

	if (provider === 'none') {
		return {
			ok: false,
			code: 'NO_KEY',
			error:
				'图片搜索未配置图库 Key。请在云开发控制台为 imageSearch 云函数配置 PIXABAY_API_KEY（或 PEXELS_API_KEY）环境变量。',
		};
	}

	try {
		const result =
			provider === 'pexels'
				? await searchPexels(query, page, perPage, orientation)
				: await searchPixabay(query, page, perPage, orientation);
		return {
			ok: true,
			provider: result.provider,
			page,
			hasMore: result.hasMore,
			images: result.images.filter((x) => x.url),
		};
	} catch (e) {
		console.error('[imageSearch] failed', e);
		return {
			ok: false,
			code: e.code || 'SEARCH_FAILED',
			provider,
			error: e.message || '图片搜索失败，请稍后重试。',
		};
	}
};
