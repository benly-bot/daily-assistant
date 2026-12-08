<template>
	<view class="page">
		<!-- 昵称 -->
		<view class="app-card">
			<text class="label">昵称</text>
			<input class="field-input" v-model="form.nickname" placeholder="怎么称呼你"
				placeholder-class="ph" maxlength="20" />
		</view>

		<!-- 城市 -->
		<view class="app-card">
			<text class="label">默认城市</text>
			<input class="field-input" v-model="form.city" placeholder="用于天气查询"
				placeholder-class="ph" maxlength="20" />
		</view>

		<!-- 体质 -->
		<view class="app-card">
			<text class="label">体质倾向（影响穿衣建议）</text>
			<view class="body-opts">
				<view v-for="b in bodyOptions" :key="b" class="body-opt"
					:class="{ on: form.body === b }" @click="form.body = b">
					<text>{{ b }}</text>
				</view>
			</view>
		</view>

		<!-- 饮食偏好 -->
		<view class="app-card">
			<text class="label">饮食偏好</text>
			<view class="tags">
				<view v-for="(t, i) in form.likes" :key="'l' + i" class="tag tag-like">
					<text>{{ t }}</text><text class="tag-x" @click="removeTag('likes', i)">×</text>
				</view>
			</view>
			<view class="tag-input-row">
				<input class="tag-input" v-model="likesDraft" placeholder="如：鸡肉、水果"
					placeholder-class="ph" maxlength="10" @confirm="addLike" />
				<view class="add-tag-btn" @click="addLike"><text>添加</text></view>
			</view>
		</view>

		<!-- 饮食禁忌 -->
		<view class="app-card">
			<text class="label">饮食禁忌（建议会自动避开）</text>
			<view class="tags">
				<view v-for="(t, i) in form.avoid" :key="'a' + i" class="tag tag-avoid">
					<text>{{ t }}</text><text class="tag-x" @click="removeTag('avoid', i)">×</text>
				</view>
			</view>
			<view class="tag-input-row">
				<input class="tag-input" v-model="avoidDraft" placeholder="如：辣、海鲜"
					placeholder-class="ph" maxlength="10" @confirm="addAvoid" />
				<view class="add-tag-btn" @click="addAvoid"><text>添加</text></view>
			</view>
		</view>

		<button class="save-btn" :loading="saving" @click="save">保存档案</button>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useProfileStore } from '@/stores/profile.js';
import { useWeatherStore } from '@/stores/weather.js';

export default {
	data() {
		return {
			saving: false,
			form: {
				nickname: '',
				city: '无锡',
				body: '适中',
				likes: [],
				avoid: [],
			},
			likesDraft: '',
			avoidDraft: '',
			bodyOptions: ['怕冷', '适中', '怕热'],
		};
	},
	onLoad() {
		const store = useProfileStore();
		const p = store.profile;
		this.form.nickname = p.nickname;
		this.form.city = p.city;
		this.form.body = p.body;
		this.form.likes = [...p.likes];
		this.form.avoid = [...p.avoid];
	},
	methods: {
		addLike() {
			const v = this.likesDraft.trim();
			if (v && !this.form.likes.includes(v)) this.form.likes.push(v);
			this.likesDraft = '';
		},
		addAvoid() {
			const v = this.avoidDraft.trim();
			if (v && !this.form.avoid.includes(v)) this.form.avoid.push(v);
			this.avoidDraft = '';
		},
		removeTag(key, i) {
			this.form[key].splice(i, 1);
		},
		async save() {
			if (this.saving) return;
			this.saving = true;
			const profileStore = useProfileStore();
			await profileStore.save({
				nickname: this.form.nickname.trim(),
				city: this.form.city.trim() || '无锡',
				body: this.form.body,
				likes: this.form.likes,
				avoid: this.form.avoid,
			});
			// 城市变化时同步天气
			const weatherStore = useWeatherStore();
			if (weatherStore.city !== this.form.city) {
				weatherStore.setCity(this.form.city).catch(() => undefined);
			}
			uni.showToast({ title: '已保存', icon: 'success' });
			setTimeout(() => uni.navigateBack(), 500);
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
.label {
	font-size: 26rpx;
	color: $text-2;
	font-weight: 600;
}
.field-input {
	font-size: 29rpx;
	margin-top: 16rpx;
}
.ph {
	color: $text-3;
}
.body-opts {
	display: flex;
	margin-top: 18rpx;
}
.body-opt {
	flex: 1;
	text-align: center;
	padding: 18rpx 0;
	border-radius: 20rpx;
	background: $bg-page;
	font-size: 27rpx;
	margin-right: 14rpx;
	color: $text-2;
}
.body-opt:last-child {
	margin-right: 0;
}
.body-opt.on {
	background: rgba(79, 110, 247, 0.14);
	color: $brand-primary;
	font-weight: 700;
	border: 2rpx solid $brand-primary;
}
.tags {
	display: flex;
	flex-wrap: wrap;
	margin-top: 16rpx;
}
.tag {
	display: flex;
	align-items: center;
	padding: 8rpx 18rpx;
	border-radius: 24rpx;
	margin: 0 12rpx 12rpx 0;
	font-size: 24rpx;
}
.tag-like {
	background: rgba(34, 197, 94, 0.14);
	color: #16a34a;
}
.tag-avoid {
	background: rgba(244, 63, 94, 0.1);
	color: #e11d48;
}
.tag-x {
	margin-left: 10rpx;
	font-size: 28rpx;
	line-height: 1;
}
.tag-input-row {
	display: flex;
	align-items: center;
	margin-top: 8rpx;
}
.tag-input {
	flex: 1;
	font-size: 26rpx;
	background: $bg-page;
	border-radius: 18rpx;
	padding: 14rpx 20rpx;
}
.add-tag-btn {
	padding: 14rpx 28rpx;
	background: $brand-primary;
	color: #ffffff;
	border-radius: 18rpx;
	font-size: 25rpx;
	margin-left: 14rpx;
}
.save-btn {
	background: $brand-primary;
	color: #ffffff;
	border-radius: 28rpx;
	font-size: 30rpx;
	margin-top: 12rpx;
}
</style>
