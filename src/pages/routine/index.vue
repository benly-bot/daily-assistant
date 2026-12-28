<template>
	<view class="page">
		<!-- 日期切换 -->
		<view class="date-bar">
			<text class="d-arrow" @click="shiftDay(-1)">‹</text>
			<view class="d-center">
				<text class="d-main">{{ dateTitle }}</text>
				<text class="d-sub">{{ date === today ? '今天' : weekText }}</text>
			</view>
			<text class="d-arrow" :class="{ disabled: !canNext }" @click="shiftDay(1)">›</text>
		</view>

		<!-- 当日进度 -->
		<view class="app-card progress-card">
			<view class="p-top">
				<text class="p-title">今日作息完成</text>
				<text class="p-num">{{ doneCount }}/{{ life.sortedBlocks.length }}</text>
			</view>
			<view class="bar">
				<view class="bar-inner" :style="{ width: ratePercent + '%' }"></view>
			</view>
			<text class="p-hint">{{ rateHint }}</text>
		</view>

		<!-- 近7天 -->
		<view class="app-card week-card">
			<view class="w-left">
				<text class="w-num">{{ weekPercent }}%</text>
				<text class="w-label">近7天完成率</text>
			</view>
			<text class="w-advice">{{ advice }}</text>
		</view>

		<!-- 时间轴 -->
		<view class="timeline">
			<view v-for="b in life.sortedBlocks" :key="b.id" class="tl-item" @click="editBlock(b.id)">
				<view class="tl-time">
					<text class="start">{{ b.start }}</text>
					<text class="end">{{ b.end }}</text>
				</view>
				<view class="tl-dot" :style="{ background: meta(b.type).color }"></view>
				<view class="tl-card" :class="{ done: isDone(b.id) }">
					<view class="tl-main">
						<text class="tl-emoji">{{ meta(b.type).emoji }}</text>
						<view class="tl-txt">
							<text class="tl-title">{{ b.title || meta(b.type).label }}</text>
							<text v-if="b.note" class="tl-note">{{ b.note }}</text>
						</view>
					</view>
					<view class="check" :class="{ on: isDone(b.id) }" @click.stop="toggle(b)">
						<text v-if="isDone(b.id)">✓</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 空态 -->
		<view v-if="!life.sortedBlocks.length" class="empty">
			<text class="empty-emoji">🌙</text>
			<text class="empty-t">还没有作息安排</text>
			<text class="empty-s">可以从推荐作息开始，再按自己的节奏调整</text>
			<view class="app-btn tpl-btn" @click="fillTemplate">一键填入推荐作息</view>
		</view>

		<view class="bottom-space"></view>

		<view class="add-bar">
			<view class="app-btn" @click="addBlock">＋ 添加作息时间块</view>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { routineTypeMeta, routineAdvice } from '@/constants/life.js';
import { todayStr, offsetDateStr, friendlyDate, weekdayCN } from '@/utils/date.js';

const TEMPLATE = [
	{ start: '07:00', end: '07:30', title: '起床洗漱', type: 'morning' },
	{ start: '07:30', end: '08:00', title: '早餐', type: 'meal' },
	{ start: '09:00', end: '12:00', title: '专注工作', type: 'work' },
	{ start: '12:00', end: '13:30', title: '午餐与午休', type: 'meal' },
	{ start: '14:00', end: '18:00', title: '工作学习', type: 'work' },
	{ start: '18:30', end: '19:30', title: '运动时间', type: 'exercise' },
	{ start: '19:30', end: '20:30', title: '晚餐', type: 'meal' },
	{ start: '22:30', end: '23:00', title: '放松、准备入睡', type: 'rest' },
	{ start: '23:00', end: '07:00', title: '睡眠', type: 'sleep' },
];

export default {
	data() {
		return {
			date: todayStr(),
			today: todayStr(),
		};
	},
	computed: {
		life() {
			return useLifeStore();
		},
		dateTitle() {
			return friendlyDate(this.date);
		},
		weekText() {
			return '星期' + weekdayCN(this.date);
		},
		canNext() {
			return this.date < this.today;
		},
		doneCount() {
			return this.life.dayDoneCount(this.date);
		},
		ratePercent() {
			return Math.round(this.life.dayRate(this.date) * 100);
		},
		rateHint() {
			if (!this.life.sortedBlocks.length) return '添加时间块后，可在这里打卡';
			if (this.ratePercent === 100) return '全部完成，节奏很棒！';
			if (this.ratePercent >= 60) return '已完成大半，继续保持';
			return '从最关键的 2-3 项开始即可';
		},
		weekPercent() {
			return Math.round(this.life.weekRate * 100);
		},
		advice() {
			return routineAdvice(this.life.weekRate);
		},
	},
	async onShow() {
		if (!this.life.loaded) await this.life.load();
	},
	methods: {
		meta(key) {
			return routineTypeMeta(key);
		},
		isDone(blockId) {
			return !!this.life.getCheckin(this.date, blockId)?.done;
		},
		async toggle(block) {
			await this.life.toggleCheckin(this.date, block);
		},
		shiftDay(n) {
			const next = offsetDateStr(n);
			if (n > 0 && next > this.today) {
				uni.showToast({ title: '未来日期暂不能打卡', icon: 'none' });
				return;
			}
			this.date = next;
		},
		addBlock() {
			uni.navigateTo({ url: '/pages/routine/block-edit' });
		},
		editBlock(id) {
			uni.navigateTo({ url: `/pages/routine/block-edit?id=${id}` });
		},
		async fillTemplate() {
			for (const b of TEMPLATE) {
				await this.life.addBlock(b);
			}
			uni.showToast({ title: '已填入推荐作息', icon: 'success' });
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx 180rpx;
}
.date-bar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 8rpx 12rpx 20rpx;
}
.d-arrow {
	font-size: 52rpx;
	color: $brand-primary;
	width: 80rpx;
	text-align: center;
	line-height: 1;
}
.d-arrow.disabled {
	color: #d1d5db;
}
.d-center {
	display: flex;
	flex-direction: column;
	align-items: center;
}
.d-main {
	font-size: 32rpx;
	font-weight: 800;
	color: #1f2937;
}
.d-sub {
	font-size: 22rpx;
	color: $text-3;
	margin-top: 6rpx;
}
.progress-card {
	padding: 30rpx 28rpx;
}
.p-top {
	display: flex;
	justify-content: space-between;
	align-items: baseline;
}
.p-title {
	font-size: 28rpx;
	font-weight: 700;
}
.p-num {
	font-size: 30rpx;
	font-weight: 800;
	color: $brand-primary;
}
.bar {
	height: 18rpx;
	border-radius: 10rpx;
	background: #eef1f6;
	overflow: hidden;
	margin-top: 20rpx;
}
.bar-inner {
	height: 100%;
	border-radius: 10rpx;
	background: linear-gradient(90deg, #4f6ef7, #38bdf8);
	transition: width 0.3s;
}
.p-hint {
	display: block;
	font-size: 23rpx;
	color: $text-3;
	margin-top: 16rpx;
}
.week-card {
	display: flex;
	align-items: center;
	margin-top: 22rpx;
	padding: 28rpx;
}
.w-left {
	width: 170rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	flex-shrink: 0;
}
.w-num {
	font-size: 48rpx;
	font-weight: 800;
	color: #16a34a;
}
.w-label {
	font-size: 21rpx;
	color: $text-3;
	margin-top: 6rpx;
}
.w-advice {
	flex: 1;
	font-size: 24rpx;
	line-height: 1.6;
	color: $text-2;
	border-left: 2rpx solid $border-line;
	padding-left: 24rpx;
}
.timeline {
	margin-top: 28rpx;
}
.tl-item {
	display: flex;
	align-items: stretch;
	margin-bottom: 18rpx;
}
.tl-time {
	width: 92rpx;
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	padding-top: 24rpx;
	flex-shrink: 0;
}
.tl-time .start {
	font-size: 25rpx;
	font-weight: 700;
	color: #374151;
}
.tl-time .end {
	font-size: 20rpx;
	color: $text-3;
	margin-top: 4rpx;
}
.tl-dot {
	width: 18rpx;
	height: 18rpx;
	border-radius: 50%;
	margin: 28rpx 16rpx 0 14rpx;
	flex-shrink: 0;
}
.tl-card {
	flex: 1;
	background: #ffffff;
	border-radius: 24rpx;
	padding: 24rpx 24rpx;
	display: flex;
	align-items: center;
	justify-content: space-between;
	box-shadow: 0 6rpx 20rpx rgba(31, 45, 80, 0.04);
}
.tl-card.done {
	opacity: 0.62;
}
.tl-main {
	display: flex;
	align-items: center;
	flex: 1;
	min-width: 0;
}
.tl-emoji {
	font-size: 38rpx;
	margin-right: 18rpx;
}
.tl-txt {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.tl-title {
	font-size: 28rpx;
	font-weight: 600;
	color: #1f2937;
}
.tl-card.done .tl-title {
	text-decoration: line-through;
}
.tl-note {
	font-size: 22rpx;
	color: $text-3;
	margin-top: 6rpx;
}
.check {
	width: 52rpx;
	height: 52rpx;
	border-radius: 50%;
	border: 3rpx solid #d1d5db;
	display: flex;
	align-items: center;
	justify-content: center;
	color: #ffffff;
	font-size: 30rpx;
	flex-shrink: 0;
	margin-left: 16rpx;
}
.check.on {
	background: #22c55e;
	border-color: #22c55e;
}
.empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 80rpx 40rpx 20rpx;
}
.empty-emoji {
	font-size: 90rpx;
}
.empty-t {
	font-size: 30rpx;
	font-weight: 700;
	margin-top: 24rpx;
}
.empty-s {
	font-size: 24rpx;
	color: $text-3;
	margin-top: 12rpx;
	text-align: center;
}
.tpl-btn {
	width: 420rpx;
	margin-top: 36rpx;
}
.bottom-space {
	height: 140rpx;
}
.add-bar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom));
	background: rgba(244, 246, 251, 0.96);
}
</style>
