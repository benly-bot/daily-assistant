<template>
	<view class="page">
		<view v-if="aiDraft" class="ai-banner">
			<text>✨ 以下为 AI 生成内容，请核对用料与步骤后再保存</text>
		</view>

		<!-- 基本信息 -->
		<view class="app-card form-card">
			<view class="field">
				<text class="label">菜名</text>
				<input v-model="form.title" class="input" placeholder="如：番茄炒蛋" maxlength="40" />
			</view>

			<view class="field">
				<text class="label">图片（选填，第一张为封面）</text>
				<image-picker
					:images="form.images || []"
					:suggest-keyword="form.title"
					scene="food"
					@change="onImagesChange"
				/>
			</view>

			<view class="row2">
				<view class="field half">
					<text class="label">分类</text>
					<picker :range="categories" :value="catIndex" @change="onCatChange">
						<view class="picker">{{ form.category }}<text class="p-arrow">›</text></view>
					</picker>
				</view>
				<view class="field half">
					<text class="label">难度</text>
					<picker :range="difficulties" :value="diffIndex" @change="onDiffChange">
						<view class="picker">{{ form.difficulty }}<text class="p-arrow">›</text></view>
					</picker>
				</view>
			</view>

			<view class="row2">
				<view class="field half">
					<text class="label">耗时（分钟）</text>
					<input v-model.number="form.durationMin" type="number" class="input" placeholder="30" />
				</view>
				<view class="field half">
					<text class="label">份量（人份）</text>
					<input v-model.number="form.servings" type="number" class="input" placeholder="2" />
				</view>
			</view>

			<view class="field">
				<text class="label">视频/搜索关键词</text>
				<input v-model="form.videoKeyword" class="input" placeholder="如：番茄炒蛋 做法视频（选填）" />
			</view>
		</view>

		<!-- 用料 -->
		<view class="app-card form-card">
			<view class="card-head">
				<text class="card-title">用料</text>
				<text class="add-link" @click="addIngredient">＋ 添加</text>
			</view>
			<view v-for="(it, i) in form.ingredients" :key="i" class="dyn-row">
				<input v-model="it.name" class="input name" placeholder="食材，如鸡蛋" />
				<input v-model="it.amount" class="input amount" placeholder="用量，如 2个" />
				<text class="del" @click="removeIngredient(i)">✕</text>
			</view>
			<text v-if="!form.ingredients.length" class="ph">还没有用料，点右上角添加</text>
		</view>

		<!-- 步骤 -->
		<view class="app-card form-card">
			<view class="card-head">
				<text class="card-title">做法步骤</text>
				<text class="add-link" @click="addStep">＋ 添加</text>
			</view>
			<view v-for="(s, i) in form.steps" :key="i" class="step-row">
				<text class="step-no">{{ i + 1 }}</text>
				<textarea v-model="s.text" class="step-input" placeholder="描述这一步的做法、火候与时间"
					auto-height />
				<text class="del" @click="removeStep(i)">✕</text>
			</view>
			<text v-if="!form.steps.length" class="ph">还没有步骤，点右上角添加</text>
		</view>

		<!-- 贴士 -->
		<view class="app-card form-card">
			<view class="field">
				<text class="label">小贴士（选填）</text>
				<textarea v-model="form.tips" class="textarea" placeholder="火候、替换食材、保存方法等"
					auto-height />
			</view>
		</view>

		<view class="save-bar">
			<view class="app-btn" @click="save">{{ id ? '保存修改' : '存入我的食谱' }}</view>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { RECIPE_CATEGORIES, DIFFICULTY_LEVELS } from '@/constants/life.js';
import { takeDraft } from '@/services/ai.js';
import ImagePicker from '@/components/image-picker/image-picker.vue';

function emptyForm() {
	return {
		title: '',
		category: '家常菜',
		difficulty: '简单',
		durationMin: 30,
		servings: 2,
		ingredients: [],
		steps: [],
		tips: '',
		videoKeyword: '',
		images: [],
		source: 'manual',
	};
}

export default {
	components: { ImagePicker },
	data() {
		return {
			id: '',
			aiDraft: false,
			categories: RECIPE_CATEGORIES,
			difficulties: DIFFICULTY_LEVELS,
			form: emptyForm(),
		};
	},
	computed: {
		life() {
			return useLifeStore();
		},
		catIndex() {
			return Math.max(0, this.categories.indexOf(this.form.category));
		},
		diffIndex() {
			return Math.max(0, this.difficulties.indexOf(this.form.difficulty));
		},
	},
	async onLoad(q) {
		if (q && q.id) {
			this.id = q.id;
			if (!this.life.loaded) await this.life.load();
			const r = this.life.recipes.find((x) => x.id === q.id);
			if (r) {
				this.form = {
					...emptyForm(),
					...JSON.parse(JSON.stringify(r)),
					ingredients: (r.ingredients || []).map((i) =>
						typeof i === 'string' ? { name: i, amount: '' } : { name: i.name || '', amount: i.amount || '' }
					),
					steps: (r.steps || []).map((s) => (typeof s === 'string' ? { text: s } : { text: s.text || '' })),
				};
			}
		} else if (q && q.ai) {
			const d = takeDraft('recipe');
			if (d) {
				this.aiDraft = true;
				this.form = {
					...emptyForm(),
					...d,
					source: 'ai',
					ingredients: (d.ingredients || []).map((i) =>
						typeof i === 'string' ? { name: i, amount: '' } : { name: i.name || '', amount: i.amount || '' }
					),
					steps: (d.steps || []).map((s) =>
						typeof s === 'string' ? { text: s } : { text: s.text || s.instruction || '' }
					),
				};
			}
		}
	},
	methods: {
		onImagesChange(images) {
			this.form.images = images;
		},
		onCatChange(e) {
			this.form.category = this.categories[e.detail.value];
		},
		onDiffChange(e) {
			this.form.difficulty = this.difficulties[e.detail.value];
		},
		addIngredient() {
			this.form.ingredients.push({ name: '', amount: '' });
		},
		removeIngredient(i) {
			this.form.ingredients.splice(i, 1);
		},
		addStep() {
			this.form.steps.push({ text: '' });
		},
		removeStep(i) {
			this.form.steps.splice(i, 1);
		},
		async save() {
			if (!this.form.title.trim()) {
				uni.showToast({ title: '请填写菜名', icon: 'none' });
				return;
			}
			const payload = JSON.parse(JSON.stringify(this.form));
			payload.title = payload.title.trim();
			payload.ingredients = payload.ingredients.filter((i) => i.name && i.name.trim());
			payload.steps = payload.steps.filter((s) => s.text && s.text.trim());
			if (!payload.ingredients.length || !payload.steps.length) {
				const ok = await new Promise((resolve) => {
					uni.showModal({
						title: '内容不完整',
						content: '用料或步骤为空，仍要保存吗？',
						success: (r) => resolve(r.confirm),
					});
				});
				if (!ok) return;
			}
			if (this.id) {
				await this.life.updateRecipe(this.id, payload);
			} else {
				await this.life.addRecipe(payload);
			}
			uni.showToast({ title: '已保存', icon: 'success' });
			setTimeout(() => uni.navigateBack(), 600);
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx 180rpx;
}
.ai-banner {
	background: rgba(168, 85, 247, 0.1);
	color: #9333ea;
	font-size: 23rpx;
	line-height: 1.6;
	border-radius: 22rpx;
	padding: 20rpx 24rpx;
	margin-bottom: 20rpx;
}
.form-card {
	margin-bottom: 22rpx;
	padding: 30rpx 28rpx;
}
.field {
	margin-bottom: 24rpx;
}
.field:last-child {
	margin-bottom: 0;
}
.label {
	display: block;
	font-size: 24rpx;
	color: $text-2;
	margin-bottom: 14rpx;
	font-weight: 600;
}
.input {
	background: #f6f8fc;
	border-radius: 18rpx;
	padding: 20rpx 22rpx;
	font-size: 27rpx;
}
.textarea {
	background: #f6f8fc;
	border-radius: 18rpx;
	padding: 20rpx 22rpx;
	font-size: 27rpx;
	width: 100%;
	min-height: 120rpx;
}
.row2 {
	display: flex;
	gap: 20rpx;
}
.half {
	flex: 1;
}
.picker {
	background: #f6f8fc;
	border-radius: 18rpx;
	padding: 20rpx 22rpx;
	font-size: 27rpx;
	display: flex;
	justify-content: space-between;
	align-items: center;
}
.p-arrow {
	color: #b6bcc8;
}
.card-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 20rpx;
}
.card-title {
	font-size: 30rpx;
	font-weight: 700;
}
.add-link {
	font-size: 25rpx;
	color: $brand-primary;
	font-weight: 600;
}
.dyn-row {
	display: flex;
	align-items: center;
	gap: 16rpx;
	margin-bottom: 16rpx;
}
.dyn-row .name {
	flex: 1.2;
}
.dyn-row .amount {
	flex: 1;
}
.del {
	color: #c2c8d4;
	font-size: 28rpx;
	padding: 10rpx;
}
.step-row {
	display: flex;
	align-items: flex-start;
	margin-bottom: 18rpx;
}
.step-no {
	width: 44rpx;
	height: 44rpx;
	border-radius: 50%;
	background: rgba(79, 110, 247, 0.12);
	color: $brand-primary;
	font-size: 24rpx;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 16rpx;
	margin-top: 14rpx;
	flex-shrink: 0;
}
.step-input {
	flex: 1;
	background: #f6f8fc;
	border-radius: 18rpx;
	padding: 18rpx 20rpx;
	font-size: 26rpx;
	line-height: 1.6;
	min-height: 80rpx;
}
.ph {
	font-size: 24rpx;
	color: $text-3;
}
.save-bar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom));
	background: rgba(244, 246, 251, 0.96);
}
</style>
