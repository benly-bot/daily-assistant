/**
 * 计划与提醒 store
 * 对接 storage 持久化与 notify 通知重排，向上层页面提供任务数据与操作
 */
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { getAll, put, remove } from '../utils/storage.js';
import { rescheduleAll } from '../utils/notify.js';
import { todayStr, isInThisWeek, combineDateTime, genId } from '../utils/date.js';

const byTimeAsc = (a, b) => String(a.time).localeCompare(String(b.time));

export const useTaskStore = defineStore('task', () => {
	const tasks = ref([]);
	const loaded = ref(false);

	/* 加载本地数据并初始化通知 */
	async function load() {
		tasks.value = await getAll('task');
		loaded.value = true;
		rescheduleAll(tasks.value);
		return tasks.value;
	}

	function persistAndSync(task) {
		return put('task', task).then(() => rescheduleAll(tasks.value));
	}

	/* 新增 */
	async function addTask(data) {
		const task = {
			id: genId('task'),
			title: String(data.title || '').trim(),
			date: data.date || todayStr(),
			time: data.time || '09:00',
			tag: data.tag || 'work',
			remind: data.remind !== false,
			repeat: data.repeat || '单次',
			done: false,
			doneAt: null,
			note: data.note || '',
		};
		task.remindTime = combineDateTime(task.date, task.time).getTime();
		tasks.value.push(task);
		await persistAndSync(task);
		return task;
	}

	/* 更新 */
	async function updateTask(id, patch) {
		const t = tasks.value.find((x) => x.id === id);
		if (!t) return null;
		Object.assign(t, patch);
		if (patch.date || patch.time) {
			t.remindTime = combineDateTime(t.date, t.time).getTime();
		}
		await persistAndSync(t);
		return t;
	}

	/* 删除 */
	async function deleteTask(id) {
		tasks.value = tasks.value.filter((x) => x.id !== id);
		await remove('task', id);
		rescheduleAll(tasks.value);
	}

	/* 完成 / 取消完成 */
	async function toggleDone(id) {
		const t = tasks.value.find((x) => x.id === id);
		if (!t) return;
		t.done = !t.done;
		t.doneAt = t.done ? Date.now() : null;
		await persistAndSync(t);
	}

	/* 分段 getters */
	const todayTasks = computed(() =>
		tasks.value.filter((t) => !t.done && t.date === todayStr()).sort(byTimeAsc)
	);
	const weekTasks = computed(() =>
		tasks.value
			.filter((t) => !t.done && isInThisWeek(t.date) && t.date !== todayStr())
			.sort(byTimeAsc)
	);
	const doneTasks = computed(() =>
		tasks.value.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
	);
	const todayReminders = computed(() =>
		tasks.value.filter((t) => t.remind && !t.done && t.date === todayStr()).sort(byTimeAsc)
	);
	const todayUndoneCount = computed(() => todayTasks.value.length);

	return {
		tasks,
		loaded,
		load,
		addTask,
		updateTask,
		deleteTask,
		toggleDone,
		todayTasks,
		weekTasks,
		doneTasks,
		todayReminders,
		todayUndoneCount,
	};
});
