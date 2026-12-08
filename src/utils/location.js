/**
 * 定位工具：封装 uni.getLocation
 */

/**
 * 获取当前经纬度
 * @returns {Promise<{latitude:number, longitude:number}>}
 */
export function getLocation() {
	return new Promise((resolve, reject) => {
		uni.getLocation({
			type: 'gcj02',
			altitude: false,
			success: (res) => {
				resolve({ latitude: res.latitude, longitude: res.longitude });
			},
			fail: (err) => {
				reject(new Error((err && err.errMsg) || '定位失败'));
			},
		});
	});
}

/**
 * 尝试定位，失败时返回 null（由调用方降级到默认/手动城市）
 */
export function tryGetLocation() {
	return getLocation().catch((e) => {
		console.warn('[location] 定位不可用', e.message);
		return null;
	});
}
