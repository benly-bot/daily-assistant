<template>
	<view v-if="ex" class="page">
		<view class="hero app-card">
			<view v-if="cover" class="cover-wrap" @click="preview(0)">
					<image class="hero-cover" :src="cover" mode="aspectFill" />
					<text v-if="gallery.length > 1" class="cover-count">{{ gallery.length }} 张</text>
				</view>
				<view class="hero-top">
				<view v-if="!cover" class="thumb"><text>🏃</text></view>
				<view class="hero-info">
					<text class="title">{{ ex.name }}</text>
					<text class="meta">{{ ex.category }} · {{ ex.difficulty }} · {{ ex.durationMin || 20 }}分钟<text
							v-if="ex.calories"> · 约{{ ex.calories }}千卡</text></text>
					<view class="tags">
						<text v-if="ex.source === 'ai'" class="tag ai">✨ AI 拆解</text>
						<text v-if="ex.favorite" class="tag fav">⭐ 已收藏</text>
					</view>
				</view>
				<text class="fav-btn" @click="toggleFav">{{ ex.favorite ? '⭐' : '☆' }}</text>
			</view>
			<view class="meta-grid">
				<view v-if="ex.targetMuscle" class="mg">
					<text class="mg-k">目标肌群</text>
					<text class="mg-v">{{ ex.targetMuscle }}</text>
				</view>
				<view v-if="ex.equipment" class="mg">
					<text class="mg-k">器械</text>
					<text class="mg-v">{{ ex.equipment }}</text>
				</view>
				<view v-if="ex.sets" class="mg">
					<text class="mg-k">训练安排</text>
					<text class="mg-v highlight">{{ ex.sets }}</text>
				</view>
			</view>
		</view>

		<view class="app-card block">
			<text class="block-title">🦾 动作步骤</text>
			<view v-for="(s, i) in steps" :key="i" class="step">
				<text class="no">{{ i + 1 }}</text>
				<text class="step-text">{{ s }}</text>
			</view>
			<text v-if="!steps.length" class="empty-line">暂无步骤拆解</text>
		</view>

		<view v-if="ex.precautions" class="app-card block warn">
			<text class="block-title">⚠️ 注意事项</text>
			<text class="prec">{{ ex.precautions }}</text>
		</view>

		<view v-if="ex.videoKeyword" class="app-card block video" @click="copyKeyword">
			<view class="v-left">
				<text class="block-title">🎬 视频/教学参考</text>
				<text class="v-kw">{{ ex.videoKeyword }}</text>
				<text class="v-hint">点击复制关键词，到微信“搜一搜”或视频平台查找动作示范</text>
			</view>
			<text class="copy">复制</text>
		</view>

		<view class="bottom-space"></view>

		<view class="action-bar">
			<view class="icon-btn" @click="goEdit">
				<text>✏️</text>
				<text class="ib-label">编辑</text>
			</view>
			<view class="icon-btn danger" @click="onDelete">
				<text>🗑️</text>
				<text class="ib-label">删除</text>
			</view>
			<view class="app-btn add-plan" @click="addToPlan">＋ 加入今日训练</view>
		</view>
		<view class="safe-bottom"></view>
	</view>

	<view v-else class="not-found">
		<text>运动不存在或已删除</text>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { useTaskStore } from '@/stores/task.js';
import { todayStr } from '@/utils/date.js';
import { previewImages } from '@/utils/file.js';

export default {
	data() {
		return { id: '' };
	},
	computed: {
		life() {
			return useLifeStore();
		},
		taskStore() {
			return useTaskStore();
		},
		ex() {
			return this.life.exercises.find((x) => x.id === this.id) || null;
		},
		steps() {
			return (this.ex?.steps || []).map((s) => (typeof s === 'string' ? s : s.text || ''));
		},
		gallery() {
			const imgs = this.ex && this.ex.images;
			return Array.isArray(imgs) ? imgs.filter(Boolean) : [];
		},
		cover() {
			return this.gallery[0] || '';
		},
	},
	async onLoad(q) {
		this.id = q.id;
		if (!this.life.loaded) await this.life.load();
		if (!this.taskStore.loaded) this.taskStore.load();
	},
	methods: {
		preview(i) {
			previewImages(this.gallery, i);
		},
		toggleFav() {
			this.life.toggleFavExercise(this.id);
		},
		goEdit() {
			uni.navigateTo({ url: `/pages/exercise/edit?id=${this.id}` });
		},
		copyKeyword() {
			uni.setClipboardData({
				data: this.ex.videoKeyword || this.ex.name,
				success: () => uni.showToast({ title: '关键词已复制', icon: 'none' }),
			});
		},
		async addToPlan() {
			const e = this.ex;
			await this.taskStore.addTask({
				title: `练·${e.name}`,
				date: todayStr(),
				time: '19:00',
				tag: 'health',
				remind: false,
				repeat: '单次',
				note: `${e.sets || '按自身情况安排'}｜约${e.durationMin || 20}分钟，动作见运动库`,
			});
			uni.showToast({ title: '已加入今日计划', icon: 'success' });
		},
		onDelete() {
			uni.showModal({
				title: '删除运动',
				content: `确定删除「${this.ex.name}」吗？此操作不可恢复。`,
				confirmColor: '#F43F5E',
				success: async (res) => {
					if (res.confirm) {
						await this.life.deleteExercise(this.id);
						uni.showToast({ title: '已删除', icon: 'none' });
						setTimeout(() => uni.navigateBack(), 500);
					}
				},
			});
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx 0;
}
.hero {
	padding: 32rpx 28rpx;
}
.cover-wrap {
	position: relative;
	margin-bottom: 24rpx;
}
.hero-cover {
	display: block;
	width: 100%;
	height: 320rpx;
	border-radius: 24rpx;
	background: #eef1f6;
}
.cover-count {
	position: absolute;
	right: 16rpx;
	bottom: 16rpx;
	padding: 4rpx 16rpx;
	border-radius: 16rpx;
	background: rgba(0, 0, 0, 0.55);
	color: #ffffff;
	font-size: 20rpx;
}
.hero-top {
	display: flex;
	align-items: flex-start;
}
.thumb {
	width: 120rpx;
	height: 120rpx;
	border-radius: 30rpx;
	background: rgba(34, 197, 94, 0.12);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 24rpx;
	flex-shrink: 0;
}
.thumb text {
	font-size: 58rpx;
}
.hero-info {
	flex: 1;
	min-width: 0;
}
.title {
	font-size: 36rpx;
	font-weight: 800;
	color: #1f2937;
}
.meta {
	display: block;
	font-size: 24rpx;
	color: $text-3;
	margin-top: 12rpx;
}
.tags {
	display: flex;
	margin-top: 14rpx;
}
.tag {
	font-size: 20rpx;
	padding: 4rpx 14rpx;
	border-radius: 16rpx;
	margin-right: 12rpx;
}
.tag.ai {
	background: rgba(168, 85, 247, 0.12);
	color: #9333ea;
}
.tag.fav {
	background: rgba(245, 158, 11, 0.14);
	color: #d97706;
}
.fav-btn {
	font-size: 44rpx;
	padding: 4rpx;
}
.meta-grid {
	margin-top: 24rpx;
	border-top: 2rpx solid $border-line;
	padding-top: 20rpx;
}
.mg {
	display: flex;
	padding: 12rpx 0;
}
.mg-k {
	width: 150rpx;
	font-size: 24rpx;
	color: $text-3;
	flex-shrink: 0;
}
.mg-v {
	flex: 1;
	font-size: 25rpx;
	color: #374151;
}
.mg-v.highlight {
	color: #e11d48;
	font-weight: 600;
}
.block {
	margin-top: 22rpx;
	padding: 30rpx 28rpx;
}
.block-title {
	display: block;
	font-size: 30rpx;
	font-weight: 700;
	margin-bottom: 20rpx;
}
.step {
	display: flex;
	align-items: flex-start;
	margin-bottom: 24rpx;
}
.step:last-child {
	margin-bottom: 0;
}
.no {
	width: 44rpx;
	height: 44rpx;
	border-radius: 50%;
	background: rgba(34, 197, 94, 0.14);
	color: #16a34a;
	font-size: 24rpx;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 18rpx;
	flex-shrink: 0;
	margin-top: 4rpx;
}
.step-text {
	flex: 1;
	font-size: 27rpx;
	line-height: 1.7;
	color: #374151;
}
.empty-line {
	font-size: 25rpx;
	color: $text-3;
}
.warn {
	background: rgba(245, 158, 11, 0.08);
}
.prec {
	font-size: 26rpx;
	line-height: 1.7;
	color: #92400e;
}
.video {
	display: flex;
	align-items: center;
	justify-content: space-between;
}
.v-left {
	flex: 1;
}
.v-kw {
	display: block;
	font-size: 26rpx;
	color: $brand-primary;
	margin-bottom: 10rpx;
}
.v-hint {
	font-size: 22rpx;
	color: $text-3;
	line-height: 1.5;
}
.copy {
	background: rgba(79, 110, 247, 0.1);
	color: $brand-primary;
	font-size: 24rpx;
	font-weight: 700;
	padding: 14rpx 28rpx;
	border-radius: 22rpx;
	margin-left: 20rpx;
}
.bottom-space {
	height: 150rpx;
}
.action-bar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding: 16rpx 32rpx calc(16rpx + env(safe-area-inset-bottom));
	background: rgba(244, 246, 251, 0.97);
}
.icon-btn {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	width: 96rpx;
	height: 92rpx;
	background: #ffffff;
	border-radius: 24rpx;
	font-size: 32rpx;
}
.icon-btn.danger text:last-child {
	color: #f43f5e;
}
.ib-label {
	font-size: 20rpx;
	color: $text-2;
	margin-top: 4rpx;
}
.add-plan {
	flex: 1;
}
.not-found {
	display: flex;
	justify-content: center;
	padding-top: 200rpx;
	color: $text-3;
}
</style>
