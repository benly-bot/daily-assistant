<template>
	<view class="page">
		<view v-if="aiDraft" class="ai-banner">
			<text>✨ 以下为 AI 拆解的动作要点与训练建议，请结合自身情况核对后保存；身体不适请停止训练。</text>
		</view>

		<view class="app-card form-card">
			<view class="field">
				<text class="label">运动名称</text>
				<input v-model="form.name" class="input" placeholder="如：标准俯卧撑" maxlength="40" />
			</view>

			<view class="field">
				<text class="label">图片（选填，第一张为封面）</text>
				<image-picker
					:images="form.images || []"
					:suggest-keyword="form.name"
					scene="sport"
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
					<text class="label">时长（分钟）</text>
					<input v-model.number="form.durationMin" type="number" class="input" placeholder="20" />
				</view>
				<view class="field half">
					<text class="label">估算消耗（千卡）</text>
					<input v-model="form.calories" class="input" placeholder="选填" />
				</view>
			</view>

			<view class="field">
				<text class="label">目标肌群</text>
				<input v-model="form.targetMuscle" class="input" placeholder="如：胸肌、肱三头肌、核心" />
			</view>
			<view class="field">
				<text class="label">所需器械</text>
				<input v-model="form.equipment" class="input" placeholder="如：无 / 瑜伽垫 / 哑铃" />
			</view>
			<view class="field">
				<text class="label">组数 / 频率建议</text>
				<input v-model="form.sets" class="input" placeholder="如：3组 × 12次，每周3次" />
			</view>
			<view class="field">
				<text class="label">视频/搜索关键词</text>
				<input v-model="form.videoKeyword" class="input" placeholder="如：标准俯卧撑 动作教学（选填）" />
			</view>
		</view>

		<view class="app-card form-card">
			<view class="card-head">
				<text class="card-title">动作步骤拆解</text>
				<text class="add-link" @click="addStep">＋ 添加</text>
			</view>
			<view v-for="(s, i) in form.steps" :key="i" class="step-row">
				<text class="step-no">{{ i + 1 }}</text>
				<textarea v-model="s.text" class="step-input" placeholder="描述起始姿势、发力过程与呼吸节奏"
					auto-height />
				<text class="del" @click="removeStep(i)">✕</text>
			</view>
			<text v-if="!form.steps.length" class="ph">还没有步骤，点右上角添加</text>
		</view>

		<view class="app-card form-card">
			<view class="field">
				<text class="label">注意事项 / 常见错误</text>
				<textarea v-model="form.precautions" class="textarea" placeholder="如：不要塌腰、肘部不要过度外展……"
					auto-height />
			</view>
		</view>

		<view class="save-bar">
			<view class="app-btn" @click="save">{{ id ? '保存修改' : '存入我的运动库' }}</view>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { EXERCISE_CATEGORIES, DIFFICULTY_LEVELS } from '@/constants/life.js';
import { takeDraft } from '@/services/ai.js';
import ImagePicker from '@/components/image-picker/image-picker.vue';

function emptyForm() {
	return {
		name: '',
		category: '有氧',
		difficulty: '简单',
		durationMin: 20,
		calories: '',
		targetMuscle: '',
		equipment: '',
		sets: '',
		videoKeyword: '',
		steps: [],
		precautions: '',
		images: [],
		source: 'manual',
	};
}

function toSteps(arr) {
	return (arr || []).map((s) => {
		if (typeof s === 'string') return { text: s };
		return { text: s.text || s.instruction || s.action || '' };
	});
}

export default {
	components: { ImagePicker },
	data() {
		return {
			id: '',
			aiDraft: false,
			categories: EXERCISE_CATEGORIES,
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
			const e = this.life.exercises.find((x) => x.id === q.id);
			if (e) {
				this.form = { ...emptyForm(), ...JSON.parse(JSON.stringify(e)), steps: toSteps(e.steps) };
			}
		} else if (q && q.ai) {
			const d = takeDraft('exercise');
			if (d) {
				this.aiDraft = true;
				this.form = { ...emptyForm(), ...d, source: 'ai', steps: toSteps(d.steps) };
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
		addStep() {
			this.form.steps.push({ text: '' });
		},
		removeStep(i) {
			this.form.steps.splice(i, 1);
		},
		async save() {
			if (!this.form.name.trim()) {
				uni.showToast({ title: '请填写运动名称', icon: 'none' });
				return;
			}
			const payload = JSON.parse(JSON.stringify(this.form));
			payload.name = payload.name.trim();
			payload.steps = payload.steps.filter((s) => s.text && s.text.trim());
			if (!payload.steps.length) {
				const ok = await new Promise((resolve) => {
					uni.showModal({
						title: '步骤为空',
						content: '还没有动作拆解步骤，仍要保存吗？',
						success: (r) => resolve(r.confirm),
					});
				});
				if (!ok) return;
			}
			if (this.id) await this.life.updateExercise(this.id, payload);
			else await this.life.addExercise(payload);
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
	min-height: 130rpx;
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
.step-row {
	display: flex;
	align-items: flex-start;
	margin-bottom: 18rpx;
}
.step-no {
	width: 44rpx;
	height: 44rpx;
	border-radius: 50%;
	background: rgba(34, 197, 94, 0.14);
	color: #16a34a;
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
.del {
	color: #c2c8d4;
	font-size: 28rpx;
	padding: 10rpx;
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
