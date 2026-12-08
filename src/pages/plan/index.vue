<template>
	<view class="page">
		<!-- 分段切换：今天 / 本周 / 已完成 -->
		<view class="seg app-card">
			<view v-for="seg in segments" :key="seg.key" class="seg-item"
				:class="{ on: active === seg.key }" @click="active = seg.key">
				<text>{{ seg.label }}</text>
			</view>
		</view>

		<!-- 待办列表 -->
		<view v-if="list.length">
			<view v-for="task in list" :key="task.id" class="task app-card" @click="openEdit(task)">
				<view class="cbox" :class="{ done: task.done }" @click.stop="toggle(task)">
					<text v-if="task.done" class="check">✓</text>
				</view>
				<view class="task-main">
					<text class="tt" :class="{ done: task.done }">{{ task.title }}</text>
					<view class="task-meta">
						<text class="task-time">{{ task.time }}</text>
						<text class="chip" :class="task.tag">{{ tagName[task.tag] }}</text>
						<text v-if="task.remind" class="task-time remind">铃 {{ task.repeat }}</text>
					</view>
				</view>
			</view>
		</view>

		<view v-else class="empty">
			<text class="empty-text">{{ emptyText }}</text>
		</view>

		<view class="fab" @click="openCreate">
			<text class="fab-plus">+</text>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useTaskStore } from '@/stores/task.js';
import { storeToRefs } from 'pinia';

export default {
	data() {
		return {
			active: 'today',
			segments: [
				{ key: 'today', label: '今天' },
				{ key: 'week', label: '本周' },
				{ key: 'done', label: '已完成' },
			],
			tagName: { work: '工作', life: '生活', health: '健康', grow: '成长' },
		};
	},
	computed: {
		taskStore() {
			return useTaskStore();
		},
		list() {
			const store = this.taskStore;
			if (this.active === 'today') return store.todayTasks;
			if (this.active === 'week') return store.weekTasks;
			return store.doneTasks;
		},
		emptyText() {
			return { today: '今天暂无待办', week: '本周暂无其他待办', done: '还没有完成的事项' }[this.active];
		},
	},
	onLoad() {
		const store = this.taskStore;
		if (!store.loaded) store.load();
	},
	methods: {
		toggle(task) {
			this.taskStore.toggleDone(task.id);
		},
		openCreate() {
			uni.navigateTo({ url: '/pages/task/edit' });
		},
		openEdit(task) {
			uni.navigateTo({ url: `/pages/task/edit?id=${task.id}` });
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx;
}
.seg {
	display: flex;
	padding: 8rpx;
}
.seg-item {
	flex: 1;
	height: 72rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 20rpx;
	font-size: 26rpx;
	color: $text-2;
	font-weight: 600;
}
.seg-item.on {
	background: #ffffff;
	color: $brand-primary;
	box-shadow: 0 4rpx 16rpx rgba(31, 45, 80, 0.08);
}
.task {
	display: flex;
	align-items: center;
	margin-bottom: 18rpx;
}
.cbox {
	width: 44rpx;
	height: 44rpx;
	border-radius: 50%;
	border: 3rpx solid #cbd5e1;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 24rpx;
}
.cbox.done {
	background: $brand-primary;
	border-color: $brand-primary;
}
.check {
	color: #ffffff;
	font-size: 26rpx;
	font-weight: 700;
}
.task-main {
	flex: 1;
	display: flex;
	flex-direction: column;
}
.tt {
	font-size: 30rpx;
	font-weight: 600;
	color: $text-1;
}
.tt.done {
	color: $text-3;
	text-decoration: line-through;
}
.task-meta {
	display: flex;
	align-items: center;
	margin-top: 12rpx;
}
.task-time {
	font-size: 22rpx;
	color: $text-2;
	margin-right: 14rpx;
}
.task-time.remind {
	color: $brand-primary;
}
.chip {
	font-size: 20rpx;
	padding: 4rpx 16rpx;
	border-radius: 24rpx;
	font-weight: 600;
	margin-right: 14rpx;
}
.chip.work {
	color: $tag-work;
	background: rgba(79, 110, 247, 0.1);
}
.chip.life {
	color: $tag-life;
	background: rgba(34, 197, 94, 0.12);
}
.chip.health {
	color: $tag-health;
	background: rgba(244, 63, 94, 0.1);
}
.chip.grow {
	color: $tag-grow;
	background: rgba(168, 85, 247, 0.12);
}
.empty {
	padding: 120rpx 0;
	display: flex;
	justify-content: center;
}
.empty-text {
	font-size: 26rpx;
	color: $text-3;
}
.fab {
	position: fixed;
	right: 40rpx;
	bottom: 140rpx;
	width: 104rpx;
	height: 104rpx;
	border-radius: 50%;
	background: $brand-gradient;
	display: flex;
	align-items: center;
	justify-content: center;
	box-shadow: 0 16rpx 36rpx rgba(79, 110, 247, 0.4);
}
.fab-plus {
	color: #ffffff;
	font-size: 56rpx;
	line-height: 1;
}
</style>
