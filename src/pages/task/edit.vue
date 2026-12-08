<template>
	<view class="page">
		<view class="app-card field">
			<text class="label">标题</text>
			<input class="input" v-model="form.title" placeholder="请输入待办标题" maxlength="60" />
		</view>

		<view class="app-card field">
			<text class="label">日期</text>
			<picker mode="date" :value="form.date" @change="onDate">
				<text class="value">{{ form.date }}</text>
			</picker>
		</view>

		<view class="app-card field">
			<text class="label">时间</text>
			<picker mode="time" :value="form.time" @change="onTime">
				<text class="value">{{ form.time }}</text>
			</picker>
		</view>

		<view class="app-card field">
			<text class="label">标签</text>
			<view class="chips">
				<view v-for="tag in tags" :key="tag.key" class="fchip"
					:class="{ on: form.tag === tag.key }" @click="form.tag = tag.key">
					<text>{{ tag.label }}</text>
				</view>
			</view>
		</view>

		<view class="app-card field row">
			<text class="label inline">开启提醒</text>
			<switch :checked="form.remind" color="#4F6EF7" @change="form.remind = !form.remind" />
		</view>

		<view class="app-card field">
			<text class="label">重复规则</text>
			<view class="chips">
				<view v-for="r in repeats" :key="r" class="fchip"
					:class="{ on: form.repeat === r }" @click="form.repeat = r">
					<text>{{ r }}</text>
				</view>
			</view>
		</view>

		<view class="app-card field">
			<text class="label">备注</text>
			<textarea class="textarea" v-model="form.note" placeholder="补充说明（可选）" maxlength="300" />
		</view>

		<view class="app-btn" @click="save"><text>保存待办</text></view>
		<view v-if="isEdit" class="delete-btn" @click="remove">
			<text>删除此待办</text>
		</view>
		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { useTaskStore } from '@/stores/task.js';
import { todayStr } from '@/utils/date.js';

export default {
	data() {
		return {
			isEdit: false,
			editId: '',
			tags: [
				{ key: 'work', label: '工作' },
				{ key: 'life', label: '生活' },
				{ key: 'health', label: '健康' },
				{ key: 'grow', label: '成长' },
			],
			repeats: ['单次', '每天', '每周', '每月'],
			form: {
				title: '',
				date: todayStr(),
				time: '09:00',
				tag: 'work',
				remind: true,
				repeat: '单次',
				note: '',
			},
		};
	},
	onLoad(options) {
		if (options && options.id) {
			const store = useTaskStore();
			const task = store.tasks.find((t) => t.id === options.id);
			if (task) {
				this.isEdit = true;
				this.editId = task.id;
				this.form = {
					title: task.title,
					date: task.date,
					time: task.time,
					tag: task.tag,
					remind: task.remind,
					repeat: task.repeat,
					note: task.note || '',
				};
				uni.setNavigationBarTitle({ title: '编辑待办' });
			}
		}
	},
	methods: {
		onDate(e) {
			this.form.date = e.detail.value;
		},
		onTime(e) {
			this.form.time = e.detail.value;
		},
		save() {
			if (!this.form.title.trim()) {
				uni.showToast({ title: '请填写待办标题', icon: 'none' });
				return;
			}
			const store = useTaskStore();
			const done = this.isEdit
				? store.updateTask(this.editId, { ...this.form })
				: store.addTask({ ...this.form });
			done.then(() => {
				uni.showToast({ title: '待办已保存', icon: 'success' });
				setTimeout(() => uni.navigateBack(), 500);
			});
		},
		remove() {
			uni.showModal({
				title: '确认删除',
				content: '删除后该待办及其提醒将被移除',
				success: (res) => {
					if (res.confirm) {
						useTaskStore()
							.deleteTask(this.editId)
							.then(() => {
								uni.showToast({ title: '已删除', icon: 'none' });
								setTimeout(() => uni.navigateBack(), 400);
							});
					}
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
.field {
	margin-bottom: 20rpx;
	display: flex;
	flex-direction: column;
}
.row {
	flex-direction: row;
	align-items: center;
	justify-content: space-between;
}
.label {
	font-size: 24rpx;
	color: $text-3;
	margin-bottom: 14rpx;
}
.label.inline {
	margin-bottom: 0;
}
.input,
.value {
	font-size: 30rpx;
	font-weight: 600;
	color: $text-1;
}
.textarea {
	width: 100%;
	height: 180rpx;
	font-size: 28rpx;
}
.chips {
	display: flex;
	flex-wrap: wrap;
}
.fchip {
	padding: 12rpx 30rpx;
	border-radius: 40rpx;
	background: #f1f4fa;
	margin: 0 16rpx 12rpx 0;
}
.fchip text {
	font-size: 26rpx;
	color: $text-2;
}
.fchip.on {
	background: rgba(79, 110, 247, 0.12);
}
.fchip.on text {
	color: $brand-primary;
}
.delete-btn {
	margin-top: 24rpx;
	height: 88rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 28rpx;
	border: 2rpx solid rgba(244, 63, 94, 0.35);
}
.delete-btn text {
	font-size: 28rpx;
	color: $tag-health;
}
</style>
