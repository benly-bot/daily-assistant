/**
 * 个人档案 store（单例，持久化到 app_meta 表的 profile 键）
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getSingle, setSingle } from '@/utils/storage.js';

const PROFILE_KEY = 'profile';

const DEFAULT_PROFILE = {
	nickname: '',
	city: '无锡',
	body: '适中', // 怕冷 / 适中 / 怕热
	likes: [], // 饮食偏好
	avoid: [], // 饮食禁忌
	updatedAt: 0,
};

export const useProfileStore = defineStore('profile', () => {
	const profile = ref({ ...DEFAULT_PROFILE });
	const loaded = ref(false);

	async function load() {
		const saved = await getSingle(PROFILE_KEY);
		if (saved) {
			profile.value = { ...DEFAULT_PROFILE, ...saved };
		}
		loaded.value = true;
		return profile.value;
	}

	async function save(patch) {
		profile.value = {
			...profile.value,
			...patch,
			updatedAt: Date.now(),
		};
		await setSingle(PROFILE_KEY, profile.value);
		return profile.value;
	}

	async function reset() {
		profile.value = { ...DEFAULT_PROFILE };
		await setSingle(PROFILE_KEY, profile.value);
	}

	return {
		profile,
		loaded,
		load,
		save,
		reset,
	};
});
