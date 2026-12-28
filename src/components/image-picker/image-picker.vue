<template>
	<view class="ip">
		<view class="ip-grid">
			<view v-for="(src, i) in list" :key="i" class="ip-cell">
				<image class="ip-pic" :src="src" mode="aspectFill" @click="onPreview(i)" />
				<view v-if="i === 0" class="ip-cover"><text>封面</text></view>
				<view class="ip-del" @click.stop="onRemove(i)"><text>×</text></view>
			</view>

			<view v-if="list.length < max" class="ip-add" @click="onAdd">
				<text class="ip-plus">＋</text>
				<text class="ip-text">添加图片</text>
			</view>
		</view>

		<!-- 联网图库搜索面板 -->
		<view v-if="online" class="os-panel">
			<view class="os-bar">
				<input
					v-model="keyword"
					class="os-input"
					placeholder="搜索配图，如：番茄炒蛋 / 跑步"
					placeholder-class="os-ph"
					confirm-type="search"
					@confirm="doSearch(true)"
				/>
				<view class="os-go" :class="{ disabled: searching }" @click="doSearch(true)">搜索</view>
			</view>

			<scroll-view scroll-y class="os-scroll" lower-threshold="80" @scrolltolower="loadMore">
				<view v-if="results.length" class="os-grid">
					<view v-for="p in results" :key="p.source + p.id" class="os-cell" @click="pickOnline(p)">
						<image class="os-img" :src="p.thumb" mode="aspectFill" lazy-load />
						<view class="os-pick">＋</view>
					</view>
				</view>

				<view v-if="searching" class="os-status">搜索中…</view>
				<view v-else-if="errorMsg" class="os-status err">{{ errorMsg }}</view>
				<view v-else-if="searched && !results.length" class="os-status">
					没有找到相关图片，试试更短的关键词或英文。
				</view>
				<view v-else-if="!searched" class="os-status">输入菜名或运动名，从免费正版图库选图。</view>

				<view v-if="hasMore && results.length && !searching" class="os-more" @click="loadMore">
					加载更多
				</view>
			</scroll-view>

			<view class="os-foot">
				<text class="os-attr">图片来自 {{ provider || 'Pixabay / Pexels' }}，点击即可添加</text>
				<text class="os-hide" @click="online = false">收起</text>
			</view>
		</view>
	</view>
</template>

<script>
import { chooseLocalImages, previewImages, isNetworkUrl } from '@/utils/file.js';
import { searchOnlineImages } from '@/services/image-search.js';

/**
 * 生活库通用图片选择器（美食 / 运动）。
 * 仅维护字符串数组（本地持久路径或网络 URL），通过 change 事件回传，
 * 不直接读写 store，方便父组件在保存时统一入库。
 * 来源：拍照/相册、联网正版图库（云函数代理）、网络图片链接。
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
		// 父页面可传入菜名/运动名作为搜索默认词
		suggestKeyword: {
			type: String,
			default: '',
		},
	},
	data() {
		return {
			online: false,
			keyword: '',
			results: [],
			page: 1,
			hasMore: false,
			provider: '',
			searched: false,
			searching: false,
			loadingMore: false,
			errorMsg: '',
		};
	},
	computed: {
		list() {
			return Array.isArray(this.images) ? this.images : [];
		},
	},
	methods: {
		emitChange(next) {
			this.$emit('change', next);
		},
		onAdd() {
			uni.showActionSheet({
				itemList: ['拍照 / 相册', '联网搜索图片', '添加网络图片链接'],
				success: (res) => {
					if (res.tapIndex === 0) this.chooseAlbum();
					else if (res.tapIndex === 1) this.openOnline();
					else if (res.tapIndex === 2) this.promptUrl();
				},
			});
		},
		async chooseAlbum() {
			const remain = this.max - this.list.length;
			if (remain <= 0) {
				uni.showToast({ title: `最多 ${this.max} 张`, icon: 'none' });
				return;
			}
			try {
				const paths = await chooseLocalImages(remain);
				if (paths && paths.length) {
					this.emitChange(this.list.concat(paths));
				}
			} catch (e) {
				if (e && e.errMsg && e.errMsg.indexOf('cancel') === -1) {
					uni.showToast({ title: '选择图片失败', icon: 'none' });
				}
			}
		},
		openOnline() {
			this.online = true;
			if (!this.keyword && this.suggestKeyword) {
				this.keyword = String(this.suggestKeyword);
			}
		},
		async doSearch(reset) {
			const query = (this.keyword || '').trim();
			if (!query) {
				uni.showToast({ title: '请输入关键词', icon: 'none' });
				return;
			}
			if (this.searching || this.loadingMore) return;

			if (reset) {
				this.page = 1;
				this.searching = true;
			} else {
				this.loadingMore = true;
			}
			this.errorMsg = '';
			try {
				const res = await searchOnlineImages({ query, page: this.page, perPage: 30 });
				const incoming = res.images || [];
				this.results = reset ? incoming : this.results.concat(incoming);
				this.hasMore = !!res.hasMore;
				this.provider = res.provider || '';
				this.searched = true;
			} catch (e) {
				this.errorMsg = (e && e.message) || '搜索失败，请稍后重试。';
				if (e && e.code === 'NO_KEY') {
					uni.showModal({
						title: '图库未配置',
						content: this.errorMsg,
						showCancel: false,
						confirmText: '知道了',
					});
				}
			} finally {
				this.searching = false;
				this.loadingMore = false;
			}
		},
		loadMore() {
			if (!this.hasMore || this.searching || this.loadingMore) return;
			this.page += 1;
			this.doSearch(false);
		},
		pickOnline(p) {
			if (this.list.length >= this.max) {
				uni.showToast({ title: `最多 ${this.max} 张`, icon: 'none' });
				return;
			}
			if (!p || !p.url) return;
			this.emitChange(this.list.concat([p.url]));
			uni.showToast({ title: '已添加，可继续选择', icon: 'none' });
		},
		promptUrl() {
			uni.showModal({
				title: '网络图片链接',
				editable: true,
				placeholderText: 'https://...',
				success: (r) => {
					if (!r.confirm) return;
					const url = (r.content || '').trim();
					if (!url) return;
					if (!isNetworkUrl(url)) {
						uni.showToast({ title: '请输入 http(s) 图片地址', icon: 'none' });
						return;
					}
					if (this.list.length >= this.max) {
						uni.showToast({ title: `最多 ${this.max} 张`, icon: 'none' });
						return;
					}
					this.emitChange(this.list.concat([url]));
				},
			});
		},
		onRemove(i) {
			uni.showModal({
				title: '移除图片',
				content: '仅从本条记录移除，不会删除手机相册中的原图。',
				success: (r) => {
					if (!r.confirm) return;
					const next = this.list.slice();
					next.splice(i, 1);
					this.emitChange(next);
				},
			});
		},
		onPreview(i) {
			previewImages(this.list, this.list[i]);
		},
	},
};
</script>

<style lang="scss" scoped>
.ip-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 16rpx;
}
.ip-cell,
.ip-add {
	position: relative;
	width: 150rpx;
	height: 150rpx;
	border-radius: 16rpx;
	overflow: hidden;
}
.ip-pic {
	width: 100%;
	height: 100%;
	display: block;
	background: #f2f2f2;
}
.ip-cover {
	position: absolute;
	left: 0;
	bottom: 0;
	padding: 2rpx 12rpx;
	font-size: 20rpx;
	color: #fff;
	background: rgba(0, 0, 0, 0.5);
	border-top-right-radius: 12rpx;
}
.ip-del {
	position: absolute;
	top: 4rpx;
	right: 4rpx;
	width: 36rpx;
	height: 36rpx;
	line-height: 32rpx;
	text-align: center;
	font-size: 28rpx;
	color: #fff;
	background: rgba(0, 0, 0, 0.55);
	border-radius: 50%;
}
.ip-add {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	border: 2rpx dashed #cfcfcf;
	background: #fafafa;
	color: #999;
}
.ip-plus {
	font-size: 44rpx;
	line-height: 1;
}
.ip-text {
	font-size: 22rpx;
}

/* 联网搜索面板 */
.os-panel {
	margin-top: 18rpx;
	border: 1rpx solid #eee;
	border-radius: 16rpx;
	padding: 16rpx;
	background: #fcfcfc;
}
.os-bar {
	display: flex;
	align-items: center;
	gap: 12rpx;
}
.os-input {
	flex: 1;
	height: 68rpx;
	padding: 0 20rpx;
	font-size: 26rpx;
	background: #fff;
	border: 1rpx solid #e5e5e5;
	border-radius: 34rpx;
}
.os-ph {
	color: #b5b5b5;
}
.os-go {
	flex-shrink: 0;
	height: 68rpx;
	line-height: 68rpx;
	padding: 0 28rpx;
	font-size: 26rpx;
	color: #fff;
	background: #4c8bf5;
	border-radius: 34rpx;
}
.os-go.disabled {
	opacity: 0.6;
}
.os-scroll {
	margin-top: 14rpx;
	height: 440rpx;
}
.os-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 12rpx;
}
.os-cell {
	position: relative;
	width: 208rpx;
	height: 208rpx;
	border-radius: 12rpx;
	overflow: hidden;
}
.os-img {
	width: 100%;
	height: 100%;
	background: #eee;
}
.os-pick {
	position: absolute;
	right: 8rpx;
	bottom: 8rpx;
	width: 40rpx;
	height: 40rpx;
	line-height: 36rpx;
	text-align: center;
	color: #fff;
	font-size: 30rpx;
	background: rgba(0, 0, 0, 0.5);
	border-radius: 50%;
}
.os-status {
	padding: 40rpx 20rpx;
	text-align: center;
	font-size: 24rpx;
	color: #999;
}
.os-status.err {
	color: #e05d5d;
}
.os-more {
	margin: 16rpx auto 8rpx;
	width: 240rpx;
	height: 64rpx;
	line-height: 64rpx;
	text-align: center;
	font-size: 24rpx;
	color: #4c8bf5;
	border: 1rpx solid #cdddff;
	border-radius: 32rpx;
}
.os-foot {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-top: 10rpx;
}
.os-attr {
	font-size: 20rpx;
	color: #b0b0b0;
}
.os-hide {
	font-size: 24rpx;
	color: #888;
	padding: 6rpx 10rpx;
}
</style>
