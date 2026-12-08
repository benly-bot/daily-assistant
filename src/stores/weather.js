/**
 * 天气 store：拉取、缓存与过期策略
 * 快照持久化到 weather_snapshot 表，TTL 内优先使用缓存
 */
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { getAll, put, clearTable } from '@/utils/storage.js';
import { getWeatherByCity } from '@/services/weather.js';
import { fetchWeather } from '@/services/weather.js';
import { tryGetLocation } from '@/utils/location.js';

const SNAPSHOT_ID = 'current';
const CACHE_TTL = 30 * 60 * 1000; // 30 分钟
const DEFAULT_CITY = '无锡';

export const useWeatherStore = defineStore('weather', () => {
	const weather = ref(null);
	const city = ref(DEFAULT_CITY);
	const loading = ref(false);
	const updatedAt = ref(0);
	const fromCache = ref(false);

	const isFresh = computed(() => Date.now() - updatedAt.value < CACHE_TTL);

	async function loadSnapshot() {
		const list = await getAll('weather_snapshot');
		const snap = list.find((s) => s.id === SNAPSHOT_ID);
		if (snap && Date.now() - snap.updatedAt < CACHE_TTL) {
			weather.value = snap.data;
			city.value = snap.city || DEFAULT_CITY;
			updatedAt.value = snap.updatedAt;
			fromCache.value = true;
			return true;
		}
		return false;
	}

	async function persistSnapshot() {
		await clearTable('weather_snapshot');
		await put('weather_snapshot', {
			id: SNAPSHOT_ID,
			city: city.value,
			data: weather.value,
			updatedAt: updatedAt.value,
		});
	}

	async function refreshByCity(name) {
		loading.value = true;
		try {
			const data = await getWeatherByCity(name);
			weather.value = data;
			city.value = data.city || name;
			updatedAt.value = Date.now();
			fromCache.value = false;
			await persistSnapshot();
			return data;
		} finally {
			loading.value = false;
		}
	}

	async function refreshByLocation() {
		loading.value = true;
		try {
			const loc = await tryGetLocation();
			if (!loc) {
				return refreshByCity(city.value);
			}
			const data = await fetchWeather(loc.latitude, loc.longitude);
			weather.value = { ...data, city: city.value };
			updatedAt.value = Date.now();
			fromCache.value = false;
			await persistSnapshot();
			return data;
		} finally {
			loading.value = false;
		}
	}

	/** 初始化：优先缓存，过期则按默认城市刷新 */
	async function init() {
		const hit = await loadSnapshot();
		if (hit) return weather.value;
		try {
			return await refreshByCity(city.value);
		} catch (e) {
			console.warn('[weather] 初始化刷新失败，等待网络恢复', e.message);
			return weather.value;
		}
	}

	async function setCity(name) {
		city.value = name;
		return refreshByCity(name);
	}

	return {
		weather,
		city,
		loading,
		updatedAt,
		fromCache,
		isFresh,
		init,
		refreshByCity,
		refreshByLocation,
		setCity,
	};
});
