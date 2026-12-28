-- =============================================================================
-- 001_user_data_rls.sql
-- 个人日常助手 · 云端多用户隔离（PostgreSQL Row Level Security）
--
-- 在腾讯云 CloudBase 控制台 -> 数据库 -> PostgreSQL -> SQL 编辑器中，
-- 选择本环境对应的数据库后整体执行。
--
-- 设计：
--   所有业务表（task/note/recipe/exercise/...）的每一行，以及 profile 等单例，
--   都以 JSONB 形式存放在统一的 user_data 表中；
--   owner_id 为 CloudBase 登录用户 JWT 中的 sub（微信 OpenID 登录后的用户唯一标识）。
--   RLS 策略保证：每个用户只能 SELECT/INSERT/UPDATE/DELETE 自己 owner_id 的行，
--   即使前端传入他人的 owner_id，也会被 WITH CHECK / USING 拒绝。
-- =============================================================================

-- 1. 统一数据表 ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_data (
  owner_id   VARCHAR(64) NOT NULL DEFAULT (
    NULLIF(current_setting('request.jwt.claims', true), '')::json ->> 'sub'
  ),
  entity     TEXT        NOT NULL,
  record_id  TEXT        NOT NULL,
  data       JSONB       NOT NULL,
  deleted    BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pk_user_data PRIMARY KEY (owner_id, entity, record_id)
);

-- 按用户 + 实体 + 更新时间查询/增量同步时使用
CREATE INDEX IF NOT EXISTS idx_user_data_owner_entity_updated
  ON public.user_data (owner_id, entity, updated_at);

-- 2. updated_at 自动刷新 ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_data_updated ON public.user_data;
CREATE TRIGGER trg_user_data_updated
  BEFORE UPDATE ON public.user_data
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. 封装“当前登录用户 sub” ----------------------------------------------------
-- request.jwt.claims 由 CloudBase 数据访问网关在每次请求时注入。
CREATE OR REPLACE FUNCTION public.auth_uid()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true), '')::json ->> 'sub';
$$;

-- 4. 开启行级安全 -------------------------------------------------------------
ALTER TABLE public.user_data ENABLE ROW LEVEL SECURITY;

-- 只有“已登录用户（authenticated）”能访问本表；
-- 仅持有 Publishable Key、尚未登录的 anon 角色不给任何表权限。
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_data TO authenticated;
-- 云函数 / 管理端（service_role）保留完全权限，便于后续运维与迁移。
GRANT ALL ON public.user_data TO service_role;

-- 5. 四条私有策略：增删改查都必须命中自己的 owner_id ---------------------------
DROP POLICY IF EXISTS user_data_select_own ON public.user_data;
CREATE POLICY user_data_select_own ON public.user_data
  FOR SELECT
  TO authenticated
  USING (owner_id = public.auth_uid());

DROP POLICY IF EXISTS user_data_insert_own ON public.user_data;
CREATE POLICY user_data_insert_own ON public.user_data
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = public.auth_uid());

DROP POLICY IF EXISTS user_data_update_own ON public.user_data;
CREATE POLICY user_data_update_own ON public.user_data
  FOR UPDATE
  TO authenticated
  USING (owner_id = public.auth_uid())
  WITH CHECK (owner_id = public.auth_uid());

DROP POLICY IF EXISTS user_data_delete_own ON public.user_data;
CREATE POLICY user_data_delete_own ON public.user_data
  FOR DELETE
  TO authenticated
  USING (owner_id = public.auth_uid());

-- =============================================================================
-- 验证（用普通登录态请求，而非 SQL 编辑器管理员身份）：
--   SELECT owner_id, entity, count(*)
--   FROM public.user_data
--   GROUP BY owner_id, entity;
-- 预期：只能看到当前登录用户自己的行。
-- =============================================================================
