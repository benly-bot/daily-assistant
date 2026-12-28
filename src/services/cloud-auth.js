/**
 * CloudBase 初始化与微信 OpenID 静默登录
 *
 * 仅在微信小程序端使用。登录成功后，CloudBase 数据网关会在每次 rdb 请求的
 * JWT 中注入 sub（用户唯一标识），数据库 RLS 策略据此做行级隔离。
 */
import cloudbaseSDK from '@cloudbase/js-sdk';
import uniAdapter from '@cloudbase/adapter-uni-app';
import {
	CLOUD_ENV_ID,
	CLOUD_REGION,
	CLOUD_PUBLISHABLE_KEY,
} from './cloud-config.js';

// 微信云开发通道：signInWithOpenId 的 useWxCloud 模式依赖它。
// 与 src/services/ai.js 使用同一环境，wx.cloud.init 重复调用同一环境无副作用。
// #ifdef MP-WEIXIN
try {
	if (typeof wx !== 'undefined' && wx.cloud && CLOUD_ENV_ID) {
		wx.cloud.init({ env: CLOUD_ENV_ID, traceUser: true });
	}
} catch (e) {
	console.warn('[cloud-auth] wx.cloud init failed', e);
}
// #endif

let appInstance = null;
let authInstance = null;
let adapterApplied = false;

/** 是否完成了最基本的前端配置（环境 ID + Publishable Key） */
export function isCloudConfigured() {
	return Boolean(CLOUD_ENV_ID && CLOUD_PUBLISHABLE_KEY);
}

/** 获取（并惰性初始化）CloudBase app 单例 */
export function getCloudApp() {
	if (appInstance) return appInstance;

	if (!CLOUD_ENV_ID) {
		throw new Error('未配置云环境 ID（CLOUD_ENV_ID）');
	}

	// uni-app 多端适配器；重复调用 useAdapters 无副作用，做一次保护
	if (!adapterApplied) {
		try {
			if (uniAdapter && typeof cloudbaseSDK.useAdapters === 'function') {
				cloudbaseSDK.useAdapters(uniAdapter, { uni });
			}
			adapterApplied = true;
		} catch (e) {
			console.warn('[cloud-auth] 适配器初始化失败（可忽略，微信端通常已内置）', e);
		}
	}

	const initOptions = { env: CLOUD_ENV_ID };
	if (CLOUD_REGION) initOptions.region = CLOUD_REGION;
	if (CLOUD_PUBLISHABLE_KEY) initOptions.accessKey = CLOUD_PUBLISHABLE_KEY;

	appInstance = cloudbaseSDK.init(initOptions);
	return appInstance;
}

/**
 * 获取 Auth 实例（单例）。
 *
 * 注意：@cloudbase/js-sdk v3 中 app.auth 既是创建实例的工厂函数，又通过
 * Object.assign 合并了 Auth 实例成员；不能写成 `auth.call(app)`——其 `.call`
 * 可能被合并进来的同名实例属性覆盖，运行时会报 “auth.call is not a function”。
 * 这里直接以 app.auth(options) 调用，并对“本身已是实例”的形态做兜底。
 */
function getAuth() {
	if (authInstance) return authInstance;

	const app = getCloudApp();
	if (!app) {
		throw new Error('CloudBase 初始化失败：未获取到 app 实例');
	}

	if (typeof app.auth === 'function') {
		try {
			authInstance = app.auth({ persistence: 'local' });
		} catch (e) {
			// 个别版本 app.auth 本身就是可用的 Auth 实例（不可作为工厂调用），
			// 调用抛错时退回直接使用该属性。
			authInstance = app.auth;
		}
	} else {
		authInstance = app.auth;
	}

	if (!authInstance) {
		throw new Error('CloudBase Auth 初始化失败：未获取到 auth 实例');
	}
	return authInstance;
}

/** 从登录/会话返回结构中尽量取出用户 ID */
function pickUserId(data) {
	if (!data) return null;
	const user = data.user || (data.session && data.session.user);
	const session = data.session;
	return (
		(data.claims && data.claims.sub) ||
		(user && (user.id || user.uid)) ||
		(session && (session.sub || (session.user && (session.user.id || session.user.uid)))) ||
		null
	);
}

/**
 * 确保已登录，返回当前用户标识 uid（即 JWT sub，也是 RLS 的 owner_id）。
 * 已有有效会话时直接复用，否则发起微信 OpenID 静默登录。
 * @returns {Promise<{uid:string, user:object|null}>}
 */
export async function ensureLogin() {
	if (!isCloudConfigured()) {
		throw new Error(
			'尚未配置 Publishable Key。请在腾讯云 CloudBase 控制台生成后填入 src/services/cloud-config.js，再重新编译。'
		);
	}

	const auth = getAuth();

	// 1. 尝试复用已有会话
	let sessionData = null;
	try {
		const res = await auth.getSession();
		if (res && res.error) throw res.error;
		sessionData = (res && res.data) || null;
	} catch (e) {
		sessionData = null;
	}

	// 2. 无会话则微信 OpenID 静默登录（v3 返回 {data,error}，旧版可能 throw）
	if (!sessionData || !sessionData.session) {
		let loginRes;
		try {
			loginRes = await auth.signInWithOpenId({ useWxCloud: true });
		} catch (e) {
			throw new Error(e.message || '微信登录失败，请重试');
		}
		if (loginRes && loginRes.error) {
			throw new Error(loginRes.error.message || '微信登录失败，请确认已在控制台开启 OpenID 登录');
		}
		sessionData = (loginRes && loginRes.data) || null;
	}

	if (!sessionData || !sessionData.session) {
		throw new Error('微信登录未返回有效会话，请稍后重试');
	}

	// 3. 优先用 JWT claims.sub（与 RLS 中 auth_uid() 完全一致）
	let uid = null;
	try {
		const claimsRes = await auth.getClaims();
		if (claimsRes && claimsRes.error) throw claimsRes.error;
		uid = claimsRes && claimsRes.data && claimsRes.data.claims && claimsRes.data.claims.sub;
	} catch (e) {
		uid = null;
	}
	if (!uid) uid = pickUserId(sessionData);

	if (!uid) {
		throw new Error('登录成功但未能获取用户标识（sub），请检查身份认证配置');
	}

	return { uid: String(uid), user: sessionData.user || null };
}

/**
 * 仅查询当前登录 uid，不主动拉起登录。
 * @returns {Promise<string|null>}
 */
export async function getCurrentUid() {
	if (!isCloudConfigured()) return null;
	try {
		const auth = getAuth();
		const res = await auth.getSession();
		const sessionData = (res && res.data) || null;
		if (!sessionData || !sessionData.session) return null;

		let uid = null;
		try {
			const claimsRes = await auth.getClaims();
			uid = claimsRes && claimsRes.data && claimsRes.data.claims && claimsRes.data.claims.sub;
		} catch (e) {
			uid = null;
		}
		return String(uid || pickUserId(sessionData) || '') || null;
	} catch (e) {
		return null;
	}
}
