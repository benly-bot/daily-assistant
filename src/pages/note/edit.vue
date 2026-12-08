<template>
	<view class="page">
		<!-- 标题 -->
		<view class="app-card">
			<input class="title-input" v-model="form.title" placeholder="给记录起个标题"
				placeholder-class="ph" maxlength="40" />
		</view>

		<!-- 心情 -->
		<view class="app-card">
			<text class="label">今天的心情</text>
			<view class="moods">
				<view v-for="m in moodOptions" :key="m" class="mood-item"
					:class="{ on: form.mood === m }" @click="form.mood = m">
					<text>{{ m }}</text>
				</view>
			</view>
		</view>

		<!-- 正文 -->
		<view class="app-card">
			<textarea class="content-input" v-model="form.content" placeholder="记录点什么…"
				placeholder-class="ph" maxlength="2000" auto-height />
		</view>

		<!-- 图片 -->
		<view class="app-card">
			<text class="label">图片（{{ images.length }}/9）</text>
			<view class="img-grid">
				<view v-for="(img, i) in images" :key="i" class="img-cell">
					<image :src="img.path" class="img-pic" mode="aspectFill" />
					<view class="img-del" @click="removeImage(i)"><text>×</text></view>
				</view>
				<view v-if="images.length < 9" class="img-add" @click="chooseImage">
					<text class="add-plus">＋</text>
					<text class="add-text">添加</text>
				</view>
			</view>
		</view>

		<!-- 地点 -->
		<view class="app-card">
			<view class="loc-row">
				<text class="loc-label">地点</text>
				<input class="loc-input" v-model="form.location" placeholder="可选"
					placeholder-class="ph" maxlength="30" />
			</view>
		</view>

		<!-- 保存 -->
		<button class="save-btn" :loading="saving" @click="save">保存</button>
		<button v-if="isEdit" class="delete-btn" @click="remove">删除这条记录</button>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useNoteStore } from '@/stores/note.js';

export default {
	data() {
		return {
			isEdit: false,
			noteId: '',
			saving: false,
			form: {
				title: '',
				content: '',
				mood: '',
				location: '',
			},
			// 当前展示图片：{ path, isTemp }
			images: [],
			// 编辑时原始持久化路径，用于计算删除项
			originalPaths: [],
			moodOptions: ['😀', '😌', '😔', '😡', '😴', '🤒'],
		};
	},
	onLoad(options) {
		if (options && options.id) {
			this.isEdit = true;
			this.noteId = options.id;
			uni.setNavigationBarTitle({ title: '编辑记录' });
			const note = useNoteStore().findById(options.id);
			if (note) {
				this.form.title = note.title;
				this.form.content = note.content;
				this.form.mood = note.mood;
				this.form.location = note.location;
				this.images = note.images.map((p) => ({ path: p, isTemp: false }));
				this.originalPaths = [...note.images];
			}
		} else {
			uni.setNavigationBarTitle({ title: '新建记录' });
		}
	},
	methods: {
		chooseImage() {
			uni.chooseImage({
				count: 9 - this.images.length,
				sourceType: ['album', 'camera'],
				success: (res) => {
					const added = res.tempFilePaths.map((p) => ({ path: p, isTemp: true }));
					this.images = this.images.concat(added).slice(0, 9);
				},
			});
		},
		removeImage(i) {
			this.images.splice(i, 1);
		},
		validate() {
			if (!this.form.title.trim() && !this.form.content.trim() && !this.images.length) {
				uni.showToast({ title: '标题、内容或图片至少填写一项', icon: 'none' });
				return false;
			}
			return true;
		},
		async save() {
			if (!this.validate() || this.saving) return;
			this.saving = true;
			const store = useNoteStore();
			try {
				if (this.isEdit) {
					const currentSaved = this.images.filter((i) => !i.isTemp).map((i) => i.path);
					const removePaths = this.originalPaths.filter((p) => !currentSaved.includes(p));
					const addTempImages = this.images.filter((i) => i.isTemp).map((i) => i.path);
					await store.updateNote(this.noteId, {
						title: this.form.title.trim(),
						content: this.form.content.trim(),
						mood: this.form.mood,
						location: this.form.location.trim(),
						addTempImages,
						removePaths,
					});
				} else {
					const tempImages = this.images.map((i) => i.path);
					await store.addNote({
						title: this.form.title.trim(),
						content: this.form.content.trim(),
						mood: this.form.mood,
						location: this.form.location.trim(),
						tempImages,
					});
				}
				uni.showToast({ title: '已保存', icon: 'success' });
				setTimeout(() => uni.navigateBack(), 500);
			} catch (e) {
				uni.showToast({ title: '保存失败，请重试', icon: 'none' });
				console.error('[note edit]', e);
			} finally {
				this.saving = false;
			}
		},
		remove() {
			uni.showModal({
				title: '删除记录',
				content: '删除后不可恢复，确定删除吗？',
				confirmColor: '#F43F5E',
				success: async (r) => {
					if (!r.confirm) return;
					await useNoteStore().deleteNote(this.noteId);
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
.app-card {
	background: #ffffff;
	border-radius: 28rpx;
	padding: 28rpx;
	margin-bottom: 20rpx;
}
.title-input {
	font-size: 34rpx;
	font-weight: 700;
}
.ph {
	color: $text-3;
}
.label {
	font-size: 26rpx;
	color: $text-2;
	font-weight: 600;
}
.moods {
	display: flex;
	margin-top: 18rpx;
}
.mood-item {
	width: 76rpx;
	height: 76rpx;
	border-radius: 50%;
	background: $bg-page;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 18rpx;
	font-size: 36rpx;
}
.mood-item.on {
	background: rgba(79, 110, 247, 0.16);
	border: 3rpx solid $brand-primary;
}
.content-input {
	width: 100%;
	font-size: 28rpx;
	line-height: 1.7;
	min-height: 200rpx;
}
.img-grid {
	display: flex;
	flex-wrap: wrap;
	margin-top: 18rpx;
}
.img-cell,
.img-add {
	width: 180rpx;
	height: 180rpx;
	border-radius: 20rpx;
	margin: 0 16rpx 16rpx 0;
}
.img-cell {
	position: relative;
}
.img-pic {
	width: 100%;
	height: 100%;
	border-radius: 20rpx;
	background: $bg-page;
}
.img-del {
	position: absolute;
	top: -12rpx;
	right: -12rpx;
	width: 40rpx;
	height: 40rpx;
	border-radius: 50%;
	background: rgba(0, 0, 0, 0.6);
	display: flex;
	align-items: center;
	justify-content: center;
}
.img-del text {
	color: #ffffff;
	font-size: 28rpx;
	line-height: 1;
}
.img-add {
	background: $bg-page;
	border: 2rpx dashed #cbd2e0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
}
.add-plus {
	font-size: 48rpx;
	color: $text-3;
	line-height: 1;
}
.add-text {
	font-size: 22rpx;
	color: $text-3;
	margin-top: 8rpx;
}
.loc-row {
	display: flex;
	align-items: center;
}
.loc-label {
	font-size: 27rpx;
	font-weight: 600;
	width: 100rpx;
}
.loc-input {
	flex: 1;
	font-size: 27rpx;
}
.save-btn {
	background: $brand-primary;
	color: #ffffff;
	border-radius: 28rpx;
	font-size: 30rpx;
	margin-top: 12rpx;
}
.delete-btn {
	background: transparent;
	color: #f43f5e;
	font-size: 27rpx;
	margin-top: 8rpx;
}
</style>
