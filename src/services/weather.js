/**
 * Open-Meteo 天气服务（免密钥）
 * 城市地理编码 + 实时/每日预报
 */
import { get } from '@/utils/request.js';
import { parseWeatherCode } from '@/constants/weatherCode.js';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/**
 * 城市名地理编码
 * @param {string} name 城市中文名，如 无锡
 * @returns {Promise<{id,name,latitude,longitude,country,admin1}>}
 */
export function geocodeCity(name) {
	const url = `${GEOCODE_URL}?name=${encodeURIComponent(name)}&count=1&language=zh&format=json`;
	return get(url, {}, { silent: true }).then((res) => {
		if (!res || !res.results || !res.results.length) {
			throw new Error(`未找到城市：${name}`);
		}
		const r = res.results[0];
		return {
			id: r.id,
			name: r.name,
			latitude: r.latitude,
			longitude: r.longitude,
			country: r.country,
			admin1: r.admin1,
		};
	});
}

/**
 * 拉取天气预报并整理为应用数据结构
 * @param {number} latitude
 * @param {number} longitude
 */
export function fetchWeather(latitude, longitude) {
	const params = [
		`latitude=${latitude}`,
		`longitude=${longitude}`,
		'current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
		'daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
		'timezone=auto',
		'forecast_days=5',
	].join('&');

	return get(`${FORECAST_URL}?${params}`, {}, { silent: true }).then(normalize);
}

function normalize(res) {
	const c = res.current || {};
	const d = res.daily || {};
	const phen = parseWeatherCode(c.weather_code);

	const daily = (d.time || []).map((date, i) => ({
		date,
		weatherCode: d.weather_code[i],
		label: parseWeatherCode(d.weather_code[i]).label,
		icon: parseWeatherCode(d.weather_code[i]).icon,
		tempMax: d.temperature_2m_max[i],
		tempMin: d.temperature_2m_min[i],
		rainProbability: d.precipitation_probability_max[i],
	}));

	return {
		temperature: c.temperature_2m,
		apparentTemperature: c.apparent_temperature,
		humidity: c.relative_humidity_2m,
		windSpeed: c.wind_speed_10m,
		precipitation: c.precipitation,
		weatherCode: c.weather_code,
		label: phen.label,
		icon: phen.icon,
		isDay: c.is_day,
		observedAt: c.time,
		daily,
	};
}

/**
 * 一站式：按城市名拉取天气
 */
export function getWeatherByCity(name) {
	return geocodeCity(name).then((geo) =>
		fetchWeather(geo.latitude, geo.longitude).then((weather) => ({
			...weather,
			city: geo.name,
			latitude: geo.latitude,
			longitude: geo.longitude,
		}))
	);
}
