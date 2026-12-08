/**
 * WMO 天气代码映射（Open-Meteo weather_code）
 * 映射到中文现象与图标类型：sun / cloud / rain / snow / fog / storm
 */

const CODE_MAP = {
	0: { label: '晴', icon: 'sun' },
	1: { label: '大致晴朗', icon: 'sun' },
	2: { label: '局部多云', icon: 'cloud' },
	3: { label: '阴', icon: 'cloud' },
	45: { label: '雾', icon: 'fog' },
	48: { label: '雾凇', icon: 'fog' },
	51: { label: '小毛毛雨', icon: 'rain' },
	53: { label: '毛毛雨', icon: 'rain' },
	55: { label: '强毛毛雨', icon: 'rain' },
	56: { label: '冻毛毛雨', icon: 'rain' },
	57: { label: '强冻毛毛雨', icon: 'rain' },
	61: { label: '小雨', icon: 'rain' },
	63: { label: '中雨', icon: 'rain' },
	65: { label: '大雨', icon: 'rain' },
	66: { label: '冻雨', icon: 'rain' },
	67: { label: '强冻雨', icon: 'rain' },
	71: { label: '小雪', icon: 'snow' },
	73: { label: '中雪', icon: 'snow' },
	75: { label: '大雪', icon: 'snow' },
	77: { label: '雪粒', icon: 'snow' },
	80: { label: '小阵雨', icon: 'rain' },
	81: { label: '阵雨', icon: 'rain' },
	82: { label: '强阵雨', icon: 'rain' },
	85: { label: '小阵雪', icon: 'snow' },
	86: { label: '强阵雪', icon: 'snow' },
	95: { label: '雷阵雨', icon: 'storm' },
	96: { label: '雷阵雨伴冰雹', icon: 'storm' },
	99: { label: '强雷阵雨伴冰雹', icon: 'storm' },
};

export function parseWeatherCode(code) {
	return CODE_MAP[code] || { label: '未知', icon: 'cloud' };
}

/** 判断是否降水类天气 */
export function isRainy(code) {
	const icon = parseWeatherCode(code).icon;
	return icon === 'rain' || icon === 'storm';
}

/** 判断是否降雪 */
export function isSnowy(code) {
	return parseWeatherCode(code).icon === 'snow';
}

export default CODE_MAP;
