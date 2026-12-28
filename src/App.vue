<script>
import { initStorage } from './utils/storage.js';

// 自动备份开关本地键（与 services/cloud-auto.js 中的定义保持一致）。
const AUTO_ENABLED_KEY = 'cloud_auto_backup_enabled';
// 启动 / 回前台后延迟触发，等待首页渲染与本地存储就绪。
const AUTO_START_DELAY_MS = 3000;

// 仅微信小程序端引入云备份调度。
// 注意：不能在这里用动态 import() 做“按需加载”——uni 编译到微信小程序时会把
// import() 降级成普通字符串，运行时拿不到模块。cloud-auth 顶层的 wx.cloud.init
// 是幂等且包了 try/catch 的；真正的备份请求仍受开关、登录态与 30 分钟节流控制，
// 用户未开启自动备份时 maybeAutoBackup 会立即返回，不发起任何网络请求。
// #ifdef MP-WEIXIN
import { maybeAutoBackup } from './services/cloud-auto.js';
// #endif

export default {
	onLaunch() {
		// 初始化本地数据库（App 端 SQLite / H5 端 storage）
		this.storageReady = initStorage()
			.then(() => console.log('[App] 本地存储初始化完成'))
			.catch((e) => {
				console.error('[App] 存储初始化失败', e);
			});
	},
	onShow() {
		// 回到前台：待办 store 接入后在此重排通知、刷新天气缓存
		console.log('[App] onShow');
		this.scheduleCloudAutoBackup();
	},
	onHide() {
		console.log('[App] onHide');
		// 切到后台时取消尚未执行的延迟备份，下次回前台重新计时。
		if (this.autoBackupTimer) {
			clearTimeout(this.autoBackupTimer);
			this.autoBackupTimer = null;
		}
	},
	methods: {
		/**
		 * 全局自动备份入口（仅微信小程序）。
		 * 先做最轻量的本地开关判断与延迟调度，登录态 / 节流 / 并发锁都在
		 * services/cloud-auto.js 内，且任何异常都不得影响小程序正常使用。
		 */
		scheduleCloudAutoBackup() {
			// #ifdef MP-WEIXIN
			try {
				if (uni.getStorageSync(AUTO_ENABLED_KEY) !== '1') return;
			} catch (e) {
				return;
			}

			if (this.autoBackupTimer) clearTimeout(this.autoBackupTimer);
			this.autoBackupTimer = setTimeout(() => {
				this.autoBackupTimer = null;
				this.runCloudAutoBackup();
			}, AUTO_START_DELAY_MS);
			// #endif
		},
		async runCloudAutoBackup() {
			// #ifdef MP-WEIXIN
			try {
				if (this.storageReady) await this.storageReady;
				const res = await maybeAutoBackup();
				if (res && !res.skipped && !res.error) {
					console.log('[App] 自动云备份完成', res);
				}
			} catch (e) {
				console.warn('[App] 自动云备份未执行', e);
			}
			// #endif
		},
	},
};
</script>

<style lang="scss">
/* 全局公共样式 */
page {
	background-color: #f4f6fb;
	color: #1f2937;
	font-size: 28rpx;
}

view,
text {
	box-sizing: border-box;
}

/* 通用卡片 */
.app-card {
	background: #ffffff;
	border-radius: 32rpx;
	padding: 32rpx;
	box-shadow: 0 8rpx 28rpx rgba(31, 45, 80, 0.05);
}

/* 通用主按钮 */
.app-btn {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 92rpx;
	border-radius: 28rpx;
	background: linear-gradient(135deg, #4f6ef7, #38bdf8);
	color: #ffffff;
	font-size: 30rpx;
	font-weight: 700;
	box-shadow: 0 16rpx 36rpx rgba(79, 110, 247, 0.28);
}

/* 安全区底部留白 */
.safe-bottom {
	height: calc(20rpx + env(safe-area-inset-bottom));
}
</style>
