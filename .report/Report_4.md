# 第四步：完成基础架构与核心文件浏览功能（实施计划 1–3）

## 1. 导航骨架、状态与移动端修复

- 修复移动端弹出侧栏被 HeaderBar 覆盖的问题：侧栏与遮罩层级提高到 HeaderBar 之上，点击遮罩可关闭。
- 接入 `vue-router`：
  - `/login`
  - `/files/:path*`（第一段为 source 名，其余为目录/文件路径）
  - `/settings?category=...`
  - `/tools/:toolName?`
  - 未匹配路由重定向 `/files`。
- 增加路由守卫：
  - 初始化会话 `GET /api/users?username=self`。
  - 未登录访问受保护路由时跳转 `/login?redirect=...`。
  - 已登录访问 `/login` 重定向 `/files`。
  - 缺少 source 路径时跳转默认 source。
- 页面状态迁移到 `src/store/app.js`：用户、sources、当前 source/path/title、当前文件状态、sessionId。
- 标题与 `document.title` 随路由和资源更新。
- 返回、历史记录、预览上一项/下一项、设置页返回、移动端侧栏隐藏/展开均接入真实路由历史。

## 2. 真实认证与 API 数据层

- 新增 `src/api/client.js`：
  - 统一 `fetch` 封装：`sessionId` header、cookie credentials、401 会话失效处理、错误解析、请求取消。
  - 认证：`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/users?username=self`。
  - 来源配置：`GET /api/settings/sources`。
  - 资源：目录/文件读取、文本内容读取、创建文件夹、上传、批量删除、重命名、移动/复制、下载/内联预览 URL。
  - 搜索：`GET /api/tools/search`。
  - 分享：`POST /api/share`、`GET /api/share/list`、分享链接生成。
- 新增 `src/store/app.js`：会话初始化、登录/登出、用户与来源加载、当前浏览位置。
- `LoginView.vue` 改为真实登录流程，成功后按 `redirect` 或 `/files` 跳转，并显示服务端错误。
- `FilesView.vue` 移除 mock 文件树，目录列表与文件内容全部来自后端 API。
- Vite 开发代理 `/api` 与 `/public/api` 到 `VITE_BACKEND_URL`（默认 `http://127.0.0.1:8080`）。
- 提供可选开发用 mock 后端脚本 `frontend/scripts/mock-backend.js`（`bun run mock`），仅用于无真实后端时预览界面。

## 3. 核心文件浏览与操作

- 文件列表：
  - 真实目录/文件渲染、面包屑导航、点击目录进入、点击文件打开真实预览页。
  - 列表/网格切换、按名称/大小/修改时间/类型排序。
  - 目录空状态、加载中、加载失败重试、搜索无结果状态页。
- 搜索：HeaderBar 搜索栏接入真实 `/api/tools/search`，支持防抖与结果跳转，无结果/失败状态展示。
- 新建文件夹：InputDialog 输入名称，调用 API 后刷新列表。
- 上传：支持文件选择与拖放上传，带进度状态，完成后刷新列表。
- 多选与批量操作：复制到目录、移动到目录、重命名（单选）、下载（单文件/批量 zip）、删除确认（AlertDialog）、分享。
- 分享：ShareDialog 支持标题、密码、修改/上传/删除权限，创建后复制分享链接。
- 预览：
  - 文本/Markdown 读取真实内容显示。
  - 图片/视频/音频/PDF 使用内联资源 URL。
  - 未知类型显示占位状态。
  - 显示真实名称、路径、大小、修改时间、类型。
  - 支持 HeaderBar/页面内上一项、下一项和返回父目录。

## 验证

- `bun run build` 通过。
- 使用临时本地模拟后端验证了登录、来源加载、目录浏览、文件内容预览、搜索、新建文件夹、路由回退、按钮/弹层交互。
- 真实运行需在 `127.0.0.1:8080` 启动 FileBrowser 后端，或设置 `VITE_BACKEND_URL`；无后端时可运行 `bun run mock` 使用开发模拟后端。
- 未提交任何 mock 后端代码（仅提供显式开发脚本）。

## 仍需后续完成

- 设置页所有分类仍为界面原型，尚未接入真实设置/用户/分享管理 API。
- 工具页仅界面原型，未实现各工具真实数据与后端调用。
- 旧版完整 prompts 体系（上传队列分块/暂停、归档/解压、路径选择器、用户编辑等）尚未迁移。
- 音频/视频高级能力（HLS、字幕、歌词、播放队列、转码）、Markdown/HTML 分栏编辑器、EPUB/DOCX/3D/OnlyOffice/WOPI 尚未接入。
- 公开分享浏览页、分享管理页、i18n、PWA、实时 SSE、系统通知与完整可访问性验证待补。
