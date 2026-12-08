<template>
	<view class="page">
		<!-- 视图切换 -->
		<view class="seg">
			<view class="seg-item" :class="{ on: view === 'timeline' }" @click="view = 'timeline'">
				<text>时间线</text>
			</view>
			<view class="seg-item" :class="{ on: view === 'wall' }" @click="view = 'wall'">
				<text>相册墙</text>
			</view>
		</view>

		<!-- 时间线 -->
		<view v-if="view === 'timeline'">
			<view v-for="g in noteStore.groupedNotes" :key="g.date" class="group">
				<view class="group-date">
					<text class="d">{{ friendly(g.date) }}</text>
					<text class="w">星期{{ weekday(g.date) }}</text>
				</view>
				<view v-for="n in g.items" :key="n.id" class="note-card" @click="goDetail(n.id)">
					<view class="note-head">
						<text v-if="n.mood" class="mood">{{ n.mood }}</text>
						<text class="note-title">{{ n.title || '未命名记录' }}</text>
					</view>
					<text v-if="n.content" class="note-content">{{ n.content }}</text>
					<view v-if="n.images.length" class="thumbs">
						<image v-for="(img, i) in n.images.slice(0, 4)" :key="i" :src="img"
							class="thumb" mode="aspectFill" />
						<view v-if="n.images.length > 4" class="thumb more-thumb">
							<text>+{{ n.images.length - 4 }}</text>
						</view>
					</view>
					<view v-if="n.location" class="note-loc">
						<text class="loc-ico">◎</text><text>{{ n.location }}</text>
					</view>
				</view>
			</view>
			<view v-if="!noteStore.noteCount" class="empty">
				<text class="empty-emoji">📝</text>
				<text class="empty-text">还没有记录，点击右下角开始写第一条</text>
			</view>
		</view>

		<!-- 相册墙 -->
		<view v-else class="wall">
			<view v-if="noteStore.allImages.length" class="wall-grid">
				<view v-for="(img, i) in noteStore.allImages" :key="i" class="wall-cell"
					@click="goDetail(img.noteId)">
					<image :src="img.path" class="wall-img" mode="aspectFill" />
				</view>
			</view>
			<view v-else class="empty">
				<text class="empty-emoji">🖼️</text>
				<text class="empty-text">还没有图片，去添加带图的记录吧</text>
			</view>
		</view>

		<!-- 新建悬浮按钮 -->
		<view class="fab" @click="goEdit()">
			<text class="fab-plus">＋</text>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useNoteStore } from '@/stores/note.js';
import { friendlyDate, weekdayCN } from '@/utils/date.js';

export default {
	data() {
		return {
			view: 'timeline',
		};
	},
	computed: {
		noteStore() {
			return useNoteStore();
		},
	},
	onLoad() {
		if (!this.noteStore.loaded) this.noteStore.load();
	},
	onShow() {
		if (this.noteStore.loaded) this.noteStore.load();
	},
	methods: {
		friendly: (d) => friendlyDate(d),
		weekday: (d) => weekdayCN(d),
		goDetail(id) {
			uni.navigateTo({ url: `/pages/note/detail?id=${id}` });
		},
		goEdit() {
			uni.navigateTo({ url: '/pages/note/edit' });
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
	background: #ffffff;
	border-radius: 24rpx;
	padding: 8rpx;
	margin-bottom: 24rpx;
}
.seg-item {
	flex: 1;
	text-align: center;
	padding: 16rpx 0;
	border-radius: 18rpx;
	font-size: 27rpx;
	color: $text-2;
}
.seg-item.on {
	background: $brand-primary;
	color: #ffffff;
	font-weight: 700;
}
.group-date {
	display: flex;
	align-items: baseline;
	margin: 24rpx 8rpx 14rpx;
}
.group-date .d {
	font-size: 28rpx;
	font-weight: 700;
}
.group-date .w {
	font-size: 22rpx;
	color: $text-3;
	margin-left: 14rpx;
}
.note-card {
	background: #ffffff;
	border-radius: 28rpx;
	padding: 28rpx;
	margin-bottom: 20rpx;
}
.note-head {
	display: flex;
	align-items: center;
}
.mood {
	font-size: 34rpx;
	margin-right: 12rpx;
}
.note-title {
	font-size: 30rpx;
	font-weight: 700;
}
.note-content {
	font-size: 26rpx;
	color: $text-2;
	margin-top: 12rpx;
	line-height: 1.6;
}
.thumbs {
	display: flex;
	margin-top: 18rpx;
}
.thumb {
	width: 140rpx;
	height: 140rpx;
	border-radius: 18rpx;
	margin-right: 12rpx;
	background: $bg-page;
}
.more-thumb {
	display: flex;
	align-items: center;
	justify-content: center;
	background: rgba(0, 0, 0, 0.5);
}
.more-thumb text {
	color: #ffffff;
	font-size: 30rpx;
	font-weight: 700;
}
.note-loc {
	display: flex;
	align-items: center;
	margin-top: 16rpx;
	font-size: 22rpx;
	color: $text-3;
}
.loc-ico {
	margin-right: 6rpx;
}
.wall-grid {
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
}
.wall-cell {
	width: 32%;
	margin-bottom: 12rpx;
}
.wall-img {
	width: 100%;
	height: 210rpx;
	border-radius: 18rpx;
	background: $bg-page;
}
.empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 140rpx 0;
}
.empty-emoji {
	font-size: 80rpx;
}
.empty-text {
	font-size: 26rpx;
	color: $text-3;
	margin-top: 20rpx;
}
.fab {
	position: fixed;
	right: 40rpx;
	bottom: 60rpx;
	width: 104rpx;
	height: 104rpx;
	border-radius: 50%;
	background: $brand-primary;
	display: flex;
	align-items: center;
	justify-content: center;
	box-shadow: 0 12rpx 28rpx rgba(79, 110, 247, 0.4);
}
.fab-plus {
	color: #ffffff;
	font-size: 54rpx;
	line-height: 1;
}
</style>
