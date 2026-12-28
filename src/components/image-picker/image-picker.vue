<template>
	<view class="ip-grid">
		<view v-for="(src, i) in images" :key="i" class="ip-cell">
			<image class="ip-pic" :src="src" mode="aspectFill" @click="onPreview(i)" />
			<view v-if="i === 0" class="ip-cover"><text>封面</text></view>
			<view class="ip-del" @click.stop="onRemove(i)"><text>×</text></view>
		</view>

		<view v-if="images.length < max" class="ip-add" @click="onAdd">
			<text class="ip-plus">＋</text>
			<text class="ip-text">添加图片</text>
		</view>
	</view>
</template>

<script>
import { chooseLocalImages, previewImages, isNetworkUrl } from '@/utils/file.js';

/**
 * 生活库通用图片选择器（美食 / 运动）。
 * 仅维护字符串数组（本地持久路径或网络 URL），通过 change 事件回传，
 * 不直接读写 store，方便父组件在保存时统一入库。
 */
export default {
	name: 'ImagePicker',
	props: {
		images: {
			type: Array,
			default: () => [],
		},
		max: {
			type: Number,
			default: 9,
		},
	},
	methods: {
		onAdd() {
			uni.showActionSheet({
				itemList: ['拍照 / 相册', '添加网络图片链接'],
				success: (r) => {
					if (r.tapIndex === 0) this.chooseAlbum();
					else if (r.tapIndex === 1) this.promptUrl();
				},
			});
		},
		async chooseAlbum() {
			const remain = this.max - this.images.length;
			if (remain <= 0) return;
			uni.showLoading({ title: '处理图片…', mask: true });
			try {
				const paths = await chooseLocalImages(remain);
				if (paths && paths.length) {
					const next = this.images.concat(paths).slice(0, this.max);
					this.$emit('change', next);
				}
			} finally {
				uni.hideLoading();
			}
		},
		promptUrl() {
			// 微信基础库支持可输入弹窗；不支持的端会走 fail，给出提示。
			if (uni.showModal) {
				uni.showModal({
					title: '添加网络图片',
					editable: true,
					placeholderText: '粘贴图片地址（https://…）',
					confirmText: '添加',
					success: (r) => {
						if (!r.confirm) return;
						const url = String(r.content || '').trim();
						if (!url) return;
						if (!isNetworkUrl(url)) {
							uni.showToast({ title: '请输入 http(s) 图片链接', icon: 'none' });
							return;
						}
						if (this.images.length >= this.max) return;
						this.$emit('change', this.images.concat(url).slice(0, this.max));
					},
					fail: () => {
						uni.showToast({ title: '当前端不支持输入框，请粘贴到微信后重试', icon: 'none' });
					},
				});
			}
		},
		onRemove(i) {
			// 仅从待保存列表移除；物理文件不在此时删除，避免用户取消编辑却删掉原图。
			const next = this.images.slice();
			next.splice(i, 1);
			this.$emit('change', next);
		},
		onPreview(i) {
			previewImages(this.images, i);
		},
	},
};
</script>

<style lang="scss" scoped>
.ip-grid {
	display: flex;
	flex-wrap: wrap;
	margin-top: 8rpx;
}
.ip-cell,
.ip-add {
	width: 180rpx;
	height: 180rpx;
	border-radius: 20rpx;
	margin: 0 16rpx 16rpx 0;
}
.ip-cell {
	position: relative;
}
.ip-pic {
	width: 100%;
	height: 100%;
	border-radius: 20rpx;
	background: #eef1f6;
}
.ip-cover {
	position: absolute;
	left: 0;
	bottom: 0;
	padding: 2rpx 12rpx;
	border-radius: 0 0 0 20rpx;
	background: rgba(0, 0, 0, 0.55);
}
.ip-cover text {
	color: #ffffff;
	font-size: 18rpx;
	line-height: 1.6;
}
.ip-del {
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
.ip-del text {
	color: #ffffff;
	font-size: 28rpx;
	line-height: 1;
}
.ip-add {
	background: #f6f8fc;
	border: 2rpx dashed #cbd2e0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
}
.ip-plus {
	font-size: 46rpx;
	color: #9aa3b2;
	line-height: 1;
}
.ip-text {
	font-size: 21rpx;
	color: #9aa3b2;
	margin-top: 8rpx;
}
</style>
