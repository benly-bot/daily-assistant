<template>
	<view class="page">
		<view class="app-card form-card">
			<view class="field">
				<text class="label">名称</text>
				<input v-model="form.title" class="input" placeholder="如：晨跑、早餐、专注工作" maxlength="30" />
			</view>

			<view class="field">
				<text class="label">类型</text>
				<view class="types">
					<view v-for="t in types" :key="t.key" class="type-chip"
						:class="{ on: form.type === t.key }" :style="form.type === t.key ? { background: t.bg, color: t.color } : {}"
						@click="form.type = t.key">
						<text>{{ t.emoji }} {{ t.label }}</text>
					</view>
				</view>
			</view>

			<view class="row2">
				<view class="field half">
					<text class="label">开始时间</text>
					<picker mode="time" :value="form.start" @change="onStart">
						<view class="picker">{{ form.start }}</view>
					</picker>
				</view>
				<view class="field half">
					<text class="label">结束时间</text>
					<picker mode="time" :value="form.end" @change="onEnd">
						<view class="picker">{{ form.end }}</view>
					</picker>
				</view>
			</view>
			<text class="cross-hint">结束时间早于开始时间时，按跨天处理（如睡眠 23:00–07:00）</text>

			<view class="field mt">
				<text class="label">备注（选填）</text>
				<textarea v-model="form.note" class="textarea" placeholder="如：慢跑30分钟、睡前不看手机"
					auto-height />
			</view>
		</view>

		<view class="app-card plan-link" @click="addToToday">
			<text class="pl-ico">📋</text>
			<view class="pl-txt">
				<text class="pl-title">加入今日计划</text>
				<text class="pl-sub">把这个时间块作为待办加入今天</text>
			</view>
			<text class="pl-arrow">›</text>
		</view>

		<view class="btn-row">
			<view v-if="id" class="del-btn" @click="onDelete">删除</view>
			<view class="app-btn save-btn" @click="save">{{ id ? '保存修改' : '添加时间块' }}</view>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useLifeStore } from '@/stores/life.js';
import { useTaskStore } from '@/stores/task.js';
import { ROUTINE_TYPES, routineTypeMeta } from '@/constants/life.js';
import { todayStr } from '@/utils/date.js';

const TAG_MAP = {
	sleep: 'life',
	morning: 'life',
	meal: 'life',
	work: 'work',
	exercise: 'health',
	rest: 'life',
	other: 'life',
};

export default {
	data() {
		return {
			id: '',
			types: ROUTINE_TYPES,
			form: { title: '', type: 'other', start: '09:00', end: '09:30', note: '' },
		};
	},
	computed: {
		life() {
			return useLifeStore();
		},
		taskStore() {
			return useTaskStore();
		},
	},
	async onLoad(q) {
		if (!this.life.loaded) await this.life.load();
		if (q && q.id) {
			this.id = q.id;
			const b = this.life.blocks.find((x) => x.id === q.id);
			if (b) this.form = { ...this.form, ...JSON.parse(JSON.stringify(b)) };
		}
	},
	methods: {
		onStart(e) {
			this.form.start = e.detail.value;
		},
		onEnd(e) {
			this.form.end = e.detail.value;
		},
		async save() {
			const payload = { ...this.form };
			if (!payload.title.trim()) payload.title = routineTypeMeta(payload.type).label;
			if (this.id) await this.life.updateBlock(this.id, payload);
			else await this.life.addBlock(payload);
			uni.showToast({ title: '已保存', icon: 'success' });
			setTimeout(() => uni.navigateBack(), 500);
		},
		async addToToday() {
			const title = this.form.title.trim() || routineTypeMeta(this.form.type).label;
			if (!this.taskStore.loaded) await this.taskStore.load();
			await this.taskStore.addTask({
				title,
				date: todayStr(),
				time: this.form.start,
				tag: TAG_MAP[this.form.type] || 'life',
				remind: false,
				repeat: '单次',
				note: this.form.note || '来自作息规划',
			});
			uni.showToast({ title: '已加入今日计划', icon: 'success' });
		},
		onDelete() {
			uni.showModal({
				title: '删除时间块',
				content: '确定删除该作息时间块吗？历史打卡记录会保留在本机。',
				confirmColor: '#F43F5E',
				success: async (res) => {
					if (res.confirm) {
						await this.life.deleteBlock(this.id);
						uni.showToast({ title: '已删除', icon: 'none' });
						setTimeout(() => uni.navigateBack(), 400);
					}
				},
			});
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx 60rpx;
}
.form-card {
	padding: 30rpx 28rpx;
}
.field {
	margin-bottom: 26rpx;
}
.field:last-child {
	margin-bottom: 0;
}
.field.mt {
	margin-top: 26rpx;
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
.types {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
}
.type-chip {
	padding: 14rpx 24rpx;
	border-radius: 22rpx;
	background: #f2f4f8;
	font-size: 24rpx;
	color: $text-2;
}
.type-chip.on {
	font-weight: 700;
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
	font-size: 30rpx;
	font-weight: 700;
	text-align: center;
}
.cross-hint {
	display: block;
	font-size: 21rpx;
	color: $text-3;
	margin-top: 12rpx;
}
.plan-link {
	display: flex;
	align-items: center;
	margin-top: 22rpx;
	padding: 28rpx;
}
.pl-ico {
	font-size: 40rpx;
	margin-right: 20rpx;
}
.pl-txt {
	flex: 1;
	display: flex;
	flex-direction: column;
}
.pl-title {
	font-size: 28rpx;
	font-weight: 700;
}
.pl-sub {
	font-size: 22rpx;
	color: $text-3;
	margin-top: 6rpx;
}
.pl-arrow {
	font-size: 40rpx;
	color: #c2c8d4;
}
.btn-row {
	display: flex;
	align-items: center;
	gap: 20rpx;
	margin-top: 36rpx;
}
.del-btn {
	width: 180rpx;
	height: 92rpx;
	border-radius: 28rpx;
	background: #ffffff;
	color: #f43f5e;
	font-size: 28rpx;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	border: 2rpx solid rgba(244, 63, 94, 0.3);
}
.save-btn {
	flex: 1;
}
</style>
