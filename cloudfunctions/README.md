# 微信云函数

## aiGenerate（生活库 AI 生成）

小程序端通过 `wx.cloud.callFunction({ name: 'aiGenerate' })` 调用，在服务端请求 DeepSeek，
避免把 API Key 写进小程序包，也不受小程序 request 合法域名限制。

### 部署步骤（只需一次）

1. 在微信开发者工具打开 `dist/build/mp-weixin`（或 `dist/dev/mp-weixin`）。
2. 顶部点击「云开发」，按提示开通并创建一个环境（5 人以内体验用基础套餐即可；
   免费体验期后的费用以微信云开发控制台为准）。
3. 开通后，左侧文件树会出现 `cloudfunctions/aiGenerate` 目录（同步脚本已复制进去）。
   - 若没有该目录，先在项目根目录运行 `npm run sync:cloud`，再重新编译。
4. 右键 `aiGenerate` → 「上传并部署：云端安装依赖（不上传 node_modules）」。
   本函数无第三方依赖，也可选「上传并部署：所有文件」。
5. 在云开发控制台：云函数 → `aiGenerate` → 配置 → 环境变量，新增：
   - `DEEPSEEK_API_KEY` = 你的 DeepSeek Key（必填）
   - `DEEPSEEK_MODEL` = `deepseek-chat`（选填，默认即此值）
6. 云函数超时时间设为 60 秒（`config.json` 已声明；如控制台未同步，请手动改）。
7. 回到小程序：美食/运动页输入名称 → 点「✨AI 生成」，生成后先预览、可修改，再保存入库。

### 安全注意

- Key 只保存在云函数环境变量，**不要**写进 `src/`、小程序前端或提交到 GitHub。
- 若 Key 曾在聊天、截图中明文出现，建议到 DeepSeek 控制台轮换（重置）后再配置。
- 云函数当前未做登录鉴权（5 人内体验）。若后续公开上线，应在函数内校验
  `cloud.getWXContext().OPENID` 白名单，并增加频率限制，避免 Key 被刷量。

### 本地同步

`npm run sync:cloud` 会把本目录复制到编译产物的 `cloudfunctions/` 下，
并给产物 `project.config.json` 写入 `cloudfunctionRoot: "cloudfunctions/"`。
每次重新 `build:mp-weixin` 后如发现云函数目录消失，重新执行一次该命令即可。
