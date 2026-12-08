# 个人日常助手 V1（uni-app + Vue3 + Vite）

纯本地、无账号、无独立后端的个人自用移动应用。四个主标签页：今日、计划、记录、我的。

## 技术栈

- uni-app（Vue 3 `<script setup>` / Options 混用）、Vite 5、Pinia 2.1.7、sass
- 天气：Open-Meteo（免密钥，直连）
- 本地存储：App 端 plus.sqlite + plus.io；H5 端 uni.storage 模拟

## 运行方式

```bash
# 安装依赖（模板依赖树需要 legacy-peer-deps）
npm install --legacy-peer-deps

# H5 开发
npm run dev:h5

# H5 生产构建
npm run build:h5

# App 端：用 HBuilderX 打开本目录，使用标准基座真机运行/打包
```

## 目录结构

```
src/
├── pages/
│   ├── home/index.vue        今日：天气卡、三类建议、今日计划与提醒
│   ├── plan/index.vue        计划：今天/本周/已完成分段
│   ├── task/edit.vue         待办新建/编辑（日期、时间、提醒、重复）
│   ├── note/index.vue        记录：时间线 / 相册墙
│   ├── note/edit.vue         图文记录新建/编辑（心情、图片、地点）
│   ├── note/detail.vue       记录详情（图片预览、编辑、删除）
│   ├── me/index.vue          我的：档案、统计、菜单
│   └── profile/edit.vue      档案编辑（昵称、城市、体质、偏好、禁忌）
├── stores/                   task / note / weather / profile
├── utils/                    storage / request / file / notify / date / location / advice
├── services/weather.js       Open-Meteo 地理编码与预报
├── constants/weatherCode.js  WMO 天气码映射
└── pages.json / manifest.json / App.vue / main.js
```

## 本地数据表

- 实体表：task、note、advice、file_object、weather_snapshot（id + JSON 数据，字段变更无需改表）
- 单例表：app_meta，键 profile、app_meta
- App 端图片持久化目录：`_doc/images/`；数据库：`_doc/daily_assistant.db`
- 天气缓存 TTL：30 分钟，缓存优先、过期自动刷新

## H5 已验收（0 控制台错误、0 失败请求）

- 待办新建 → 勾选 → 已完成，全链路通过；同会话 reload 数据保留
- Open-Meteo 真实数据拉取、天气卡渲染、缓存命中（reload 后 0 请求）
- 规则引擎三类建议及生成依据；与档案（怕冷/怕热、禁忌）联动
- 图文记录新建、图片上传、相册墙、详情、持久化

## 待真机标准基座验证（H5 无法覆盖 plus 能力）

- plus.sqlite 真实建库建表与读写
- plus.io 图片复制到 `_doc/images/` 后重启仍可显示
- plus.push 本地通知按提醒时间实际推送、权限申请流程
- 定位 uni.getLocation 在真机的授权与降级

## V2 待决项

大模型选型、BaaS/对象存储厂商与区域、账号体系、应用名称/图标/视觉风格、是否并行发布微信小程序。
