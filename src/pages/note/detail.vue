<template>
	<view class="page">
		<view v-if="note" class="detail-card">
			<view class="head">
				<text v-if="note.mood" class="mood">{{ note.mood }}</text>
				<text class="title">{{ note.title || '未命名记录' }}</text>
			</view>
			<text class="meta">{{ timeText }}<text v-if="note.location"> · {{ note.location }}</text></text>

			<text v-if="note.content" class="content">{{ note.content }}</text>

			<view v-if="note.images.length" class="images">
				<image v-for="(img, i) in note.images" :key="i" :src="img" class="img"
					mode="widthFix" @click="preview(i)" />
			</view>
		</view>

		<view v-if="note" class="actions">
			<button class="edit-btn" @click="goEdit">编辑</button>
			<button class="delete-btn" @click="remove">删除</button>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useNoteStore } from '@/stores/note.js';

export default {
	data() {
		return {
			noteId: '',
			note: null,
		};
	},
	computed: {
		store() {
			return useNoteStore();
		},
		timeText() {
			if (!this.note) return '';
			const d = new Date(this.note.createdAt);
			const pad = (n) => String(n).padStart(2, '0');
			return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
				`${pad(d.getHours())}:${pad(d.getMinutes())}`;
		},
	},
	onLoad(options) {
		this.noteId = options.id;
		this.note = this.store.findById(this.noteId);
	},
	onShow() {
		// 编辑返回后刷新
		const latest = this.store.findById(this.noteId);
		if (latest) this.note = latest;
	},
	methods: {
		preview(i) {
			uni.previewImage({
				current: i,
				urls: this.note.images,
			});
		},
		goEdit() {
			uni.navigateTo({ url: `/pages/note/edit?id=${this.noteId}` });
		},
		remove() {
			uni.showModal({
				title: '删除记录',
				content: '删除后不可恢复，确定删除吗？',
				confirmColor: '#F43F5E',
				success: async (r) => {
					if (!r.confirm) return;
					await this.store.deleteNote(this.noteId);
					uni.showToast({ title: '已删除', icon: 'success' });
					setTimeout(() => uni.navigateBack(), 500);
				},
			});
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx;
}
.detail-card {
	background: #ffffff;
	border-radius: 28rpx;
	padding: 32rpx;
}
.head {
	display: flex;
	align-items: center;
}
.mood {
	font-size: 40rpx;
	margin-right: 14rpx;
}
.title {
	font-size: 36rpx;
	font-weight: 700;
	flex: 1;
}
.meta {
	font-size: 23rpx;
	color: $text-3;
	margin-top: 14rpx;
}
.content {
	font-size: 29rpx;
	color: $text-1;
	line-height: 1.8;
	margin-top: 24rpx;
}
.images {
	margin-top: 24rpx;
}
.img {
	width: 100%;
	border-radius: 20rpx;
	margin-bottom: 16rpx;
	background: $bg-page;
}
.actions {
	margin-top: 28rpx;
}
.edit-btn {
	background: $brand-primary;
	color: #ffffff;
	border-radius: 28rpx;
	font-size: 30rpx;
}
.delete-btn {
	background: transparent;
	color: #f43f5e;
	font-size: 27rpx;
	margin-top: 8rpx;
}
</style>
