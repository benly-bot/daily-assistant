<template>
	<view class="page">
		<!-- 用户区 -->
		<view class="user-card">
			<view class="avatar">
				<text class="avatar-text">{{ avatarText }}</text>
			</view>
			<view class="user-info">
				<text class="nickname">{{ profile.nickname || '未设置档案' }}</text>
				<text class="sub">{{ profile.city || '无锡' }} · {{ profile.body || '适中' }}</text>
			</view>
			<view class="edit-entry" @click="goProfile"><text>编辑</text></view>
		</view>

		<!-- 数据统计 -->
		<view class="stats">
			<view class="stat">
				<text class="num">{{ taskStore.doneTasks.length }}</text>
				<text class="k">已完成待办</text>
			</view>
			<view class="stat">
				<text class="num">{{ noteStore.noteCount }}</text>
				<text class="k">记录条数</text>
			</view>
			<view class="stat">
				<text class="num">{{ noteStore.imageCount }}</text>
				<text class="k">图片数量</text>
			</view>
		</view>

		<!-- 生活库 -->
		<view class="menu">
			<view class="menu-item" @click="goPage('/pages/recipe/list')">
				<text class="menu-ico">🍳</text>
				<text class="menu-label">我的食谱</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goPage('/pages/exercise/list')">
				<text class="menu-ico">🏃</text>
				<text class="menu-label">运动库</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goPage('/pages/routine/index')">
				<text class="menu-ico">🌙</text>
				<text class="menu-label">作息规划</text>
				<text class="menu-arrow">›</text>
			</view>
		</view>

		<!-- 功能列表 -->
		<view class="menu">
			<view class="menu-item" @click="goProfile">
				<text class="menu-ico">👤</text>
				<text class="menu-label">个人档案</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="showStorage">
				<text class="menu-ico">💾</text>
				<text class="menu-label">数据与存储</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goPage('/pages/cloud/sync')">
				<text class="menu-ico">☁️</text>
				<text class="menu-label">云备份与多端同步</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="showAbout">
				<text class="menu-ico">ℹ️</text>
				<text class="menu-label">关于应用</text>
				<text class="menu-arrow">›</text>
			</view>
		</view>

		<text class="local-note">数据默认仅保存在本设备；如需换机或多端使用，可在「云备份与多端同步」中手动备份（按微信账号隔离）</text>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useProfileStore } from '@/stores/profile.js';
import { useTaskStore } from '@/stores/task.js';
import { useNoteStore } from '@/stores/note.js';

export default {
	computed: {
		profileStore() {
			return useProfileStore();
		},
		profile() {
			return this.profileStore.profile;
		},
		taskStore() {
			return useTaskStore();
		},
		noteStore() {
			return useNoteStore();
		},
		avatarText() {
			const n = this.profile.nickname;
			return n ? n.slice(0, 1) : '我';
		},
	},
	onLoad() {
		if (!this.profileStore.loaded) this.profileStore.load();
		if (!this.taskStore.loaded) this.taskStore.load();
		if (!this.noteStore.loaded) this.noteStore.load();
	},
	onShow() {
		this.taskStore.load();
		this.noteStore.load();
	},
	methods: {
		goProfile() {
			uni.navigateTo({ url: '/pages/profile/edit' });
		},
		goPage(url) {
			uni.navigateTo({ url });
		},
		showStorage() {
			uni.showModal({
				title: '数据与存储',
				content: 'V1 数据保存在本机：App 端为应用私有目录下的 SQLite 数据库与图片文件；卸载应用会同时清除。建议后续版本提供导出备份。',
				showCancel: false,
				confirmText: '知道了',
			});
		},
		showAbout() {
			uni.showModal({
				title: '关于',
				content: '个人日常助手 V1.0.0\n本地计划提醒 · 天气建议 · 图文记录\n天气数据来自 Open-Meteo',
				showCancel: false,
				confirmText: '知道了',
			});
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx;
}
.user-card {
	background: linear-gradient(135deg, #4f6ef7, #38bdf8);
	border-radius: 32rpx;
	padding: 36rpx;
	display: flex;
	align-items: center;
}
.avatar {
	width: 110rpx;
	height: 110rpx;
	border-radius: 50%;
	background: rgba(255, 255, 255, 0.25);
	display: flex;
	align-items: center;
	justify-content: center;
}
.avatar-text {
	color: #ffffff;
	font-size: 46rpx;
	font-weight: 700;
}
.user-info {
	flex: 1;
	margin-left: 24rpx;
	display: flex;
	flex-direction: column;
}
.nickname {
	color: #ffffff;
	font-size: 34rpx;
	font-weight: 700;
}
.sub {
	color: rgba(255, 255, 255, 0.9);
	font-size: 24rpx;
	margin-top: 8rpx;
}
.edit-entry {
	background: rgba(255, 255, 255, 0.22);
	padding: 12rpx 26rpx;
	border-radius: 24rpx;
}
.edit-entry text {
	color: #ffffff;
	font-size: 24rpx;
}
.stats {
	display: flex;
	background: #ffffff;
	border-radius: 28rpx;
	padding: 30rpx 0;
	margin-top: 24rpx;
}
.stat {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
}
.stat .num {
	font-size: 40rpx;
	font-weight: 700;
	color: $brand-primary;
}
.stat .k {
	font-size: 22rpx;
	color: $text-3;
	margin-top: 8rpx;
}
.menu {
	background: #ffffff;
	border-radius: 28rpx;
	margin-top: 24rpx;
	padding: 0 28rpx;
}
.menu-item {
	display: flex;
	align-items: center;
	padding: 28rpx 0;
	border-bottom: 2rpx solid $border-line;
}
.menu-item:last-child {
	border-bottom: none;
}
.menu-ico {
	font-size: 34rpx;
	margin-right: 20rpx;
}
.menu-label {
	flex: 1;
	font-size: 28rpx;
}
.menu-arrow {
	font-size: 36rpx;
	color: $text-3;
}
.local-note {
	display: block;
	text-align: center;
	font-size: 21rpx;
	color: $text-3;
	margin-top: 36rpx;
}
</style>
