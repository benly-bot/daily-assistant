<template>
	<view class="ip">
		<view class="ip-grid">
			<view v-for="(src, i) in list" :key="i" class="ip-cell">
				<image class="ip-pic" :src="src" mode="aspectFill" @click="onPreview(i)" />
				<view v-if="i === 0" class="ip-cover"><text>封面</text></view>
				<view class="ip-replace" @click.stop="onReplace(i)"><text>换</text></view>
				<view class="ip-del" @click.stop="onRemove(i)"><text>×</text></view>
			</view>

			<view v-if="list.length < max" class="ip-add" @click="onAdd">
				<text class="ip-plus">＋</text>
				<text class="ip-text">添加图片</text>
			</view>
		</view>

		<!-- AI 生成面板 -->
		<view v-if="panel === 'ai'" class="os-panel">
			<view v-if="replaceIndex >= 0" class="replace-tip">
				正在替换第 {{ replaceIndex + 1 }} 张
				<text class="replace-cancel" @click="cancelReplace">取消</text>
			</view>

			<textarea
				v-model="aiPrompt"
				class="ai-input"
				placeholder="描述想要的画面，例如：一盘色泽红亮的番茄炒蛋"
				placeholder-class="os-ph"
				maxlength="800"
				auto-height
			/>

			<view class="ai-actions">
				<view class="os-go" :class="{ disabled: generating }" @click="generate">
					{{ generating ? '生成中…' : 'AI 生成' }}
				</view>
				<text class="os-hide" @click="closePanel">收起</text>
			</view>

			<view v-if="generating" class="os-status">AI 绘制中，通常需要 5~15 秒，请勿关闭页面…</view>
			<view v-else-if="aiError" class="os-status err">{{ aiError }}</view>

			<view v-if="aiUrl && !generating" class="ai-result">
				<image class="ai-img" :src="aiUrl" mode="widthFix" @click="previewAi" />
				<view class="ai-btns">
					<view class="ai-use" @click="useAi">使用这张</view>
					<view class="ai-retry" @click="generate">重新生成</view>
				</view>
			</view>

			<view class="os-foot">
				<text class="os-attr">由 AI 生成，效果仅供参考；也可用相册或链接图替换</text>
			</view>
		</view>

		<!-- 联网图库搜索面板 -->
		<view v-if="panel === 'stock'" class="os-panel">
			<view v-if="replaceIndex >= 0" class="replace-tip">
				正在替换第 {{ replaceIndex + 1 }} 张
				<text class="replace-cancel" @click="cancelReplace">取消</text>
			</view>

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
						<view class="os-pick">{{ replaceIndex >= 0 ? '换' : '＋' }}</view>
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
				<text class="os-attr">图片来自 {{ provider || 'Pixabay / Pexels' }}，点击即可{{ replaceIndex >= 0 ? '替换' : '添加' }}</text>
				<text class="os-hide" @click="closePanel">收起</text>
			</view>
		</view>
	</view>
</template>

<script>
import { chooseLocalImages, previewImages, isNetworkUrl } from '@/utils/file.js';
import { searchOnlineImages } from '@/services/image-search.js';
import { generateImage } from '@/services/image-generate.js';
import {
	uploadLocalImages,
	persistRemoteImage,
	isCloudFileId,
} from '@/services/image-storage.js';

/**
 * 生活库通用图片选择器（美食 / 运动）。
 * 仅维护字符串数组（本地持久路径或网络 URL），通过 change 事件回传，
 * 不直接读写 store，方便父组件在保存时统一入库。
 * 来源：拍照/相册、AI 生成、联网正版图库、网络图片链接；支持替换指定位置。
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
		// 父页面传入菜名/运动名，作为搜索词与 AI 默认描述
		suggestKeyword: {
			type: String,
			default: '',
		},
		// food | sport，决定 AI 提示词模板
		scene: {
			type: String,
			default: 'food',
		},
	},
	data() {
		return {
			// '' | 'ai' | 'stock'
			panel: '',
			// -1 表示追加；>=0 表示要替换的图片下标
			replaceIndex: -1,

			// 图库搜索
			keyword: '',
			results: [],
			page: 1,
			hasMore: false,
			provider: '',
			searched: false,
			searching: false,
			loadingMore: false,
			errorMsg: '',

			// AI 生成
			aiPrompt: '',
			aiUrl: '',
			aiError: '',
			generating: false,
			// AI 图确认后正在转存到云存储
			saving: false,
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

		/* ---------- 来源选择 ---------- */
		onAdd() {
			this.openSourceSheet(-1);
		},
		onReplace(i) {
			this.openSourceSheet(i);
		},
		openSourceSheet(targetIndex) {
			uni.showActionSheet({
				itemList: ['拍照 / 相册', 'AI 生成图片', '联网搜索图片', '添加网络图片链接'],
				success: (res) => {
					this.replaceIndex = targetIndex;
					if (res.tapIndex === 0) this.chooseAlbum();
					else if (res.tapIndex === 1) this.openAi();
					else if (res.tapIndex === 2) this.openStock();
					else if (res.tapIndex === 3) this.promptUrl();
				},
				fail: () => {
					this.replaceIndex = -1;
				},
			});
		},
		cancelReplace() {
			this.replaceIndex = -1;
			this.panel = '';
		},
		closePanel() {
			this.panel = '';
			this.replaceIndex = -1;
		},

		/**
		 * 统一写入：替换模式覆盖指定下标，否则追加。
		 * 返回是否为替换操作。
		 */
		commitImage(url) {
			if (!url) return false;
			const next = this.list.slice();
			const replacing = this.replaceIndex >= 0 && this.replaceIndex < next.length;
			if (replacing) {
				next.splice(this.replaceIndex, 1, url);
				this.emitChange(next);
				uni.showToast({ title: '已替换', icon: 'none' });
			} else {
				if (next.length >= this.max) {
					uni.showToast({ title: `最多 ${this.max} 张`, icon: 'none' });
					this.replaceIndex = -1;
					return false;
				}
				next.push(url);
				this.emitChange(next);
				uni.showToast({ title: '已添加，可继续选择', icon: 'none' });
			}
			this.replaceIndex = -1;
			return replacing;
		},

		/* ---------- 相册 ---------- */
		async chooseAlbum() {
			const replacing = this.replaceIndex >= 0;
			const count = replacing ? 1 : this.max - this.list.length;
			if (!replacing && count <= 0) {
				uni.showToast({ title: `最多 ${this.max} 张`, icon: 'none' });
				this.replaceIndex = -1;
				return;
			}

			let paths = [];
			try {
				paths = await chooseLocalImages(count);
			} catch (e) {
				this.replaceIndex = -1;
				if (e && e.errMsg && e.errMsg.indexOf('cancel') === -1) {
					uni.showToast({ title: '选择图片失败', icon: 'none' });
				}
				return;
			}

			if (!paths || !paths.length) {
				this.replaceIndex = -1;
				return;
			}

			// 上传到云存储 life-images/<uid>/<scene>/；单张失败降级保留本机路径。
			uni.showLoading({ title: '上传中…', mask: true });
			let uploaded = paths;
			let localFallback = 0;
			try {
				uploaded = await uploadLocalImages(paths, this.scene, (done, total) => {
					uni.showLoading({ title: `上传 ${done}/${total}`, mask: true });
				});
				localFallback = uploaded.filter((v) => !isCloudFileId(v)).length;
			} catch (e) {
				console.warn('[image-picker] upload images failed', e);
				localFallback = paths.length;
			} finally {
				uni.hideLoading();
			}

			if (replacing) {
				this.commitImage(uploaded[0]);
			} else {
				this.emitChange(this.list.concat(uploaded));
				this.replaceIndex = -1;
			}

			if (localFallback > 0) {
				setTimeout(() => {
					uni.showToast({ title: '部分图片仅保存在本机', icon: 'none' });
				}, 650);
			}
		},

		/* ---------- 网络链接 ---------- */
		promptUrl() {
			uni.showModal({
				title: this.replaceIndex >= 0 ? '替换为网络图片' : '网络图片链接',
				editable: true,
				placeholderText: 'https://...',
				success: (r) => {
					if (!r.confirm) {
						this.replaceIndex = -1;
						return;
					}
					const url = (r.content || '').trim();
					if (!url) {
						this.replaceIndex = -1;
						return;
					}
					if (!isNetworkUrl(url)) {
						uni.showToast({ title: '请输入 http(s) 图片地址', icon: 'none' });
						this.replaceIndex = -1;
						return;
					}
					this.commitImage(url);
				},
				fail: () => {
					this.replaceIndex = -1;
				},
			});
		},

		/* ---------- 图库搜索 ---------- */
		openStock() {
			this.panel = 'stock';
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
			if (!p || !p.url) return;
			const replaced = this.commitImage(p.url);
			if (replaced) this.panel = '';
		},

		/* ---------- AI 生成 ---------- */
		buildDefaultPrompt() {
			const name = (this.suggestKeyword || '').trim();
			if (this.scene === 'sport') {
				const subject = name ? `「${name}」` : '健身运动';
				return (
					`${subject}健身运动动作示范，人物姿态标准、结构自然，` +
					'明亮简洁的运动场景，健康积极，高清写实，构图居中，无文字无水印'
				);
			}
			const dish = name ? `一盘${name}` : '一道家常美食';
			return (
				`${dish}，美食摄影，色泽诱人，新鲜食材，自然柔和光线，浅景深，` +
				'高清细节，盛放在合适餐具中，画面干净有食欲，无文字无水印'
			);
		},
		openAi() {
			this.panel = 'ai';
			if (!this.aiPrompt) this.aiPrompt = this.buildDefaultPrompt();
			if (this.replaceIndex >= 0) {
				this.aiUrl = '';
				this.aiError = '';
			}
		},
		async generate() {
			if (this.generating) return;
			const prompt = (this.aiPrompt || '').trim();
			if (!prompt) {
				uni.showToast({ title: '请先描述画面', icon: 'none' });
				return;
			}
			this.generating = true;
			this.aiError = '';
			this.aiUrl = '';
			try {
				const res = await generateImage({
					prompt,
					name: this.suggestKeyword,
					scene: this.scene,
					size: '1024x1024',
				});
				this.aiUrl = res.url;
			} catch (e) {
				this.aiError = (e && e.message) || '生成失败，请稍后重试。';
				if (e && e.code === 'NO_KEY') {
					uni.showModal({
						title: 'AI 生图未配置',
						content: this.aiError,
						showCancel: false,
						confirmText: '知道了',
					});
				}
			} finally {
				this.generating = false;
			}
		},
		async useAi() {
			if (!this.aiUrl || this.saving) return;
			this.saving = true;
			uni.showLoading({ title: '保存到云存储…', mask: true });

			let finalUrl = this.aiUrl;
			let persisted = false;
			try {
				const fileId = await persistRemoteImage(this.aiUrl, this.scene);
				finalUrl = fileId;
				persisted = isCloudFileId(fileId);
			} catch (e) {
				console.warn('[image-picker] persist ai image failed, fallback to temp url', e);
			} finally {
				uni.hideLoading();
				this.saving = false;
			}

			const replaced = this.commitImage(finalUrl);
			if (replaced) this.panel = '';

			if (!persisted) {
				setTimeout(() => {
					uni.showToast({ title: '云端转存未完成，暂存图片链接', icon: 'none' });
				}, 650);
			}
		},
		previewAi() {
			if (this.aiUrl) previewImages([this.aiUrl], this.aiUrl);
		},

		/* ---------- 删除 / 预览 ---------- */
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
.ip-replace {
	position: absolute;
	right: 4rpx;
	bottom: 4rpx;
	padding: 0 12rpx;
	height: 32rpx;
	line-height: 32rpx;
	text-align: center;
	font-size: 20rpx;
	color: #fff;
	background: rgba(0, 0, 0, 0.55);
	border-radius: 16rpx;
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

/* 通用面板 */
.os-panel {
	margin-top: 18rpx;
	border: 1rpx solid #eee;
	border-radius: 16rpx;
	padding: 16rpx;
	background: #fcfcfc;
}
.replace-tip {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 12rpx;
	padding: 10rpx 16rpx;
	font-size: 24rpx;
	color: #8a5a00;
	background: #fff6e0;
	border-radius: 10rpx;
}
.replace-cancel {
	color: #4c8bf5;
	font-size: 24rpx;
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
	padding: 0 32rpx;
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
	min-width: 40rpx;
	height: 40rpx;
	padding: 0 8rpx;
	line-height: 40rpx;
	text-align: center;
	color: #fff;
	font-size: 26rpx;
	background: rgba(0, 0, 0, 0.5);
	border-radius: 20rpx;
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

/* AI 面板 */
.ai-input {
	width: 100%;
	box-sizing: border-box;
	min-height: 132rpx;
	padding: 16rpx 20rpx;
	font-size: 26rpx;
	line-height: 1.5;
	background: #fff;
	border: 1rpx solid #e5e5e5;
	border-radius: 14rpx;
}
.ai-actions {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-top: 14rpx;
}
.ai-result {
	margin-top: 16rpx;
}
.ai-img {
	width: 100%;
	border-radius: 14rpx;
	background: #eee;
}
.ai-btns {
	display: flex;
	gap: 16rpx;
	margin-top: 14rpx;
}
.ai-use,
.ai-retry {
	flex: 1;
	height: 76rpx;
	line-height: 76rpx;
	text-align: center;
	font-size: 28rpx;
	border-radius: 38rpx;
}
.ai-use {
	color: #fff;
	background: #4c8bf5;
}
.ai-retry {
	color: #4c8bf5;
	background: #fff;
	border: 1rpx solid #cdddff;
}
</style>
