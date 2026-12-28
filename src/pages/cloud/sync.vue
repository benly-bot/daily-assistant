<template>
	<view class="page">
		<!-- 账号状态 -->
		<view class="card status-card">
			<view class="status-row">
				<text class="status-label">云环境</text>
				<text class="status-value">{{ envId }}</text>
			</view>
			<view class="status-row">
				<text class="status-label">登录状态</text>
				<text :class="['status-badge', status.loggedIn ? 'ok' : 'warn']">
					{{ !status.configured ? '未配置' : status.loggedIn ? '已登录' : '未登录' }}
				</text>
			</view>
			<view v-if="status.loggedIn" class="status-row">
				<text class="status-label">当前账号</text>
				<text class="status-value">{{ maskedUid }}</text>
			</view>
			<view v-if="status.loggedIn" class="status-row">
				<text class="status-label">自动备份</text>
				<text class="status-value">{{ autoBackup ? '开启 · 仅新增更新' : '关闭' }}</text>
			</view>
			<view v-if="status.lastBackupAt" class="status-row">
				<text class="status-label">上次备份</text>
				<text class="status-value">{{ formatTime(status.lastBackupAt) }}</text>
			</view>
		</view>

		<!-- 未配置 Key 提示 -->
		<view v-if="!status.configured" class="card warn-card">
			<text class="warn-title">还需要一步配置</text>
			<text class="warn-text">
				云数据库使用 PostgreSQL 行级安全隔离，需要先在腾讯云 CloudBase 控制台生成 Publishable
				Key，并在数据库 SQL 编辑器执行建表脚本。
			</text>
			<text class="warn-step">1. 身份认证 → 登录方式：开启「微信 OpenID 登录」（自动注册）。</text>
			<text class="warn-step">2. API Key 配置：生成 Publishable Key，填入 src/services/cloud-config.js。</text>
			<text class="warn-step">3. 数据库 → SQL 编辑器：执行 cloudbase/sql/001_user_data_rls.sql。</text>
			<text class="warn-text">完成后重新编译，回到本页即可登录备份。该配置不影响现有本地功能。</text>
		</view>

		<!-- 操作区 -->
		<view class="card">
			<block v-if="status.configured && !status.loggedIn">
				<button class="btn primary" :disabled="busy" @click="login">
					{{ busy ? '请稍候…' : '微信一键登录' }}
				</button>
				<text class="tip">登录仅用于识别你的微信账号，数据按账号隔离，无需注册密码。</text>
			</block>

			<block v-if="status.configured && status.loggedIn">
				<button class="btn primary" :disabled="busy" @click="backup">
					{{ busy && action === 'backup' ? '备份中…' : '备份并对齐到云端' }}
				</button>
				<button class="btn danger" :disabled="busy" @click="restore">
					{{ busy && action === 'restore' ? '恢复中…' : '从云端恢复到本机' }}
				</button>
				<text v-if="progress" class="progress">{{ progress }}</text>
				<text class="tip">
					手动备份会以本机为准对齐云端：新增/更新会上传，本机已删除的记录也会从云端备份中移除。恢复会先用云端数据覆盖本机，操作前建议先备份一次。
				</text>

				<view class="auto-box">
					<view class="auto-texts">
						<text class="auto-title">自动备份</text>
						<text class="auto-desc">
							开启后，打开小程序、回到前台或停留在本页时，若距上次成功备份超过 30 分钟，会在后台静默新增/更新（不会自动删除云端记录）。需先在本页登录并成功备份过一次。
						</text>
					</view>
					<switch
						class="auto-switch"
						:checked="autoBackup"
						color="#4f6ef7"
						@change="onToggleAuto"
					/>
				</view>
			</block>
		</view>

		<!-- 说明 -->
		<view class="card">
			<text class="section-title">数据安全说明</text>
			<text class="bullet">· 每条数据都带账号归属，数据库行级安全策略保证只有本人能读写。</text>
			<text class="bullet">· 当前同步文字记录、食谱、运动、作息、档案等结构化数据。</text>
			<text class="bullet">· 手动「备份并对齐」会同步删除云端对应旧记录，本机删除的内容恢复后不会复活。</text>
			<text class="bullet">· 自动备份仅做新增/更新，不删除云端数据，避免本机临时空数据误清备份。</text>
			<text class="bullet">· 更换手机或多台设备交替使用时，请先在旧设备手动备份，再在新设备恢复；备份以当前设备为准。</text>
			<text class="bullet">· 图片/附件文件本期暂不跨设备同步，仅保留记录中的路径；换设备后图片可能无法显示。</text>
			<text class="bullet">· 自动备份在打开小程序、回到前台或进入本页时按 30 分钟节流触发，小程序在后台时不会定时运行；卸载或清缓存前请先手动备份。</text>
		</view>

		<view class="safe-bottom"></view>
	</view>
</template>

<script>
import { CLOUD_ENV_ID } from '@/services/cloud-config.js';
import { getSyncStatus, backupAll, restoreAll } from '@/services/cloud-sync.js';
import { ensureLogin } from '@/services/cloud-auth.js';
import {
	isAutoBackupEnabled,
	setAutoBackupEnabled,
	maybeAutoBackup,
} from '@/services/cloud-auto.js';

export default {
	data() {
		return {
			envId: CLOUD_ENV_ID,
			status: { configured: false, loggedIn: false, uid: null, lastBackupAt: null },
			busy: false,
			action: '',
			progress: '',
			autoBackup: false,
			autoRunning: false,
			autoTimer: null,
		};
	},
	computed: {
		maskedUid() {
			const uid = this.status.uid || '';
			if (uid.length <= 10) return uid;
			return `${uid.slice(0, 6)}…${uid.slice(-4)}`;
		},
	},
	onShow() {
		this.refresh();
		this.autoBackup = isAutoBackupEnabled();
		this.startAutoTimer();
		if (this.autoBackup) this.silentAuto();
	},
	onHide() {
		this.stopAutoTimer();
	},
	onUnload() {
		this.stopAutoTimer();
	},
	methods: {
		async refresh() {
			try {
				this.status = await getSyncStatus();
			} catch (e) {
				this.status = { configured: false, loggedIn: false, uid: null, lastBackupAt: null };
			}
		},
		formatTime(ts) {
			const d = new Date(Number(ts));
			if (Number.isNaN(d.getTime())) return '';
			const pad = (n) => String(n).padStart(2, '0');
			return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
		},
		showError(title, e) {
			const msg = (e && (e.message || e.errMsg)) || String(e || '未知错误');
			uni.showModal({ title, content: msg, showCancel: false, confirmText: '知道了' });
		},
		startAutoTimer() {
			this.stopAutoTimer();
			// 每分钟检查一次；是否真正备份由 cloud-auto 的 30 分钟节流决定。
			this.autoTimer = setInterval(() => {
				if (this.autoBackup && !this.busy && !this.autoRunning) {
					this.silentAuto();
				}
			}, 60 * 1000);
		},
		stopAutoTimer() {
			if (this.autoTimer) {
				clearInterval(this.autoTimer);
				this.autoTimer = null;
			}
		},
		onToggleAuto(e) {
			const enabled = !!(e && e.detail && e.detail.value);
			this.autoBackup = enabled;
			setAutoBackupEnabled(enabled);
			if (enabled) {
				uni.showToast({ title: '已开启，打开或回到小程序时将自动备份', icon: 'none' });
				this.silentAuto(true);
			} else {
				uni.showToast({ title: '已关闭自动备份', icon: 'none' });
			}
		},
		silentAuto(force) {
			if (this.busy || this.autoRunning) return;
			this.autoRunning = true;
			maybeAutoBackup({ force: !!force })
				.then((res) => {
					if (res && !res.skipped && !res.error) {
						return this.refresh();
					}
					return null;
				})
				.catch(() => {})
				.finally(() => {
					this.autoRunning = false;
				});
		},
		async login() {
			if (this.busy) return;
			this.busy = true;
			this.action = 'login';
			uni.showLoading({ title: '登录中…', mask: true });
			try {
				await ensureLogin();
				await this.refresh();
				uni.hideLoading();
				uni.showToast({ title: '登录成功', icon: 'success' });
			} catch (e) {
				uni.hideLoading();
				this.showError('登录失败', e);
			} finally {
				this.busy = false;
				this.action = '';
			}
		},
		backup() {
			if (this.busy) return;
			uni.showModal({
				title: '备份并对齐',
				content:
					'将以本机数据为准同步到云端：新增和修改会上传，本机已删除的记录也会从云端备份中移除。确定继续？',
				confirmText: '备份并对齐',
				success: (r) => {
					if (r.confirm) this.doBackup();
				},
			});
		},
		async doBackup() {
			this.busy = true;
			this.action = 'backup';
			this.progress = '准备备份…';
			uni.showLoading({ title: '备份中…', mask: true });
			try {
				const res = await backupAll({
					prune: true,
					onProgress: (p) => {
						const removed = p.removed ? `，清理云端旧记录 ${p.removed} 条` : '';
						this.progress = `正在同步 ${p.entity || ''}（累计 ${p.total} 条${removed}）`;
					},
				});
				uni.hideLoading();
				this.progress = '';
				await this.refresh();
				const removedText =
					res.deleted > 0 ? `\n同时移除了云端已删除的 ${res.deleted} 条旧记录。` : '';
				uni.showModal({
					title: '备份完成',
					content: `共同步 ${res.total} 条记录（含 ${res.singles} 项档案/设置）。${removedText}`,
					showCancel: false,
					confirmText: '好的',
				});
			} catch (e) {
				uni.hideLoading();
				this.progress = '';
				this.showError('备份失败', e);
			} finally {
				this.busy = false;
				this.action = '';
			}
		},
		restore() {
			if (this.busy) return;
			uni.showModal({
				title: '确认恢复',
				content: '恢复会清空并覆盖本机现有的对应数据，以云端备份为准。建议先备份当前数据。确定继续？',
				confirmText: '继续恢复',
				confirmColor: '#e5484d',
				success: (r) => {
					if (r.confirm) this.doRestore();
				},
			});
		},
		async doRestore() {
			this.busy = true;
			this.action = 'restore';
			this.progress = '准备恢复…';
			uni.showLoading({ title: '恢复中…', mask: true });
			try {
				const res = await restoreAll((p) => {
					this.progress = `正在恢复 ${p.entity || ''}（${p.count || 0} 条）`;
				});
				uni.hideLoading();
				this.progress = '';
				await this.refresh();
				uni.showModal({
					title: '恢复完成',
					content: `已恢复 ${res.restored} 条记录、${res.singles} 项档案/设置。为避免页面缓存覆盖，点击确定后将重启小程序。`,
					showCancel: false,
					confirmText: '重启小程序',
					success: () => {
						uni.reLaunch({ url: '/pages/home/index' });
					},
				});
			} catch (e) {
				uni.hideLoading();
				this.progress = '';
				this.showError('恢复失败', e);
			} finally {
				this.busy = false;
				this.action = '';
			}
		},
	},
};
</script>

<style lang="scss" scoped>
.page {
	padding: 24rpx 32rpx;
}
.card {
	background: #ffffff;
	border-radius: 28rpx;
	padding: 30rpx 28rpx;
	margin-bottom: 24rpx;
}
.status-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 14rpx 0;
}
.status-label {
	font-size: 26rpx;
	color: $text-3;
}
.status-value {
	font-size: 26rpx;
	color: #1f2430;
	max-width: 420rpx;
	text-align: right;
	word-break: break-all;
}
.status-badge {
	font-size: 24rpx;
	padding: 6rpx 20rpx;
	border-radius: 20rpx;
}
.status-badge.ok {
	color: #1a7f37;
	background: #e7f7ec;
}
.status-badge.warn {
	color: #b25e09;
	background: #fdf1e0;
}
.warn-card {
	background: #fff8ec;
}
.warn-title {
	display: block;
	font-size: 28rpx;
	font-weight: 700;
	color: #8a5300;
	margin-bottom: 14rpx;
}
.warn-text {
	display: block;
	font-size: 24rpx;
	line-height: 1.7;
	color: #6b5326;
	margin-bottom: 12rpx;
}
.warn-step {
	display: block;
	font-size: 24rpx;
	line-height: 1.7;
	color: #6b5326;
	margin: 6rpx 0;
}
.btn {
	width: 100%;
	height: 88rpx;
	line-height: 88rpx;
	border-radius: 24rpx;
	font-size: 29rpx;
	margin: 10rpx 0;
	border: none;
}
.btn.primary {
	background: linear-gradient(135deg, #4f6ef7, #38bdf8);
	color: #ffffff;
}
.btn.danger {
	background: #fdecec;
	color: #d33;
}
.btn[disabled] {
	opacity: 0.6;
}
.progress {
	display: block;
	text-align: center;
	font-size: 24rpx;
	color: $brand-primary;
	margin: 14rpx 0 4rpx;
}
.tip {
	display: block;
	font-size: 22rpx;
	line-height: 1.7;
	color: $text-3;
	margin-top: 14rpx;
}
.auto-box {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-top: 26rpx;
	padding-top: 24rpx;
	border-top: 1rpx solid #eef0f5;
}
.auto-texts {
	flex: 1;
	padding-right: 20rpx;
}
.auto-title {
	display: block;
	font-size: 27rpx;
	font-weight: 600;
	color: #1f2430;
	margin-bottom: 8rpx;
}
.auto-desc {
	display: block;
	font-size: 22rpx;
	line-height: 1.6;
	color: $text-3;
}
.auto-switch {
	flex-shrink: 0;
}
.section-title {
	display: block;
	font-size: 28rpx;
	font-weight: 700;
	margin-bottom: 14rpx;
}
.bullet {
	display: block;
	font-size: 23rpx;
	line-height: 1.8;
	color: #555d6b;
}
.safe-bottom {
	height: 60rpx;
}
</style>
