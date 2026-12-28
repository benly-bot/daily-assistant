<template>
	<view class="page">
		<view class="hero">
			<text class="hero-title">我的生活库</text>
			<text class="hero-sub">食谱 · 运动 · 作息，把喜欢的生活方式沉淀下来</text>
		</view>

		<view class="entry" @click="go('/pages/recipe/list')">
			<view class="ico food"><text>🍳</text></view>
			<view class="txt">
				<text class="t">美食食谱</text>
				<text class="s">{{ life.recipes.length }} 道菜 · {{ life.favRecipes.length }} 道收藏</text>
			</view>
			<text class="arrow">›</text>
		</view>

		<view class="entry" @click="go('/pages/exercise/list')">
			<view class="ico sport"><text>🏃</text></view>
			<view class="txt">
				<text class="t">运动库</text>
				<text class="s">{{ life.exercises.length }} 项运动 · {{ life.favExercises.length }} 项收藏</text>
			</view>
			<text class="arrow">›</text>
		</view>

		<view class="entry" @click="go('/pages/routine/index')">
			<view class="ico rest"><text>🌙</text></view>
			<view class="txt">
				<text class="t">作息规划</text>
				<text class="s">{{ life.blocks.length }} 个时间块 · 近7天完成 {{ weekRateText }}</text>
			</view>
			<text class="arrow">›</text>
		</view>

		<view class="app-card ai-tip">
			<text class="ai-title">✨ AI 智能拆解</text>
			<text class="ai-body">在食谱或运动页输入名称（如“番茄牛腩”“标准俯卧撑”），AI 会帮你整理用料、步骤或动作要点，预览确认后再存入自己的库。AI 内容仅供参考，请结合自身情况核对。</text>
		</view>

		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';

export default {
	computed: {
		life() {
			return useLifeStore();
		},
		weekRateText() {
			return Math.round(this.life.weekRate * 100) + '%';
		},
	},
	onShow() {
		if (!this.life.loaded) this.life.load();
	},
	methods: {
		go(url) {
			uni.navigateTo({ url });
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx;
}
.hero {
	padding: 16rpx 8rpx 24rpx;
	display: flex;
	flex-direction: column;
}
.hero-title {
	font-size: 42rpx;
	font-weight: 800;
	color: #1f2937;
}
.hero-sub {
	font-size: 24rpx;
	color: $text-3;
	margin-top: 10rpx;
}
.entry {
	display: flex;
	align-items: center;
	background: #ffffff;
	border-radius: 30rpx;
	padding: 30rpx 28rpx;
	margin-bottom: 22rpx;
	box-shadow: 0 8rpx 28rpx rgba(31, 45, 80, 0.05);
}
.ico {
	width: 92rpx;
	height: 92rpx;
	border-radius: 26rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 24rpx;
}
.ico text {
	font-size: 44rpx;
}
.ico.food {
	background: rgba(244, 63, 94, 0.1);
}
.ico.sport {
	background: rgba(34, 197, 94, 0.12);
}
.ico.rest {
	background: rgba(99, 102, 241, 0.12);
}
.txt {
	flex: 1;
	display: flex;
	flex-direction: column;
}
.t {
	font-size: 30rpx;
	font-weight: 700;
	color: #1f2937;
}
.s {
	font-size: 23rpx;
	color: $text-3;
	margin-top: 8rpx;
}
.arrow {
	font-size: 40rpx;
	color: #c2c8d4;
}
.ai-tip {
	margin-top: 8rpx;
	background: linear-gradient(135deg, rgba(79, 110, 247, 0.08), rgba(56, 189, 248, 0.08));
}
.ai-title {
	display: block;
	font-size: 28rpx;
	font-weight: 700;
	color: $brand-primary;
	margin-bottom: 12rpx;
}
.ai-body {
	font-size: 24rpx;
	line-height: 1.7;
	color: $text-2;
}
</style>
