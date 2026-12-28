<template>
	<view class="page">
		<view class="search-bar">
			<view class="search-box">
				<text class="s-ico">🔍</text>
				<input v-model="keyword" class="s-input" placeholder="搜索运动，或输入名称让 AI 拆解动作"
					confirm-type="search" />
				<text v-if="keyword" class="s-clear" @click="keyword = ''">✕</text>
			</view>
			<view class="ai-btn" :class="{ loading: aiLoading }" @click="onAiGenerate">
				<text>{{ aiLoading ? '生成中' : '✨AI' }}</text>
			</view>
		</view>

		<scroll-view scroll-x class="chips" :show-scrollbar="false">
			<view class="chip" :class="{ on: activeCat === '全部' }" @click="activeCat = '全部'">全部</view>
			<view v-for="c in categories" :key="c" class="chip" :class="{ on: activeCat === c }"
				@click="activeCat = c">{{ c }}</view>
			<view class="chip fav" :class="{ on: favOnly }" @click="favOnly = !favOnly">⭐ 收藏</view>
		</scroll-view>

		<view v-if="filtered.length" class="list">
			<view v-for="e in filtered" :key="e.id" class="card app-card" @click="openDetail(e.id)">
				<view class="thumb">
						<image v-if="coverOf(e.images)" :src="coverOf(e.images)" class="thumb-img"
							mode="aspectFill" />
						<text v-else>🏃</text>
					</view>
				<view class="info">
					<view class="title-row">
						<text class="title">{{ e.name }}</text>
						<text class="fav" @click.stop="toggleFav(e)">{{ e.favorite ? '⭐' : '☆' }}</text>
					</view>
					<text class="meta">{{ e.category }} · {{ e.difficulty }} · {{ e.durationMin || 20 }}分钟<text
							v-if="e.targetMuscle"> · {{ e.targetMuscle }}</text></text>
					<view class="tags">
						<text v-if="e.source === 'ai'" class="tag ai">AI 拆解</text>
						<text v-if="e.sets" class="tag sets">{{ e.sets }}</text>
						<text v-if="e.videoKeyword" class="tag video">🎬 视频参考</text>
					</view>
				</view>
			</view>
		</view>

		<view v-else class="empty">
			<text class="empty-emoji">🤸</text>
			<text class="empty-t">{{ keyword ? '没有找到相关运动' : '运动库还是空的' }}</text>
			<text class="empty-s">{{ keyword ? '点右上角 AI，让 AI 拆解动作与训练安排' : '录入喜欢的运动，或输入名称让 AI 生成动作步骤' }}</text>
		</view>

		<view class="bottom-bar">
			<view class="btn-ghost" @click="goEdit()">＋ 手动新增</view>
			<view class="app-btn btn-primary" @click="onAiGenerate">✨ AI 拆解运动</view>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { EXERCISE_CATEGORIES } from '@/constants/life.js';
import { generateLifeContent, saveDraft } from '@/services/ai.js';

export default {
	data() {
		return {
			categories: EXERCISE_CATEGORIES,
			keyword: '',
			activeCat: '全部',
			favOnly: false,
			aiLoading: false,
		};
	},
	computed: {
		life() {
			return useLifeStore();
		},
		filtered() {
			const kw = this.keyword.trim().toLowerCase();
			return this.life.exercises.filter((e) => {
				if (this.favOnly && !e.favorite) return false;
				if (this.activeCat !== '全部' && e.category !== this.activeCat) return false;
				if (kw && !`${e.name}${e.targetMuscle}`.toLowerCase().includes(kw)) return false;
				return true;
			});
		},
	},
	onShow() {
		if (!this.life.loaded) this.life.load();
	},
	methods: {
		coverOf(images) {
			return Array.isArray(images) && images[0] ? images[0] : '';
		},
		openDetail(id) {
			uni.navigateTo({ url: `/pages/exercise/detail?id=${id}` });
		},
		goEdit(id) {
			const url = id ? `/pages/exercise/edit?id=${id}` : '/pages/exercise/edit';
			uni.navigateTo({ url });
		},
		toggleFav(e) {
			this.life.toggleFavExercise(e.id);
		},
		async onAiGenerate() {
			if (this.aiLoading) return;
			const kw = this.keyword.trim();
			if (!kw) {
				uni.showToast({ title: '请先输入运动名，如“标准俯卧撑”', icon: 'none' });
				return;
			}
			this.aiLoading = true;
			uni.showLoading({ title: 'AI 拆解动作中…', mask: true });
			try {
				const data = await generateLifeContent('exercise', kw);
				saveDraft('exercise', data);
				uni.hideLoading();
				uni.navigateTo({ url: '/pages/exercise/edit?ai=1' });
			} catch (err) {
				uni.hideLoading();
				uni.showModal({
					title: 'AI 生成失败',
					content: err.message || '请确认已开通云开发并部署 aiGenerate 云函数、配置 API Key。',
					showCancel: false,
				});
			} finally {
				this.aiLoading = false;
			}
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx 160rpx;
}
.search-bar {
	display: flex;
	align-items: center;
	gap: 16rpx;
}
.search-box {
	flex: 1;
	display: flex;
	align-items: center;
	background: #ffffff;
	border-radius: 26rpx;
	padding: 0 24rpx;
	height: 80rpx;
}
.s-ico {
	font-size: 26rpx;
	margin-right: 12rpx;
}
.s-input {
	flex: 1;
	font-size: 26rpx;
}
.s-clear {
	color: #b6bcc8;
	font-size: 24rpx;
	padding: 8rpx;
}
.ai-btn {
	height: 80rpx;
	padding: 0 28rpx;
	border-radius: 26rpx;
	background: linear-gradient(135deg, #4f6ef7, #38bdf8);
	color: #fff;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 26rpx;
	font-weight: 700;
	box-shadow: 0 10rpx 24rpx rgba(79, 110, 247, 0.25);
}
.chips {
	white-space: nowrap;
	margin: 22rpx 0 8rpx;
}
.chip {
	display: inline-block;
	padding: 12rpx 28rpx;
	border-radius: 24rpx;
	background: #ffffff;
	color: $text-2;
	font-size: 24rpx;
	margin-right: 14rpx;
}
.chip.on {
	background: rgba(79, 110, 247, 0.12);
	color: $brand-primary;
	font-weight: 700;
}
.chip.fav.on {
	background: rgba(245, 158, 11, 0.14);
	color: #d97706;
}
.list {
	margin-top: 16rpx;
}
.card {
	display: flex;
	align-items: center;
	padding: 26rpx;
	margin-bottom: 20rpx;
}
.thumb {
	width: 104rpx;
	height: 104rpx;
	border-radius: 26rpx;
	background: rgba(34, 197, 94, 0.12);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 24rpx;
	flex-shrink: 0;
	overflow: hidden;
}
.thumb text {
	font-size: 50rpx;
}
.thumb-img {
	width: 100%;
	height: 100%;
	border-radius: 26rpx;
}
.info {
	flex: 1;
	min-width: 0;
}
.title-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
}
.title {
	font-size: 30rpx;
	font-weight: 700;
	color: #1f2937;
}
.fav {
	font-size: 34rpx;
	padding: 0 8rpx;
}
.meta {
	display: block;
	font-size: 23rpx;
	color: $text-3;
	margin-top: 10rpx;
}
.tags {
	display: flex;
	flex-wrap: wrap;
	margin-top: 12rpx;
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
.tag.sets {
	background: rgba(244, 63, 94, 0.1);
	color: #e11d48;
}
.tag.video {
	background: rgba(79, 110, 247, 0.1);
	color: $brand-primary;
}
.empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 110rpx 40rpx;
}
.empty-emoji {
	font-size: 90rpx;
}
.empty-t {
	font-size: 30rpx;
	font-weight: 700;
	margin-top: 24rpx;
	color: #1f2937;
}
.empty-s {
	font-size: 24rpx;
	color: $text-3;
	margin-top: 12rpx;
	text-align: center;
}
.bottom-bar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	gap: 20rpx;
	padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom));
	background: rgba(244, 246, 251, 0.96);
}
.btn-ghost {
	flex: 1;
	height: 92rpx;
	border-radius: 28rpx;
	background: #ffffff;
	color: $brand-primary;
	font-size: 28rpx;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	border: 2rpx solid rgba(79, 110, 247, 0.25);
}
.btn-primary {
	flex: 1.4;
}
</style>
