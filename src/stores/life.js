/**
 * V2 生活库 store：美食食谱 / 运动库 / 作息时间块 / 作息打卡
 * 全部走统一 storage 层，字段以 JSON 承载，后续可平滑迁移到云数据库
 */
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { getAll, put, remove } from '../utils/storage.js';
import { genId, todayStr, offsetDateStr } from '../utils/date.js';

export const useLifeStore = defineStore('life', () => {
	const recipes = ref([]);
	const exercises = ref([]);
	const blocks = ref([]);
	const checkins = ref([]);
	const loaded = ref(false);

	async function load() {
		const [r, e, b, c] = await Promise.all([
			getAll('recipe'),
			getAll('exercise'),
			getAll('routine_block'),
			getAll('routine_checkin'),
		]);
		recipes.value = r || [];
		exercises.value = e || [];
		blocks.value = b || [];
		checkins.value = c || [];
		loaded.value = true;
	}

	/* ---------- 通用 upsert / 删除 ---------- */
	async function upsert(table, list, row) {
		const i = list.value.findIndex((x) => String(x.id) === String(row.id));
		if (i >= 0) list.value[i] = { ...list.value[i], ...row };
		else list.value.unshift(row);
		await put(table, row);
		return row;
	}

	async function drop(table, list, id) {
		list.value = list.value.filter((x) => String(x.id) !== String(id));
		await remove(table, id);
	}

	/* ---------- 美食食谱 ---------- */
	function normalizeRecipe(data) {
		return {
			title: '',
			category: '家常菜',
			difficulty: '简单',
			durationMin: 30,
			servings: 2,
			ingredients: [], // { name, amount }
			steps: [], // { text }
			tips: '',
			videoKeyword: '',
			images: [], // 首图为封面；元素为本地持久路径或网络图片 URL
			favorite: false,
			source: 'manual', // manual | ai
			...data,
		};
	}

	async function addRecipe(data) {
		const now = Date.now();
		const row = normalizeRecipe({
			id: genId('recipe'),
			createdAt: now,
			updatedAt: now,
			...data,
		});
		return upsert('recipe', recipes, row);
	}

	async function updateRecipe(id, patch) {
		const old = recipes.value.find((x) => x.id === id);
		if (!old) return null;
		const row = { ...old, ...patch, updatedAt: Date.now() };
		return upsert('recipe', recipes, row);
	}

	function deleteRecipe(id) {
		return drop('recipe', recipes, id);
	}

	function toggleFavRecipe(id) {
		const r = recipes.value.find((x) => x.id === id);
		if (r) return updateRecipe(id, { favorite: !r.favorite });
	}

	const favRecipes = computed(() => recipes.value.filter((r) => r.favorite));

	/* ---------- 运动库 ---------- */
	function normalizeExercise(data) {
		return {
			name: '',
			category: '有氧',
			difficulty: '简单',
			targetMuscle: '',
			equipment: '',
			durationMin: 20,
			calories: '',
			steps: [], // { text }
			sets: '', // 组数/频率建议
			precautions: '',
			videoKeyword: '',
			images: [], // 首图为封面；元素为本地持久路径或网络图片 URL
			favorite: false,
			source: 'manual',
			...data,
		};
	}

	async function addExercise(data) {
		const now = Date.now();
		const row = normalizeExercise({
			id: genId('exercise'),
			createdAt: now,
			updatedAt: now,
			...data,
		});
		return upsert('exercise', exercises, row);
	}

	async function updateExercise(id, patch) {
		const old = exercises.value.find((x) => x.id === id);
		if (!old) return null;
		const row = { ...old, ...patch, updatedAt: Date.now() };
		return upsert('exercise', exercises, row);
	}

	function deleteExercise(id) {
		return drop('exercise', exercises, id);
	}

	function toggleFavExercise(id) {
		const e = exercises.value.find((x) => x.id === id);
		if (e) return updateExercise(id, { favorite: !e.favorite });
	}

	const favExercises = computed(() => exercises.value.filter((e) => e.favorite));

	/* ---------- 作息时间块 ---------- */
	const sortedBlocks = computed(() =>
		[...blocks.value].sort((a, b) => String(a.start).localeCompare(String(b.start)))
	);

	function normalizeBlock(data) {
		return {
			title: '',
			type: 'other',
			start: '09:00',
			end: '09:30',
			note: '',
			...data,
		};
	}

	async function addBlock(data) {
		const row = normalizeBlock({ id: genId('block'), ...data });
		return upsert('routine_block', blocks, row);
	}

	async function updateBlock(id, patch) {
		const old = blocks.value.find((x) => x.id === id);
		if (!old) return null;
		const row = { ...old, ...patch };
		return upsert('routine_block', blocks, row);
	}

	function deleteBlock(id) {
		return drop('routine_block', blocks, id);
	}

	/* ---------- 作息打卡 ---------- */
	function checkinId(date, blockId) {
		return `${date}_${blockId}`;
	}

	function getCheckin(date, blockId) {
		return checkins.value.find((c) => c.id === checkinId(date, blockId)) || null;
	}

	async function toggleCheckin(date, block) {
		const id = checkinId(date, block.id);
		let c = checkins.value.find((x) => x.id === id);
		if (!c) {
			c = {
				id,
				date,
				blockId: block.id,
				blockTitle: block.title,
				done: false,
				doneAt: null,
				note: '',
			};
		}
		c.done = !c.done;
		c.doneAt = c.done ? Date.now() : null;
		await upsert('routine_checkin', checkins, c);
		return c;
	}

	async function setCheckinNote(date, blockId, note) {
		const c = getCheckin(date, blockId);
		if (!c) return null;
		c.note = note;
		await upsert('routine_checkin', checkins, c);
		return c;
	}

	function dayDoneCount(date) {
		return sortedBlocks.value.filter((b) => getCheckin(date, b.id)?.done).length;
	}

	function dayRate(date) {
		if (!sortedBlocks.value.length) return 0;
		return dayDoneCount(date) / sortedBlocks.value.length;
	}

	// 近 7 天（含今天）整体完成率
	const weekRate = computed(() => {
		const total = sortedBlocks.value.length * 7;
		if (!total) return 0;
		let done = 0;
		for (let i = 6; i >= 0; i--) {
			const d = offsetDateStr(-i);
			done += dayDoneCount(d);
		}
		return done / total;
	});

	return {
		recipes,
		exercises,
		blocks,
		checkins,
		loaded,
		load,
		// recipe
		addRecipe,
		updateRecipe,
		deleteRecipe,
		toggleFavRecipe,
		favRecipes,
		// exercise
		addExercise,
		updateExercise,
		deleteExercise,
		toggleFavExercise,
		favExercises,
		// routine
		sortedBlocks,
		addBlock,
		updateBlock,
		deleteBlock,
		// checkin
		getCheckin,
		toggleCheckin,
		setCheckinNote,
		dayDoneCount,
		dayRate,
		weekRate,
	};
});
