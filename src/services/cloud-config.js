/**
 * 云端多用户隔离配置（微信云开发 CloudBase · PostgreSQL 模式）
 *
 * 上线前需要在腾讯云 CloudBase 控制台完成两件事：
 * 1. 身份认证 → 登录方式：开启「微信小程序 / OpenID 登录」，登录模式选「自动注册」。
 * 2. API Key 配置：生成 Publishable Key（客户端公开令牌），粘贴到下面 CLOUD_PUBLISHABLE_KEY。
 *    注意：Publishable Key 本来就是设计给前端公开使用的，数据安全由数据库 RLS 策略保证；
 *    切勿把服务端管理用的 API Key / 私钥放进小程序。
 *
 * 建表与行级安全策略见：cloudbase/sql/001_user_data_rls.sql
 */

// 云环境 ID（与 src/services/ai.js 中的环境保持一致）
export const CLOUD_ENV_ID = 'daily-d1ghkhqgi5fef5032';

// 地域：微信云开发环境通常为 ap-shanghai；如控制台环境概览显示其他地域，请同步修改
export const CLOUD_REGION = 'ap-shanghai';

// Publishable Key（前端公开令牌）。未填写时云备份功能会提示先完成配置，不影响本地功能。
export const CLOUD_PUBLISHABLE_KEY = '';

// 所有实体数据统一存放的 PG 表名
export const CLOUD_TABLE = 'user_data';

// 单例数据（profile / app_meta）在 user_data.entity 中使用的分区名
export const SINGLE_ENTITY = '__single__';

// 批量 upsert / 分页拉取的每批条数
export const BATCH_SIZE = 100;
export const PAGE_SIZE = 1000;

// 本机记录最近一次成功备份时间使用的 storage key
export const LAST_BACKUP_KEY = 'cloud_last_backup_at';
