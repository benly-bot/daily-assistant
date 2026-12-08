/**
 * 建议规则引擎（纯本地、纯函数）
 * 输入天气数据与个人档案，输出穿衣 / 出行 / 饮食建议及生成依据
 * 阈值与文案集中配置，便于调整
 */
import { parseWeatherCode } from '@/constants/weatherCode.js';

/* 穿衣档位：按温度从高到低 */
const DRESS_LEVELS = [
	{ min: 28, text: '短袖等轻薄透气衣物' },
	{ min: 22, text: '长袖衬衫或薄衫' },
	{ min: 15, text: '薄外套搭配长袖' },
	{ min: 5, text: '外套搭配毛衣，注意保暖' },
	{ min: -5, text: '厚外套或羽绒服等保暖衣物' },
	{ min: -100, text: '极寒天气，需羽绒服、围巾手套全副保暖' },
];

/* 饮食候选（会结合禁忌过滤） */
const FOOD_POOL = ['清淡时蔬', '新鲜水果', '温热汤品', '杂粮粥', '优质蛋白', '热汤面'];

function pickLevel(temp) {
	return DRESS_LEVELS.find((l) => temp >= l.min) || DRESS_LEVELS[DRESS_LEVELS.length - 1];
}

function dressAdvice(weather, profile) {
	const level = pickLevel(weather.temperature);
	let idx = DRESS_LEVELS.indexOf(level);
	const adjust = [];
	// 体质调整：怕冷建议更暖（向更暖档位移动），怕热反之
	if (profile.body === '怕冷' && idx < DRESS_LEVELS.length - 1) {
		idx += 1;
		adjust.push('体质怕冷，按更暖一档建议');
	} else if (profile.body === '怕热' && idx > 0) {
		idx -= 1;
		adjust.push('体质怕热，按更凉爽一档建议');
	}
	let text = DRESS_LEVELS[idx].text;
	const phen = parseWeatherCode(weather.weatherCode);
	if (phen.icon === 'rain' || phen.icon === 'storm') text += '，外出记得带伞';
	if (phen.icon === 'snow') text += '，注意防滑保暖';
	if (weather.windSpeed >= 25) text += '，风大建议加一件防风外套';

	const basis = `气温 ${weather.temperature}℃、体感 ${weather.apparentTemperature}℃` +
		(adjust.length ? `，${adjust.join('，')}` : '');
	return { type: 'dress', title: '穿衣建议', content: text, basis };
}

function travelAdvice(weather) {
	const phen = parseWeatherCode(weather.weatherCode);
	const today = weather.daily && weather.daily[0];
	const rainProb = today ? today.rainProbability : 0;
	let content;
	let basis;
	if (phen.icon === 'storm') {
		content = '有雷阵雨，建议减少外出，注意防雷避雨';
		basis = '天气现象：雷阵雨';
	} else if (phen.icon === 'rain') {
		content = '有降雨，外出带伞并预留通勤时间，注意路滑';
		basis = `天气现象：${phen.label}`;
	} else if (phen.icon === 'snow') {
		content = '有降雪，路面易结冰，注意防滑保暖';
		basis = '天气现象：降雪';
	} else if (phen.icon === 'fog') {
		content = '有雾、能见度较低，出行注意安全、控制车速';
		basis = '天气现象：雾';
	} else if (rainProb >= 60) {
		content = '降水概率较高，建议随身带伞';
		basis = `降水概率 ${rainProb}%`;
	} else {
		content = '天气条件良好，适宜出行';
		basis = `降水概率 ${rainProb}%，无明显不利天气`;
	}
	return { type: 'travel', title: '出行建议', content, basis };
}

function dietAdvice(weather, profile) {
	const avoid = profile.avoid || [];
	const likes = profile.likes || [];
	// 过滤掉命中禁忌的食物
	const candidates = FOOD_POOL.filter((f) => !avoid.some((a) => f.indexOf(a) >= 0));
	const preferred = candidates.filter((c) => likes.some((l) => c.indexOf(l) >= 0));
	const rec = (preferred[0] || candidates[0] || '清淡饮食');

	const tips = [];
	const basis = [];
	if (weather.temperature >= 30) {
		tips.push('天气炎热，注意补水、饮食清淡');
		basis.push('高温场景');
	} else if (weather.temperature <= 10) {
		tips.push('天气寒冷，建议温热饮食、适量热汤');
		basis.push('低温场景');
	}
	if (weather.humidity < 40) {
		tips.push('空气干燥，注意多喝水');
		basis.push(`湿度 ${weather.humidity}%`);
	}
	const content = `推荐${rec}` + (tips.length ? `；${tips.join('，')}` : '，均衡搭配');
	if (avoid.length) basis.push(`已过滤禁忌：${avoid.join('、')}`);
	return {
		type: 'diet',
		title: '饮食建议',
		content,
		basis: basis.join('，') || '结合个人偏好生成',
	};
}

/**
 * 生成三类建议
 * @param {Object} weather weather store 中的天气数据
 * @param {Object} profile 个人档案
 */
export function generateAdvices(weather, profile) {
	if (!weather) return [];
	const safeProfile = profile || { body: '适中', likes: [], avoid: [] };
	return [
		dressAdvice(weather, safeProfile),
		travelAdvice(weather, safeProfile),
		dietAdvice(weather, safeProfile),
	];
}

export { DRESS_LEVELS, FOOD_POOL };
