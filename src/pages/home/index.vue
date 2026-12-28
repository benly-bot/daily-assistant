<template>
	<view class="page">
		<view class="status-space" :style="{ height: statusBarHeight + 'px' }"></view>

		<view class="header">
			<text class="greet">{{ greeting }}</text>
			<text class="date">{{ dateText }}</text>
		</view>

		<!-- 天气卡片 -->
		<view v-if="w.weather" class="weather-hero">
			<view class="wh-top">
				<view class="wh-city">
					<text class="pin-ico">◎</text>
					<text>{{ w.weather.city || w.city }}</text>
				</view>
				<view class="wh-deco" v-html="weatherIcon(w.weather.icon)"></view>
			</view>
			<view class="wh-temp">
				<text class="num">{{ Math.round(w.weather.temperature) }}</text><text class="unit">℃</text>
			</view>
			<text class="wh-phen">{{ w.weather.label }} · 体感 {{ Math.round(w.weather.apparentTemperature) }}℃</text>
			<view class="wh-metrics">
				<view class="wh-metric"><text class="v">{{ w.weather.humidity }}%</text><text class="k">湿度</text></view>
				<view class="wh-metric"><text class="v">{{ w.weather.windSpeed }}</text><text class="k">风速</text></view>
				<view class="wh-metric"><text class="v">{{ rainProb }}%</text><text class="k">降水</text></view>
				<view class="wh-metric"><text class="v">{{ Math.round(w.weather.temperature) }}℃</text><text class="k">气温</text></view>
			</view>
			<text class="wh-cache">{{ cacheText }}</text>
		</view>

		<!-- 加载/失败占位 -->
		<view v-else class="weather-hero loading">
			<text class="loading-text">{{ w.loading ? '天气加载中…' : '天气暂不可用，联网后自动刷新' }}</text>
		</view>

		<!-- 今日建议 -->
		<view class="sec-title"><text>今日建议</text><text class="tip">仅供参考</text></view>
		<view class="app-card">
			<view v-for="(a, i) in advices" :key="i" class="advice" :class="{ last: i === advices.length - 1 }">
				<view class="adv-ico" :style="{ color: iconColors[i], background: iconBgs[i] }">
					<text class="adv-emoji">{{ icons[i] }}</text>
				</view>
				<view class="adv-txt">
					<text class="t">{{ a.title }}</text>
					<text class="c">{{ a.content }}</text>
					<text class="basis">{{ a.basis }}</text>
				</view>
			</view>
		</view>

		<!-- 生活库入口 -->
		<view class="sec-title">
			<text>生活库</text><text class="more" @click="goPage('/pages/life/index')">全部 ›</text>
		</view>
		<view class="app-card life-grid">
			<view class="life-item" @click="goPage('/pages/recipe/list')">
				<view class="life-ico food"><text>🍳</text></view>
				<text class="life-name">美食</text>
				<text class="life-sub">食谱做法</text>
			</view>
			<view class="life-item" @click="goPage('/pages/exercise/list')">
				<view class="life-ico sport"><text>🏃</text></view>
				<text class="life-name">运动</text>
				<text class="life-sub">动作计划</text>
			</view>
			<view class="life-item" @click="goPage('/pages/routine/index')">
				<view class="life-ico rest"><text>🌙</text></view>
				<text class="life-name">作息</text>
				<text class="life-sub">打卡调整</text>
			</view>
		</view>

		<!-- 今日计划摘要 -->
		<view class="sec-title">
			<text>今日计划</text><text class="more" @click="goPlan">全部 {{ taskStore.todayUndoneCount }} 条 ›</text>
		</view>
		<view class="app-card plan-card">
			<view v-if="taskStore.todayTasks.length">
				<view v-for="t in taskStore.todayTasks.slice(0, 3)" :key="t.id" class="mini-task"
					@click="goEdit(t)">
					<text class="mini-time">{{ t.time }}</text>
					<text class="mini-title">{{ t.title }}</text>
					<text class="mini-tag" :class="t.tag">{{ tagName[t.tag] }}</text>
				</view>
			</view>
			<text v-else class="empty-text">今天暂无待办</text>
		</view>

		<!-- 今日提醒 -->
		<view class="sec-title"><text>今日提醒</text></view>
		<view class="app-card">
			<view v-if="taskStore.todayReminders.length">
				<view v-for="(t, i) in taskStore.todayReminders" :key="t.id" class="remind"
					:class="{ last: i === taskStore.todayReminders.length - 1 }">
					<text class="bell">🔔</text>
					<view class="remind-txt">
						<text class="r-title">{{ t.title }}</text>
						<text class="r-time">{{ t.time }} · {{ t.repeat }}</text>
					</view>
				</view>
			</view>
			<text v-else class="empty-text">今日暂无提醒</text>
		</view>

		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useWeatherStore } from '@/stores/weather.js';
import { useTaskStore } from '@/stores/task.js';
import { useProfileStore } from '@/stores/profile.js';
import { generateAdvices } from '@/utils/advice.js';

export default {
	data() {
		return {
			statusBarHeight: 20,
			greeting: '',
			dateText: '',
			tagName: { work: '工作', life: '生活', health: '健康', grow: '成长' },
			icons: ['👕', '☂', '💧'],
			iconColors: ['#4F6EF7', '#22C55E', '#F43F5E'],
			iconBgs: ['rgba(79,110,247,.12)', 'rgba(34,197,94,.12)', 'rgba(244,63,94,.1)'],
		};
	},
	computed: {
		w() {
			return useWeatherStore();
		},
		taskStore() {
			return useTaskStore();
		},
		profileStore() {
			return useProfileStore();
		},
		advices() {
			return generateAdvices(this.w.weather, this.profileStore.profile);
		},
		rainProb() {
			const d = this.w.weather && this.w.weather.daily;
			return d && d[0] ? d[0].rainProbability : 0;
		},
		cacheText() {
			const t = new Date(this.w.updatedAt);
			const hh = String(t.getHours()).padStart(2, '0');
			const mm = String(t.getMinutes()).padStart(2, '0');
			return (this.w.fromCache ? '本地缓存 · ' : '实时更新 · ') + `更新于 ${hh}:${mm}`;
		},
	},
	onLoad() {
		const info = uni.getSystemInfoSync();
		this.statusBarHeight = info.statusBarHeight || 20;
		const h = new Date().getHours();
		this.greeting = h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
		const now = new Date();
		const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
		this.dateText = `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`;

		this.w.init();
		if (!this.profileStore.loaded) this.profileStore.load();
		if (!this.taskStore.loaded) this.taskStore.load();
	},
	onShow() {
		// 回到前台：缓存过期则刷新
		if (this.w.weather && !this.w.isFresh) this.w.refreshByCity(this.w.city);
	},
	methods: {
		weatherIcon(type) {
			const white = 'stroke="#fff"';
			const base = `fill="none" ${white} stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
			const map = {
				sun: `<svg width="58" height="58" viewBox="0 0 24 24" ${base}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
				cloud: `<svg width="60" height="60" viewBox="0 0 24 24" ${base}><path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.6 1.5A4 4 0 0 0 6 19z"/></svg>`,
				rain: `<svg width="60" height="60" viewBox="0 0 24 24" ${base}><path d="M20 16.2A5 5 0 0 0 18 6.5a6 6 0 0 0-11.5 1A4 4 0 0 0 6 16"/><path d="M8 19v2M12 19v2M16 19v2"/></svg>`,
				snow: `<svg width="60" height="60" viewBox="0 0 24 24" ${base}><path d="M20 16.2A5 5 0 0 0 18 6.5a6 6 0 0 0-11.5 1A4 4 0 0 0 6 16"/><path d="M8 19v2M12 19v2M16 19v2"/></svg>`,
				fog: `<svg width="60" height="60" viewBox="0 0 24 24" ${base}><path d="M3 8h18M3 12h14M3 16h18M5 20h12"/></svg>`,
				storm: `<svg width="60" height="60" viewBox="0 0 24 24" ${base}><path d="M17.5 15a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.6 1.5A4 4 0 0 0 6 15"/><path d="M13 13l-2 4h3l-2 4"/></svg>`,
			};
			return map[type] || map.cloud;
		},
		goPlan() {
			uni.switchTab({ url: '/pages/plan/index' });
		},
		goPage(url) {
			uni.navigateTo({ url });
		},
		goEdit(t) {
			uni.navigateTo({ url: `/pages/task/edit?id=${t.id}` });
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 0 32rpx;
}
.header {
	padding: 20rpx 8rpx 24rpx;
	display: flex;
	flex-direction: column;
}
.greet {
	font-size: 44rpx;
	font-weight: 700;
}
.date {
	font-size: 26rpx;
	color: $text-2;
	margin-top: 8rpx;
}
.weather-hero {
	background: linear-gradient(135deg, #4f6ef7, #38bdf8);
	border-radius: 36rpx;
	padding: 36rpx;
	color: #ffffff;
	display: flex;
	flex-direction: column;
	box-shadow: 0 18rpx 40rpx rgba(79, 110, 247, 0.32);
}
.weather-hero.loading {
	height: 320rpx;
	justify-content: center;
	align-items: center;
}
.loading-text {
	color: #ffffff;
	font-size: 26rpx;
}
.wh-top {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
}
.wh-city {
	display: flex;
	align-items: center;
}
.pin-ico {
	margin-right: 8rpx;
}
.wh-temp {
	display: flex;
	align-items: flex-start;
	margin-top: 12rpx;
}
.wh-temp .num {
	font-size: 96rpx;
	font-weight: 700;
	line-height: 1;
}
.wh-temp .unit {
	font-size: 36rpx;
	margin-top: 10rpx;
}
.wh-phen {
	font-size: 26rpx;
	opacity: 0.95;
	margin-top: 6rpx;
}
.wh-metrics {
	display: flex;
	margin-top: 28rpx;
}
.wh-metric {
	flex: 1;
	background: rgba(255, 255, 255, 0.18);
	border-radius: 20rpx;
	padding: 16rpx 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	margin-right: 12rpx;
}
.wh-metric:last-child {
	margin-right: 0;
}
.wh-metric .v {
	font-size: 26rpx;
	font-weight: 700;
}
.wh-metric .k {
	font-size: 20rpx;
	opacity: 0.9;
	margin-top: 4rpx;
}
.wh-cache {
	font-size: 20rpx;
	opacity: 0.85;
	margin-top: 20rpx;
}
.sec-title {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin: 32rpx 8rpx 16rpx;
}
.sec-title text {
	font-size: 30rpx;
	font-weight: 700;
}
.tip,
.more {
	font-size: 22rpx !important;
	color: $text-3 !important;
	font-weight: 500 !important;
}
.more {
	color: $brand-primary !important;
}
.advice {
	display: flex;
	padding: 16rpx 0;
	border-bottom: 2rpx solid $border-line;
}
.advice.last {
	border-bottom: none;
}
.adv-ico {
	width: 76rpx;
	height: 76rpx;
	border-radius: 22rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 22rpx;
}
.adv-emoji {
	font-size: 34rpx;
}
.adv-txt {
	flex: 1;
	display: flex;
	flex-direction: column;
}
.adv-txt .t {
	font-size: 28rpx;
	font-weight: 700;
}
.adv-txt .c {
	font-size: 25rpx;
	color: $text-2;
	margin-top: 6rpx;
	line-height: 1.5;
}
.adv-txt .basis {
	font-size: 20rpx;
	color: $text-3;
	margin-top: 6rpx;
}
.plan-card {
	padding: 8rpx 28rpx;
}
.mini-task {
	display: flex;
	align-items: center;
	padding: 18rpx 0;
}
.mini-time {
	font-size: 24rpx;
	color: $text-2;
	width: 90rpx;
}
.mini-title {
	flex: 1;
	font-size: 27rpx;
	font-weight: 600;
}
.mini-tag {
	font-size: 20rpx;
	padding: 4rpx 14rpx;
	border-radius: 20rpx;
}
.mini-tag.work {
	color: $tag-work;
	background: rgba(79, 110, 247, 0.1);
}
.mini-tag.life {
	color: $tag-life;
	background: rgba(34, 197, 94, 0.12);
}
.mini-tag.health {
	color: $tag-health;
	background: rgba(244, 63, 94, 0.1);
}
.mini-tag.grow {
	color: $tag-grow;
	background: rgba(168, 85, 247, 0.12);
}
.remind {
	display: flex;
	align-items: center;
	padding: 16rpx 0;
	border-bottom: 2rpx solid $border-line;
}
.remind.last {
	border-bottom: none;
}
.bell {
	font-size: 32rpx;
	margin-right: 20rpx;
}
.remind-txt {
	display: flex;
	flex-direction: column;
}
.r-title {
	font-size: 27rpx;
	font-weight: 600;
}
.r-time {
	font-size: 22rpx;
	color: $text-3;
	margin-top: 4rpx;
}
.empty-text {
	font-size: 25rpx;
	color: $text-3;
	padding: 20rpx 0;
}
.life-grid {
	display: flex;
	padding: 30rpx 12rpx;
}
.life-item {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
}
.life-ico {
	width: 92rpx;
	height: 92rpx;
	border-radius: 28rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 14rpx;
}
.life-ico text {
	font-size: 44rpx;
}
.life-ico.food {
	background: rgba(244, 63, 94, 0.1);
}
.life-ico.sport {
	background: rgba(34, 197, 94, 0.12);
}
.life-ico.rest {
	background: rgba(99, 102, 241, 0.12);
}
.life-name {
	font-size: 27rpx;
	font-weight: 700;
}
.life-sub {
	font-size: 21rpx;
	color: $text-3;
	margin-top: 6rpx;
}
</style>
