# 第五步：推进到可部署使用状态

## 1. 工具链与构建链路

- 已安装：
  - Node.js `v26.15.1`
  - npm `11.21.3`
  - Go `1.27.5`
- 验证 `make build` 完整通过：
  - `frontend`: `npm run build`
  - `make embed-frontend`：将 `frontend/dist` 嵌入 `backend/internal/web/dist`
  - `backend`: `go build -o filebrowser`
- 构建产物结构已对齐后端嵌入要求：
  - `dist/public/index.html`（Go 模板）
  - `dist/assets/*`
  - `dist/img/icons/favicon.svg`、`favicon.png`
- `frontend/package-lock.json` 已生成，便于 npm 复现构建。

## 2. 后端模板、CSP 与运行时配置

- 新增 `frontend/public/index.html` 后端模板：
  - 注入 `#app-config`（`globalVars`）
  - CSP nonce 内联脚本
  - 标题、favicon、PWA manifest、主题色、暗色初始模式
  - 外部 module script 由后端 `script-src 'self'` 放行
  - 通过 Vite `experimental.renderBuiltUrl` 输出 `{{ .htmlVars.staticURL }}/assets/...`
- 新增 `frontend/src/config.js`：
  - 读取 `#app-config` / `window.globalVars`
  - 规范化 `baseURL`
  - 提供 `apiPath()` / `publicPath()`
- 所有 API、内联预览、下载与分享链接改用运行时 `baseURL`。
- Router 使用 `createWebHistory(globalVars.baseURL)`，支持根路径与子路径部署。
- 登录页、About 图标/名称、页面标题、默认主题均读取后端配置。
- Vite 开发代理保持 cookie 域名一致（移除 `changeOrigin`）。

## 3. 真实后端联调与修复

使用真实 FileBrowser 后端（Go 1.27.5 构建，配置测试 source、SQLite 与 password 认证）完成联调，修复：

- **静态资源 404**：嵌入 `img/icons/favicon.svg` 与 `favicon.png`；PWA 图标可正常生成；404 静态响应不再设置长缓存 `Cache-Control`。
- **内联预览**：
  - 图片/PDF 使用 `/api/resources/view`（带 `viewToken`），不再依赖下载口径；
  - 音频/视频使用 `/api/media/stream`（带 `viewToken`），避免 `/resources/download?inline=true` 对媒体返回 403；
  - 无 `viewToken` 时回退到 inline download URL。
- **搜索**：`sources` 改为逗号拼接匹配后端；使用 `globalVars.minSearchLength` 限制过短查询。
- **上传**：回退到后端支持的简单原始流上传（`POST /api/resources?source=&path=&override=true`），移除会要求 upload session 的额外 header。
- **重命名**：`action` 改为 `rename`。
- **批量操作反馈**：删除/移动/复制/重命名会检查响应 `failed` 列表，部分失败不再误报全部成功。
- **登录错误**：登录接口 401 不再统一显示 “Session expired”，而是展示后端错误文本（如密码错误/需改密）。
- **登出**：读取后端 `logoutUrl`，对 OIDC/Proxy/LDAP/JWT 外跳登出地址进行跳转，普通密码模式回到 SPA `/login`。
- **登录方式**：密码表单在 password 或 LDAP 可用时显示；OIDC 入口附带 `redirect` 参数。
- **搜索导航**：路由变化时自动清除搜索态。
- **关于对话框**：更新为真实应用名称/版本来源与 FileBrowser 链接。

## 4. 面向部署的界面收敛

为避免部署后暴露假功能，暂时隐藏未完成入口：

- **Tools**：移除侧栏入口，`/tools` 重定向到 `/files`（`ToolsView.vue` 保留为后续开发）。
- **设置**：
  - 仅保留 `Appearance`（主题/强调色本地持久化）与 `Account`（真实用户名/权限、真实退出登录）。
  - 隐藏 Behavior、Users、Shares 等占位分类。
- **分享**：隐藏文件操作栏/底部栏的分享按钮（公开分享浏览页尚未实现，避免生成不可用链接）。
- **文件列表**：移除无实际行为的收藏星标与 Visible Columns 假菜单。
- **主菜单/搜索栏**：移除 Help 占位、Search Filter 占位；搜索栏仅保留真实搜索。
- **选择操作栏**：为移动端隐藏文字后的图标按钮补充 `aria-label` 与 tooltip。

## 5. 真实后端验证结果

已执行并通过：

- `make build` 成功生成 `backend/filebrowser`
- 启动真实后端并访问嵌入的新前端（`http://localhost:8080`）
- 真实登录（password 认证）→ `/files/Test` 列表加载
- 深层链接直接刷新 `/files/Test/docs/plan.md` → 正确加载文件预览
- 文本内容读取与预览
- 新建文件夹（真实创建并刷新列表）
- 上传文件（UI 文件选择触发，文件写入磁盘并刷新）
- 重命名（真实修改）
- 复制到 `/docs`（真实生成副本）
- 删除（真实删除并刷新）
- 搜索（真实索引搜索结果与跳转）
- 静态资源 favicon/loginIcon/PWA 图标正常返回
- Vite 开发代理登录 cookie 可保持（`/api/users?username=self` 200）

## 6. 部署方式

### 推荐：整体构建（前端嵌入后端）

```bash
cd /home/wiesn/repos/filebrowser
make build
# 产物：backend/filebrowser
```

启动后端，例如：

```bash
./backend/filebrowser -c /path/to/config.yaml
```

最小配置要点：

```yaml
http:
  port: 8080
  baseURL: "/"        # 子路径部署如 "/fb/" 也支持
server:
  database:
    path: "/path/to/filebrowser.sqlite"
  cacheDir: "/path/to/cache"
  sources:
    - path: "/path/to/files"
      name: "Files"
auth:
  methods:
    password:
      enabled: true
      adminUsername: "admin"
      adminPassword: "your-strong-password"  # 不要用默认 "admin"（会触发随机密码+强制改密）
      minLength: 5
      signup: false
frontend:
  name: "FileBrowser"
```

浏览器访问 `http://<host>:8080/`。

### 仅前端构建 + 反向代理（可选）

- 将 `frontend/dist` 静态托管，配置 SPA fallback 到 `public/index.html`。
- 将 `/api`、`/public/api` 反向代理到 FileBrowser 后端。
- 该方式无法获得后端注入的 `#app-config` 与 CSP nonce 模板，推荐优先使用整体构建。

### 开发预览

```bash
# 终端 1：真实后端
cd backend && go run . -c /path/to/config.yaml
# 终端 2：前端开发服务器（代理 /api 与 /public/api）
cd frontend && npm run dev
```

无真实后端时可使用开发模拟后端（仅开发）：

```bash
cd frontend && npm run mock
```

## 7. 当前部署限制

- 认证仅完整支持 password 登录；LDAP/OIDC 提供入口，但 TOTP/Recaptcha/Passkey/强制改密流程未实现；启用这些方式前需谨慎。
- 公开分享页、分享管理页未实现，分享入口已隐藏。
- 设置页仅 Appearance（浏览器本地持久化）与 Account；尚未同步后端用户偏好。
- Tools 页未接入真实后端，已隐藏。
- 预览仅覆盖图片/视频/音频/PDF/文本基础能力；Markdown 渲染、编辑器保存、EPUB/DOCX/3D/Office/WOPI、HLS/字幕/歌词/转码等尚未实现。
- 上传为单请求原始流，未实现分块/断点续传/冲突选择；大文件上传中断风险较高。
- 后端 move/copy 的 `overwrite:false` 当前实现仍按覆盖处理，需后续修正后端语义或前端冲突确认。
- i18n、PWA 安装、实时 SSE、通知与完整可访问性验证尚未完善。
