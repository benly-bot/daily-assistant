<script>
import { initStorage } from './utils/storage.js';

export default {
	onLaunch() {
		// 初始化本地数据库（App 端 SQLite / H5 端 storage）
		initStorage()
			.then(() => console.log('[App] 本地存储初始化完成'))
			.catch((e) => console.error('[App] 存储初始化失败', e));
	},
	onShow() {
		// 回到前台：待办 store 接入后在此重排通知、刷新天气缓存
		console.log('[App] onShow');
	},
	onHide() {
		console.log('[App] onHide');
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
