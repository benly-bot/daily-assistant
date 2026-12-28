<template>
	<view class="page">
		<!-- 搜索 + AI -->
		<view class="search-bar">
			<view class="search-box">
				<text class="s-ico">🔍</text>
				<input v-model="keyword" class="s-input" placeholder="搜索菜名，或输入菜名让 AI 拆解"
					confirm-type="search" />
				<text v-if="keyword" class="s-clear" @click="keyword = ''">✕</text>
			</view>
			<view class="ai-btn" :class="{ loading: aiLoading }" @click="onAiGenerate">
				<text>{{ aiLoading ? '生成中' : '✨AI' }}</text>
			</view>
		</view>

		<!-- 分类筛选 -->
		<scroll-view scroll-x class="chips" :show-scrollbar="false">
			<view class="chip" :class="{ on: activeCat === '全部' }" @click="activeCat = '全部'">全部</view>
			<view v-for="c in categories" :key="c" class="chip" :class="{ on: activeCat === c }"
				@click="activeCat = c">{{ c }}</view>
			<view class="chip fav" :class="{ on: favOnly }" @click="favOnly = !favOnly">⭐ 收藏</view>
		</scroll-view>

		<!-- 列表 -->
		<view v-if="filtered.length" class="list">
			<view v-for="r in filtered" :key="r.id" class="card app-card" @click="openDetail(r.id)">
				<view class="thumb">
						<image v-if="coverOf(r.images)" :src="coverOf(r.images)" class="thumb-img"
							mode="aspectFill" />
						<text v-else>🍳</text>
					</view>
				<view class="info">
					<view class="title-row">
						<text class="title">{{ r.title }}</text>
						<text class="fav" @click.stop="toggleFav(r)">{{ r.favorite ? '⭐' : '☆' }}</text>
					</view>
					<text class="meta">{{ r.category }} · {{ r.difficulty }} · {{ r.durationMin || 30 }}分钟 ·
						{{ r.ingredients.length }}种用料</text>
					<view class="tags">
						<text v-if="r.source === 'ai'" class="tag ai">AI 生成</text>
						<text v-if="r.videoKeyword" class="tag video">🎬 视频参考</text>
						<text v-if="r.favorite" class="tag fav-tag">已收藏</text>
					</view>
				</view>
			</view>
		</view>

		<view v-else class="empty">
			<text class="empty-emoji">🍽️</text>
			<text class="empty-t">{{ keyword ? '没有找到相关食谱' : '还没有食谱' }}</text>
			<text class="empty-s">{{ keyword ? '点右上角 AI，让 AI 帮你拆解这道菜' : '手动添加，或输入菜名让 AI 生成做法' }}</text>
		</view>

		<view class="bottom-bar">
			<view class="btn-ghost" @click="goEdit()">＋ 手动新增</view>
			<view class="app-btn btn-primary" @click="onAiGenerate">✨ AI 生成食谱</view>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { RECIPE_CATEGORIES } from '@/constants/life.js';
import { generateLifeContent, saveDraft } from '@/services/ai.js';

export default {
	data() {
		return {
			categories: RECIPE_CATEGORIES,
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
			return this.life.recipes.filter((r) => {
				if (this.favOnly && !r.favorite) return false;
				if (this.activeCat !== '全部' && r.category !== this.activeCat) return false;
				if (kw && !(`${r.title}`.toLowerCase().includes(kw))) return false;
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
			uni.navigateTo({ url: `/pages/recipe/detail?id=${id}` });
		},
		goEdit(id) {
			const url = id ? `/pages/recipe/edit?id=${id}` : '/pages/recipe/edit';
			uni.navigateTo({ url });
		},
		toggleFav(r) {
			this.life.toggleFavRecipe(r.id);
		},
		async onAiGenerate() {
			if (this.aiLoading) return;
			const kw = this.keyword.trim();
			if (!kw) {
				uni.showToast({ title: '请先输入菜名，如“番茄炒蛋”', icon: 'none' });
				return;
			}
			this.aiLoading = true;
			uni.showLoading({ title: 'AI 拆解做法中…', mask: true });
			try {
				const data = await generateLifeContent('recipe', kw);
				saveDraft('recipe', data);
				uni.hideLoading();
				uni.navigateTo({ url: '/pages/recipe/edit?ai=1' });
			} catch (e) {
				uni.hideLoading();
				uni.showModal({
					title: 'AI 生成失败',
					content: e.message || '请确认已开通云开发并部署 aiGenerate 云函数、配置 API Key。',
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
.ai-btn.loading {
	opacity: 0.7;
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
	background: rgba(244, 63, 94, 0.1);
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
.tag.video {
	background: rgba(79, 110, 247, 0.1);
	color: $brand-primary;
}
.tag.fav-tag {
	background: rgba(245, 158, 11, 0.14);
	color: #d97706;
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
