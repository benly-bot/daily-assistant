/**
 * 图文记录 store
 * 记录持久化到 note 表；图片文件登记到 file_object 表，删除记录时同步清理文件
 */
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { getAll, put, getById, remove } from '@/utils/storage.js';
import { saveImagesToLocal, removeLocalFile } from '@/utils/file.js';
import { genId, toDateStr } from '@/utils/date.js';

export const useNoteStore = defineStore('note', () => {
	const notes = ref([]);
	const loaded = ref(false);

	/* 按创建时间倒序 */
	const sortedNotes = computed(() =>
		[...notes.value].sort((a, b) => b.createdAt - a.createdAt)
	);

	/* 按日期分组（列表时间线） */
	const groupedNotes = computed(() => {
		const map = new Map();
		sortedNotes.value.forEach((n) => {
			if (!map.has(n.date)) map.set(n.date, []);
			map.get(n.date).push(n);
		});
		return Array.from(map, ([date, items]) => ({ date, items }));
	});

	/* 相册墙：所有图片，附带所属记录 */
	const allImages = computed(() =>
		sortedNotes.value.flatMap((n) =>
			n.images.map((path) => ({ path, noteId: n.id, noteTitle: n.title, date: n.date }))
		)
	);

	const noteCount = computed(() => notes.value.length);
	const imageCount = computed(() => allImages.value.length);

	async function load() {
		notes.value = await getAll('note');
		loaded.value = true;
		return notes.value;
	}

	/* 持久化临时图片并登记 file_object */
	async function persistTempImages(tempPaths, noteId) {
		if (!tempPaths || !tempPaths.length) return [];
		const saved = await saveImagesToLocal(tempPaths);
		await Promise.all(
			saved.map((path) =>
				put('file_object', {
					id: genId('file'),
					path,
					noteId,
					createdAt: Date.now(),
				})
			)
		);
		return saved;
	}

	/* 删除图片文件并移除其 file_object 登记 */
	async function deleteImageFiles(paths, noteId) {
		if (!paths || !paths.length) return;
		const files = await getAll('file_object');
		await Promise.all(
			paths.map(async (path) => {
				await removeLocalFile(path);
				const rec = files.find((f) => f.path === path && f.noteId === noteId);
				if (rec) await remove('file_object', rec.id);
			})
		);
	}

	async function addNote(payload) {
		const id = genId('note');
		const now = Date.now();
		const images = await persistTempImages(payload.tempImages || [], id);
		const note = {
			id,
			title: payload.title || '',
			content: payload.content || '',
			mood: payload.mood || '',
			location: payload.location || '',
			images,
			date: toDateStr(new Date(now)),
			createdAt: now,
			updatedAt: now,
		};
		await put('note', note);
		notes.value.push(note);
		return note;
	}

	async function updateNote(id, payload) {
		const old = await getById('note', id);
		if (!old) throw new Error('记录不存在');
		const added = await persistTempImages(payload.addTempImages || [], id);
		await deleteImageFiles(payload.removePaths || [], id);
		const removed = payload.removePaths || [];
		const images = [...old.images.filter((p) => !removed.includes(p)), ...added];

		const updated = {
			...old,
			title: payload.title !== undefined ? payload.title : old.title,
			content: payload.content !== undefined ? payload.content : old.content,
			mood: payload.mood !== undefined ? payload.mood : old.mood,
			location: payload.location !== undefined ? payload.location : old.location,
			images,
			updatedAt: Date.now(),
		};
		await put('note', updated);
		const i = notes.value.findIndex((n) => n.id === id);
		if (i >= 0) notes.value[i] = updated;
		return updated;
	}

	async function deleteNote(id) {
		const target = notes.value.find((n) => n.id === id);
		if (target) await deleteImageFiles(target.images, id);
		await remove('note', id);
		notes.value = notes.value.filter((n) => n.id !== id);
	}

	function findById(id) {
		return notes.value.find((n) => n.id === id) || null;
	}

	return {
		notes,
		loaded,
		sortedNotes,
		groupedNotes,
		allImages,
		noteCount,
		imageCount,
		load,
		addNote,
		updateNote,
		deleteNote,
		findById,
	};
});
