-- =============================================================================
-- 002_storage_life_images_rls.sql
-- 个人日常助手 · 美食/运动图片云存储桶 + 多用户隔离（CloudBase PG 模式）
--
-- 执行位置：腾讯云 CloudBase 控制台 -> 数据库 -> PostgreSQL -> SQL 编辑器，
--           选择本环境（daily-d1ghkhqgi5fef5032）对应的数据库后整体执行。
--
-- 设计：
--   桶名：life-images（私有桶，不开放匿名公有读）。
--   对象路径约定：<uid>/<模块>/<时间戳-随机>.<扩展名>
--       例：u_abc123/food/1735400000-8f3a.jpg
--   路径第一级 <uid> 与 public.user_data.owner_id 完全同源，
--   均为 public.auth_uid()（CloudBase 登录 JWT 中的 sub）。
--
--   RLS 保证：登录用户只能读/传/改/删自己 <uid>/ 目录下的对象；
--   非本人、未登录（anon）一律拒绝。
--
--   AI 生图 / 网络图片转存由云函数以 service_role（管理端）身份执行，
--   管理端默认绕过 RLS，但仍统一写入 <uid>/ 前缀，因此用户本人可正常读取。
--
-- 备注：
--   - 若已在控制台界面手动创建过同名桶，第 1 步会自动跳过（ON CONFLICT）。
--   - 若第 1 步因平台版本字段差异报错，可改为在「云存储 -> 存储管理 -> 创建存储桶」
--     界面创建名为 life-images 的私有桶（仅图片、10MB），然后只执行第 2 步策略。
--   - storage.objects 由平台默认开启 RLS 且三角色默认有表级权限，
--     因此这里只创建 Policy，不额外 GRANT / ALTER，避免覆盖平台托管配置。
-- =============================================================================

-- 1. 创建图片桶（幂等） --------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'life-images',
  'life-images',
  false,                                  -- 私有桶；能否读取由下面的 SELECT RLS 决定
  10 * 1024 * 1024,                       -- 单文件 10MB 上限（前端会先压缩）
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- 登录用户可读取该桶的元数据（SDK / 控制台枚举桶时需要；不含对象内容）。
DROP POLICY IF EXISTS life_images_buckets_select ON storage.buckets;
CREATE POLICY life_images_buckets_select ON storage.buckets
  FOR SELECT
  TO authenticated
  USING (id = 'life-images');

-- 2. storage.objects 四条私有策略 ----------------------------------------------
-- 路径第一级目录必须等于当前登录用户 sub。
-- storage.foldername(name) 是平台预置函数，把 'u_abc/food/a.jpg' 解析为数组，
-- 取 [1] 即用户目录；对象名不含 '/' 时为 NULL，比较结果为假，安全拒绝。

-- 2.1 仅本人可读（展示图片、换取临时签名链接）
DROP POLICY IF EXISTS life_images_select_own ON storage.objects;
CREATE POLICY life_images_select_own ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'life-images'
    AND (storage.foldername(name))[1] = public.auth_uid()
  );

-- 2.2 仅本人可上传到自己的目录（小程序端直传）
DROP POLICY IF EXISTS life_images_insert_own ON storage.objects;
CREATE POLICY life_images_insert_own ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'life-images'
    AND (storage.foldername(name))[1] = public.auth_uid()
  );

-- 2.3 仅本人可覆盖 / 更新元数据
DROP POLICY IF EXISTS life_images_update_own ON storage.objects;
CREATE POLICY life_images_update_own ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'life-images'
    AND (storage.foldername(name))[1] = public.auth_uid()
  )
  WITH CHECK (
    bucket_id = 'life-images'
    AND (storage.foldername(name))[1] = public.auth_uid()
  );

-- 2.4 仅本人可删除
DROP POLICY IF EXISTS life_images_delete_own ON storage.objects;
CREATE POLICY life_images_delete_own ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'life-images'
    AND (storage.foldername(name))[1] = public.auth_uid()
  );

-- =============================================================================
-- 3. 执行后核对（SQL 编辑器为管理员身份，只能确认“策略已创建”，
--    不能用它验证用户隔离；隔离需在小程序里用 A 账号上传、B 账号不可见来验证）：
--
--   SELECT id, public, file_size_limit, allowed_mime_types
--   FROM storage.buckets WHERE id = 'life-images';
--
--   SELECT policyname, cmd, roles
--   FROM pg_policies
--   WHERE schemaname = 'storage'
--     AND tablename = 'objects'
--     AND policyname LIKE 'life_images_%'
--   ORDER BY cmd;
--
-- 预期：1 个桶（public=false）+ objects 上 SELECT/INSERT/UPDATE/DELETE 4 条策略。
-- =============================================================================
