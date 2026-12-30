# 第六步：完善功能与 i18n（除全局能力、预览与编辑外）

## 1. 登录与账户认证

- 密码登录、LDAP 表单、OIDC 入口（携带 redirect）。
- 注册流程（受 `globalVars.signup` 控制，校验密码一致性与最小长度）。
- TOTP/OTP：
  - 登录要求 OTP 时弹出对话框输入验证码。
  - 未配置 OTP 时调用 `auth/otp/generate` 展示 Secret/`otpauth://` URI，并支持验证码校验。
- Passkey MFA：需要时调用 `beginPasskeyLogin`，OTP 对话框中提供 Passkey 按钮。
- 强制修改密码：当前密码 + 新密码确认，调用 `auth/password/change-required` 后重新登录。
- reCAPTCHA：按后端 `recaptchaHost` 动态加载、超时/失败提示、未就绪禁用提交。
- 修复登录 401 错误显示（展示后端真实错误而非统一会话过期）。
- Client 新增：`signup`、`generateOTP`、`verifyOTP`、`changeRequiredPassword`、`beginPasskeyLogin`。

## 2. 文件列表高级交互

- **右键/长按上下文菜单**（`ContextMenu.vue`，role=menu、键盘导航、Esc/外部点击关闭）：
  - 空白区：新建文件夹、上传文件。
  - 文件/文件夹：打开、下载、复制到、移动到、重命名（单选）、分享、Pin/Unpin、归档、解压（单选压缩包）、删除。
  - 移动端通过长按或行尾 More Actions 按钮触发。
- **Pin/Unpin**：调用 `PATCH /api/users/pinned-items?action=add|remove`，置顶显示并带 Pinned 分组标题/标记。
- **归档/解压**：
  - `POST /api/resources/archive`（zip/tar.gz）。
  - `POST /api/resources/unarchive`。
  - 使用 InputDialog 设置目标，完成后刷新并 Toast。
- **内部拖拽移动**：支持拖动文件/文件夹到文件夹、网格卡片、面包屑；调用 `moveCopyItems(action:'move')`，阻止拖入自身/子目录与同目录移动，且不影响外部文件拖入上传。
- 快捷键：保留 Ctrl+F/Ctrl+/Ctrl+B/F10/Esc/Alt+←→；补充 F1 快捷键帮助、F2 重命名、F4 刷新、Delete 删除、Ctrl+F1/F2/F3 视图切换、F10 菜单、语言切换标题刷新。

## 3. 公开分享与分享管理

- 新增 `/public/share/:hash/:path*` 公共只读分享页（`PublicShareView.vue`）：
  - 目录浏览、面包屑、文件预览、上一项/下一项、单文件下载。
  - 密码分享：401/403 时弹出密码输入框，记住到 `sharepass:<hash>`，携带 `X-SHARE-PASSWORD` 重试。
  - 单文件分享与目录分享两种后端语义均支持。
- 恢复文件列表/操作栏分享入口（ShareDialog：标题、密码、修改/创建/删除权限）。
- 分享链接基于 `globalVars.externalUrl` 或当前 origin + `baseURL` 生成。
- Settings → Shares 管理：
  - 列表/筛选、新建、编辑（标题/密码/过期/类型/权限/下载限制/带宽/配额等）、修改路径、删除、复制链接/下载链接。
  - 管理员 Share Defaults（含值字段与 enforced 策略）。

## 4. Settings 管理功能（真实 API）

- 侧栏按权限展示分类：Appearance / Profile / Account / Shares / API Tokens / Users / Access / Groups / Media / System & Admin；`disableSettings` 用户在路由与侧栏均被拦截。
- **Profile**：真实读写 `PATCH /users`，覆盖外观/视图/侧栏/预览/文件加载/行为/通知更新开关等偏好；语言切换调用 `setLocale` 并持久化 `locale`；enforced 字段禁用/提示；主题与强调色写回本地与用户设置。
- **Account**：真实用户信息/角色/scopes、修改密码（X-Password）、退出登录。
- **Users**（管理员）：用户列表、新建、编辑、重置密码、删除、组、权限、登录方式、账户选项、最大并发、按 source 配置 scopes（view/download/modify/create/delete + quota limitBytes/meter）；需管理员密码的操作弹 PasswordPrompt。
- **Access**（管理员）：按 source 查看规则、增删规则（allow/deny、user/group/all、cascade）、Source 默认权限与 enforced 权限（单叶子 PATCH，处理 config 锁定）。
- **Groups**（管理员）：组列表、新建/编辑成员、删除、成员选择。
- **Shares**（share 权限）：见第 3 节。
- **API Tokens**（api 权限）：列表（404 视为空）、创建（名称/天数/最小权限/自定义权限）、复制、删除。
- **Media**（管理员）：accelDevice、硬件加速、alwaysUseFfmpeg、alwaysUseOnlyOffice、debug、图片/视频转换格式、转码开关/并发/缓存/profile 配置、锁定项提示。
- **System**（管理员）：analytics 开关、禁用更新通知、配置 YAML 查看/复制/重试。
- **默认值管理**（管理员）：
  - Tool Access Defaults（6 个工具 enabled/enforced）。
  - Share Defaults（标题/描述/类型/权限/下载/匿名/查看器/视图/限额/主题等 + enforced）。
  - User Defaults（sidebar/listing/preview/fileViewer/fileLoading/account 字段，单叶子逐项保存 + enforced，支持 lockedFromConfigPaths）。
  - Sidebar Link Defaults（enabled/enforced 整体保存）。

## 5. Tools 真实功能

- **Size Analyzer**：真实 `/api/tools/search?largest=true`，支持 source/路径/阈值/包含文件夹；按大小降序，统计与条形图，200 条截断提示，跳转文件。
- **Duplicate Finder**：真实 `/api/tools/duplicate-finder`，重复组/浪费空间/截断原因，勾选删除（调用 bulk delete），503 重试提示。
- **Advanced Search**：多 terms OR/AND、多 source、scope、类型/大小/日期/limit 过滤，结果跳转、无结果状态页。
- **File Watcher**：真实 SSE `/api/tools/file-watcher/sse`（有 realtime 权限）或轮询 `/api/tools/file-watcher`；行数/间隔、文本尾部/metadata、开始暂停、卸载清理。
- **Activity Viewer**：真实 `/api/tools/activity` 分页列表、时间范围/scope/eventType/管理员用户过滤、CSV 导出链接。
- **Material Icon Picker**：本地 `material-symbols.js` 图标名列表搜索/网格展示/点击复制/外链。
- Tools 入口按用户 `effectiveToolAccess` 过滤。

## 6. i18n

- 接入 `vue-i18n`（legacy:false），复用旧 28 个 locale JSON，英文静态加载，其他语言动态懒加载；`detectLocale` 支持 BCP47 映射；`setLocale` 更新 `<html lang/dir>`。
- 三批迁移所有新前端用户可见文案（App、登录、公开分享、预览、文件、上下文菜单、Tools、Settings 管理页、通用组件、错误兜底、相对时间、快捷键、主题标签、路由标题）。
- 新增 key 均优先复用旧 key，缺失走 `ui` 或对应命名空间；en.json/zh-cn.json 完整翻译，其余 26 个 locale 用英文补齐缺失 key。
- 校验：28 个 locale 文件 key 集合与 en.json 完全一致（共 1878 个叶子 key）。
- Language 设置在 Profile → Appearance，通过 `PATCH /users` 保存并即时 `setLocale`；App 监听 locale 更新 `document.title`。

## 7. 构建与验证

- `npm run build` 通过（仅 chunk >500kB 警告，无错误）。
- `make build` 通过（前端构建 + 嵌入后端 + Go 编译）。
- 真实后端验证：
  - 设置全部分类页面加载正常（Profile/Account/Users/Access/Groups/Shares/API/Media/System/Appearance）。
  - 语言中英文切换成功并持久化（修复 `updateSelf` 使用真实用户名而非 `self`）。
  - 真实用户/分享/媒体/系统数据从后端读取显示。
  - Tools 6 个页面可打开，Size Analyzer 真实搜索调用成功。
  - 右键菜单、Pin、Archive 真实后端操作成功。
  - Share 创建（Toast：Share link copied to clipboard）与公开分享目录/文件预览成功。
  - 此前已验证登录、目录浏览、上传、重命名、复制、删除、搜索、深层链接刷新。

## 8. 当前范围外/限制

- 全局能力（i18n 已补；PWA 安装、SSE 实时文件列表、系统通知、完整屏幕阅读器/高对比度验证等未包含）。
- 预览与编辑（Markdown 渲染、编辑器保存、EPUB/DOCX/3D/Office/WOPI、HLS/字幕/歌词/队列/转码、幻灯片）。
- 设置中未单独实现：独立 Folder Quota 管理页（scope 配额已在用户编辑）、Access 路径迁移 UI、TOTP/Passkey 管理 UI、Shadow Regressions/Analytics Preview、Share 自定义 hash。
- 上传仍为单请求原始流，未实现分块/断点续传/冲突选择；后端 move/copy overwrite 语义仍按后端现有实现。
- 其余 26 个 locale 的新增 key 目前为英文占位，旧 key 保留原翻译。

## 9. 补充完成（剩余设置功能与主要语言翻译）

### 9.1 剩余设置功能（已实现）

- **Folder Quota 管理页**（Settings → Administration → Folder Quotas，category `quotas`）：
  - 按 source 列出文件夹配额（path/owner/limit/used/reserved/meter/status）。
  - 新建/编辑/删除对话框（path、username、limit MB、meter `index_scope`/`accounted`）。
  - 真实 API：GET/POST/PATCH/DELETE `/api/quotas`。
- **Access 规则路径迁移**：AccessSettings 每条规则增加迁移操作，调用 `PATCH /api/access` `{source, oldPath, newPath}`，成功后刷新规则。
- **Share 自定义 Hash**：ShareEditDialog 在管理员或 `allowCustomShareURL` 用户下显示 Custom URL 输入，创建/变更时提交 `customHash`，校验 16–512 位字母数字/`_`/`-`；清空提交 `""`。
- **Account 安全管理**：
  - TOTP：生成密钥（`POST /api/auth/otp/generate`）、展示/复制 secret 与 otpauth URI、输入验证码启用（`POST /api/auth/otp/verify`）、密码确认后禁用（PATCH `otpEnabled`）。
  - Passkey：列表展示、WebAuthn 注册（begin/finish-register）、确认后删除（`DELETE /api/auth/webauthn/{id}`），密码登录需 X-Password 时使用 PasswordPrompt；对浏览器不支持/取消等提供友好 Toast。
- **Shadow Regressions**（Media 设置 → 管理员入口）：真实读取回归数据、统计、不兼容列表；支持复制、刷新、确认后清空（`DELETE /api/settings/shadow-regressions`）。
- **Analytics Preview**（System 设置 → 管理员入口）：`GET /api/settings/analytics/preview`，60 秒超时/取消、摘要 + 格式化 JSON、刷新/复制、错误/不支持状态。
- **主界面集成**：App 侧栏新增 `Folder Quotas` 管理项（管理员可见）；相关 i18n key 已补齐。

### 9.2 主要非英语 Locale 真实翻译

已同步新增 key 到全部 28 个 locale，并将 `ui` 命名空间原本与英文相同的文案在以下主要语言中补为真实翻译：

| Locale | 翻译的 `ui` key 数 | 仍与英文相同（品牌/符号/同形词） |
| --- | ---: | ---: |
| `zh-tw` | 609 | 1 |
| `de` | 609 | 13 |
| `fr` | 609 | 18 |
| `es` | 609 | 7 |
| `ja` | 609 | 4 |
| `zh-cn` | 已完成 | 3 |

### 9.3 最终验证

- 28 个 locale 文件 key 集合与 `en.json` 完全一致（共 1974 个叶子 key）。
- `npm run build` 通过。
- `make build` 通过并重启真实后端验证：
  - Quotas/Access/Account/Media/System 页面加载正常。
  - Account 页面显示 TOTP 与 Passkey 管理区。
  - System → Analytics Preview 弹窗成功加载真实 JSON 快照（5 个顶层字段）。
  - 修复 Quotas 刷新按钮 key 为 `buttons.refresh`。
  - 真实后端 API：`/api/quotas`、`/api/settings/shadow-regressions`、`/api/settings/analytics/preview` 等响应正常。

### 9.4 已知后端限制说明

- 当前后端 `GET /api/quotas?source=` 未返回 `username`/`userId`，用户专属配额在列表中无法区分；前端已兼容缺失字段。
- 后端创建配额要求 `limitBytes > 0`，更新时 `limitBytes <= 0` 会保留旧值；前端已提供 0 表示不限的输入，需后端后续同步语义。
- TOTP 设置不生成二维码图片，仅展示/复制 secret 与 URI。

## 10. 全部 Locale 翻译与侧栏/文件树/视图模式补齐

### 10.1 28 个 Locale 全部真实翻译

- 除先前完成的 zh-cn/zh-tw/de/fr/es/ja 外，本轮完成剩余 21 个 locale 的 `ui` 文案真实翻译：
  - ar、bg、cz、el、eu、fi、he、hu、it、ko、nl、nl-be、pl、pt、pt-br、ro、ru、sk、sv-se、tr、ua。
- 每个 locale 翻译约 609 个 `ui` key；保留原有翻译、key 顺序与 `{placeholder}`；品牌/协议名/符号/同形词保持原样。
- 校验结果：28 个 locale 文件 key 集合与 `en.json` 完全一致（共 1974 个叶子 key）；`ui` 仅剩品牌/协议/符号/同形词与英文相同（各语言 1–18 个）。

### 10.2 侧栏自定义链接与导航文件树

- 新增 `SidebarLinksDialog.vue`：
  - 展示当前用户 `sidebarLinks` 或由 sources 生成的默认链接。
  - 支持新增/编辑/删除/上移/下移/恢复默认；支持类型：source、source-minimal、source-alt、source-hybrid、source-hybrid-2、tool、custom、divider。
  - 字段：名称、source、target/URL、tool、icon（文本）；保存 PATCH `users` `{which:['sidebarLinks'], data:{sidebarLinks}}`，更新 `appState.user.sidebarLinks` 并 Toast。
- App 侧栏 Places 标题行新增：首页、Links/导航树模式切换、编辑链接按钮。
  - 渲染自定义/默认链接：source 跳转与激活态、无效源禁用、hybrid 使用率条、tool 路由、custom 外链/内链、divider 分割线/标题。
  - 保留底部 Applications（Tools 仅在没有自定义 tools 链接时显示；Settings 受 disableSettings 控制）与账户菜单；移动端导航后自动收起侧栏。
- 新增 `FileTree.vue` + `FileTreeNode.vue`：
  - localStorage 持久化 `sidebarMode`（links/navigation）。
  - navigation 模式显示 sources 根目录与懒加载目录树，支持目录/文件点击导航、当前路径高亮、加载失败重试、卸载取消请求。

### 10.3 文件视图模式

- FilesView 支持 `compact`、`list`、`normal`、`icons`、`gallery` 五种模式：
  - 初始值读取 `appState.user.viewMode`（兼容旧 `grid -> normal`）。
  - compact 紧凑行高；list 当前列表；normal 标准网格；icons 大图标网格；gallery 大卡片并对图片展示缩略图。
- SortMenu View 区域扩展为 5 种模式；切换后更新 `appState.user.viewMode` 并 PATCH `users` 持久化（失败 Toast 不阻塞界面）。
- Ctrl+F1/F2/F3 映射 normal/icons/list。

### 10.4 验证

- `npm run build` 通过。
- `make build` 通过并重启真实后端。
- 真实后端验证：
  - 侧栏显示首页/模式切换/编辑链接按钮与已保存的 sidebarLinks（Test 源 + Tools 链接），App 自动避免重复 Tools。
  - 侧栏链接编辑对话框可打开并显示当前链接（Test 来源、Tools 工具）。
  - 导航模式可展开并展示 Test 根目录 docs/archive.zip/hello.txt/renamed-test.txt。
  - 视图模式切换后可持久化到用户 `viewMode`（真实后端读取验证为 `normal`）。
  - 之前已完成的 Settings 各页面、Tools、认证、分享/公开分享、翻译切换均保持可用。

## 11. 文件管理增强、侧栏交互与全量翻译收尾

### 11.1 新建文件

- FilesView 新增 `newFile()`（InputDialog + `PUT /api/resources?source=&path=` 空内容创建）。
- 校验非法名称与当前目录重名；成功 Toast + 刷新。
- 入口：空白区域右键菜单、文件/文件夹右键菜单、App 主菜单、底部 ActionBar、`Ctrl/Cmd+Shift+N`（受 modify 权限控制）。

### 11.2 上传增强（分块 / 暂停续传 / 取消 / 冲突处理）

- 分块大小由 `fileLoading.uploadChunkSizeMb` 决定（无效时默认 4 MB，最小 64 KB）；并发数由 `maxConcurrentUpload` 决定（1–10）。
- 分块请求带 `X-File-Upload-Session`、`X-File-Total-Size`、`X-File-Chunk-Offset`，可选 `X-File-Mtime`；XHR 真实进度，失败可从最后成功分片重试。
- 暂停调用 `POST /api/resources/pause` 并中止当前请求；恢复从已上传偏移继续；取消中止请求并标记；组件卸载自动取消。
- 上传前/409 冲突弹出 `UploadConflictDialog`：Replace / Keep Both（自动 `_01` 后缀）/ Skip / Cancel；多文件统一策略。
- 新增 `UploadQueueDialog`：文件名/大小/进度/状态/错误，逐项及全部暂停继续取消重试清除；ActionBar 与工具栏显示队列入口和进度操作。
- 已知限制：后端无取消后清理临时分片 API，可能残留 `.uploading.tmp`；单次非分块上传暂停后从 0 重传；多文件冲突策略统一应用。

### 11.3 快速搜索过滤

- `SearchBar` 增加筛选按钮与 `SearchFiltersPopover`（固定定位、视口边界处理）。
- 过滤项：条目类型（全部/文件/文件夹）、文件类型（image/video/audio/doc/archive/folder/file）、大小（> / < MB）、日期（older/newer）、Wildcard、Case-sensitive、Reset。
- App 持有并持久化 `quickSearchFilters` 到 localStorage；FilesView 变化时重新搜索。
- `api.searchResources` 支持 options（olderThan/newerThan/useWildcard/scope）并生成查询前缀 `case:exact`、`type:*`、`type:largerThan/smallerThan`。

### 11.4 侧栏链接与视图收尾

- `SidebarLinksDialog` 支持 HTML5 拖拽排序（拖拽手柄、插入线、视觉反馈）并保留上移/下移键盘操作。
- 新增 `SidebarIconPickerDialog` + `sidebarIcons.js`：可视化图标网格、搜索、空结果、选中高亮、预览/清除；保存任意已支持 AppIcon 名称。
- 侧栏编辑按钮图标改为 `document-edit`；文件树刷新按钮改为 `view-refresh`；侧栏模式按钮激活不显示灰底。

### 11.5 界面细节修复

- 移除 Appearance/Profile 中可从标签本身理解的冗余描述。
- 文本预览区域按内容收缩、不再占用大块空白；Preview Details 标题上方增加间距。
- About/Login 图标增加版本缓存参数与加载失败回退。
- Shortcuts 对话框滚动后 Header 下方显示分割线与阴影。
- 新增 6 个 i18n key（cancelled/skip/uploadKeepBoth/uploadKeepBothInfo/uploadSkipInfo/uploadQueue）已真实翻译并同步到全部 28 个 locale；全量校验 28 个 locale key 集合与 `en.json` 一致（1980 个叶子 key）。

### 11.6 验证

- `npm run build` 通过。
- `make build` 通过并重启真实后端。
- 真实后端验证：
  - 主菜单显示“新建文件”，创建成功后 Toast“文件创建成功！”且列表新增 `new-file-test.txt`。
  - 搜索栏显示筛选按钮（筛选条件）。
  - 28 locale key 集合一致（1980 keys）；缺失字面量 i18n key 仅剩动态 `'.'`。
  - 之前验证的侧栏编辑/文件树/视图模式/Settings/Tools/认证/公开分享保持可用。

## 12. 界面反馈修复

- Tools 首页工具列表移除副标题描述。
- New File 对话框移除说明文字，仅保留标题/输入框（占位符“新建文件名”）/按钮；新增 `ui.newFileNamePlaceholder` 并翻译到全部 28 个 locale（当前 1981 个叶子 key，集合一致）。
- Preview Details 区域 `margin-top: auto` 贴底；文本预览区域上方不再大块空白。
- 文本预览的文件导航 OSD 工具条改为底部静态排布，不再遮挡文件内容。
- Toast 层级提高并在存在底部 ActionBar 时增加底部留白，不再被底栏遮挡。
- 依据反馈补充/保持：侧栏编辑按钮图标 `document-edit`、文件树刷新 `view-refresh`、模式切换按钮激活无灰底、Shortcuts 滚动 header 阴影、About/Login 图标缓存参数与回退。

## 13. 界面与设置行为反馈修复

### 13.1 输入框与设置分类

- 全局移除输入框拼写检查：为 `src/**/*.vue` 中所有 `<input>` / `<textarea>` 添加 `spellcheck="false"`（共 31 个文件）。
- 重新整理设置分类：
  - Appearance 页面现包含样式（主题）、强调色、默认视图、语言，并直接持久化到当前用户。
  - Profile 页面移除重复的 Appearance 分组，保留个人资料、文件列表、侧边栏、预览、文件加载与账户选项。

### 13.2 文件列表与上下文交互

- 移除视图模式切换的“视图模式已更新”Toast（文件视图与设置默认视图均不再弹出）。
- SortMenu 视图分组标题由 `ui.view`（查看）改为 `ui.views`（视图），降低语义歧义。
- 文件夹新建对话框移除“文件夹名称”标签，仅保留占位符“新建文件夹”。
- 网格视图隐藏卡片“更多操作”按钮，并支持鼠标在网格视图长按呼出上下文菜单（触屏长按保持）。
- Profile 中原本无效的开关/选项接入真实行为：
  - `singleClick`：关闭时单击仅选择、双击打开；开启时单击直接打开。
  - `quickDownload`：列表行与网格卡片显示快捷下载按钮（文件）。
  - `deleteWithoutConfirming`：删除单个项目时跳过确认对话框。
  - `deleteAfterArchive`：归档请求使用真实 `deleteAfter` 标志。
  - `showCopyPath`：文件/文件夹右键菜单显示“复制路径”并写入剪贴板。
  - `showTypeColumn` / `showCreationDateColumn`：列表与紧凑模式显示类型、创建时间列。

### 13.3 快捷键、图标与标题栏

- Shortcuts 对话框中快捷键更正为 `Ctrl+Shift+?`（键盘快捷键）与 `Ctrl+Shift+F`（搜索文件）；App 搜索快捷键处理同步要求 Shift，避免触发浏览器页内查找。
- About 对话框改用 `app-icon.svg` 应用图标（保留版本参数与失败回退），不再使用带深色圆形底的 loginIcon。
- 设置页主内容区域与 HeaderBar 统一为同一背景色（`--view-bg-color`），消除色差。
- 主内容滚动时为 Settings HeaderBar 添加下方分割线与阴影；ShareEditDialog 等对话框复用 `.headerbar.is-scrolled` 滚动阴影样式。

### 13.4 验证

- `npm run build` 通过；`make build` 通过并重启真实后端。
- 真实后端验证：
  - Appearance 显示样式/强调色/默认视图/语言；Profile 分组不再包含外观。
  - 搜索输入框 `spellcheck=false`；文件列表显示类型与创建时间列、快捷下载按钮。
  - `singleClick=false` 时单击 `hello.txt` 仅选中不跳转，双击进入预览。
  - 右键菜单出现“复制路径”。
  - 删除 `new-file-test.txt` 未弹出确认框，Toast 显示已删除且列表移除。
  - HeaderBar 与主内容背景计算值均为 `rgb(255, 255, 255)`。

## 14. 上传修复与列表/术语反馈

### 14.1 上传功能不可用修复

- 根因：`handleUploadChange` 先读取 `event.target.files`（实时 FileList），随后清空 `event.target.value = ''` 导致 FileList 被清空，`uploadFiles` 收到空列表直接返回。
- 修复：清空 input 前先复制为数组 `Array.from(event.target.files || [])`；拖拽上传同样转为数组。
- 真实后端验证：
  - 单次上传 `upload-test.txt` 成功，Toast 显示“已上传”，列表新增文件。
  - 6 MB 分块上传 `upload-chunked.bin` 成功，显示 6.0 MB，Toast 显示“已上传”，分块协议正常。

### 14.2 置顶术语统一

- zh-cn 中文件 Pin/Unpin 相关文案统一为“置顶/取消置顶/已置顶”，与列表分组和操作结果 Toast 保持一致：
  - `buttons.pinItem` / `unpinItem`
  - `general.pinnedFolders` / `pinnedFiles`
  - `ui.pinnedItem` / `unpinnedItem` / `itemsPinned` / `itemsUnpinned` / `couldNotPin` / `couldNotUnpin`

### 14.3 ActionBar 与列表显示修复

- 新增真实 Adwaita symbolic 图标：`edit-copy`、`go-jump`、`folder-download`。
- ActionBar 与右键菜单图标语义修正：
  - 复制 → `edit-copy`
  - 移动 → `go-jump`
  - 重命名 → `document-edit`
  - 下载/快捷下载 → `folder-download`
  - 复制路径 → `edit-copy`
- 修复列表文件名竖排：为 `.file-row .row-text` 设置最小宽度，文件名单行省略（`.row-title` nowrap/ellipsis），并调整列宽与窄屏隐藏额外列；行高保持 50px，文件名宽度正常（验证 `upload-test.txt` 标题宽 194px）。

## 15. 列表、复制/移动与按钮反馈

### 15.1 列表列对齐

- 修复列头与行内容错位：为列头 `.file-meta-header` 预留行尾快捷下载/更多操作按钮宽度（42px / 启用快捷下载时 84px），并清零排序列表头的额外内边距。
- 快捷下载按钮在快捷下载开启时对文件夹渲染不可见占位，保证文件/文件夹各列对齐。
- 真实浏览器测量：列头“大小”文本与行内大小列右边界一致（616px），meta header 与 row meta 容器均为 `left=540, right=734`。

### 15.2 复制/移动目标选择器

- 新增 `DestinationPickerDialog.vue`：
  - Adwaita Dialog + HeaderBar，取消 / 标题 / 复制或移动确认。
  - 路径面包屑与上一级按钮；仅展示文件夹并支持点击进入；懒加载当前目录，带 loading、错误重试、空目录状态。
  - 阻止移动到当前所在目录，并阻止把文件夹复制/移动到自身或子目录；底部显示当前目标路径。
- FilesView 的复制/移动改为打开目录选择器，提交后调用原有 `PATCH /api/resources` move/copy API、刷新列表并 Toast。
- 真实后端验证：选择 `hello.txt` → 复制到文件夹 → 进入 `docs` → 点击复制，Toast“已复制”，`/Test/docs/hello.txt` 成功创建（测试后已清理）。

### 15.3 其他反馈

- 移除工具栏“上传队列”按钮（底部 ActionBar 上传时仍保留队列入口与进度/暂停/取消操作）。
- 快捷下载按钮移除 `data-tooltip`（保留 `aria-label` 供无障碍），不再出现多余 hover 提示。
- 确认快捷下载卡片/行按钮均无多余 hover info。

### 15.4 原前端自定义侧边栏链接功能对照

- 原 `frontend_old` 的 `SidebarLinks` / `SidebarLinksEditor` 支持：
  - 用户与分享两种上下文；share 可见 share 自带的 sidebarLinks。
  - 链接类型：`source`、`source-minimal`、`source-alt`、`source-hybrid`、`source-hybrid-2`、`share`、`shareInfo`、`download`、`tool`、`custom`、`divider`。
  - source：选择来源、自定义名称、路径选择器、图标、索引/磁盘/根文件系统用量显示与 hybrid 用量文字模式。
  - share：选择分享与子路径；tool：选择工具；custom：名称 + URL/路径 + 图标；divider：可选标题或分割线。
  - 图标选择（Material Symbols）、拖拽排序、增删改、恢复默认、YAML 编辑/导入导出、`showToolsInSidebar` 开关、管理员 enforced 链接。
- 当前新前端已实现：source 系列 / tool / custom / divider、图标选择器、拖拽与上下移动、增删改/恢复默认、保存至当前用户 `sidebarLinks`；尚未实现原前端的 share/shareInfo/download 类型、YAML 编辑导入导出、source 路径浏览器/用量显示选项。

## 16. 预览背景与色差修复

- `preview-content-area` 背景由 `color-mix(view-bg, sidebar-bg)` 改为 `var(--view-bg-color)`，与 `preview-wrap`、主内容面板一致。
- 修复文本预览下方出现明显色块边界（“大裂谷”）：内容区、滚动区域与详情区域现在共享同一白色/深色背景，仅卡片本身保留 `--card-bg-color`。
- 真实浏览器验证：`preview-wrap`、`preview-content-area`、`main-pane` 计算背景均为 `rgb(255, 255, 255)`；重新截图确认色带消失。

## 17. 预览布局优化（消除“大裂谷”）

- 移除 `.preview-details` 的 `margin-top: auto`：图片/视频/PDF 等内容区本身 `flex: 1`，详情仍自然贴底；文本等较短内容区不再被强行推到屏幕底部，详情紧接内容排列。
- 文本预览内容区底部间距缩小，详情最大高度由 42% 调整为 50%，保证返回/下载按钮可见。
- 真实浏览器验证：`hello.txt` 预览中内容区底部与详情顶部间距为 `0px`，详情顶部紧接导航条下方；返回/下载按钮在视口内可见。

### 17.1 截图复查与移动端修正

- 截图复查发现 320px 窄屏下 `.preview-details` 的 50% 高度限制导致详情被裁切且操作按钮不可见。
- 窄屏（≤700px）下改为整页预览滚动：`.preview-wrap` 可滚动，文本内容区不收缩、详情区不限高不嵌套滚动；桌面宽屏仍保持详情限高滚动。
- 同时在切换预览文件时重置 `.preview-wrap` 滚动位置到顶部。
- 重新截图确认：窄屏顺序为 文本卡片 → 文件导航条 → 详情卡片，内容完整且页面可纵向滚动查看全部详情与操作按钮。

## 18. 预览布局填充与导航按钮去重

- 预览内容区改为始终 `flex: 1` 填充剩余高度，文本卡片与文件导航条在内容区垂直居中；详情区固定高度紧随其后，返回/下载按钮位于底部，不再出现下方大面积空白。
- 移除 HeaderBar 中与预览页 OSD 导航重复的“上一个文件/下一个文件”一对按钮，仅保留 OSD 上的文件切换控件。
- 真实浏览器截图验证（836×902）：
  - 内容区高度 459px，详情区 397px，底部操作按钮 bottom=878px（视口 902px），下方无大块空白。
  - HeaderBar 不再显示上一文件/下一文件按钮。

## 19. 预览布局重设计（内容区 + 右侧详情面板）

- 放弃原先“内容区与详情区纵向堆叠 + 手动推底/收缩”的布局逻辑，改为：
  - 桌面/宽屏（>560px）：CSS Grid 双栏布局，左侧预览内容区 `minmax(0, 1fr)`，右侧详情 Inspector `clamp(210px, 38%, 280px)`；两栏等高占满视口，详情区右侧分隔线，属性列表在上、返回/下载操作固定在底部。
  - 窄屏（≤560px）：恢复纵向堆叠并整页滚动，内容与详情均完整可见，不产生嵌套滚动裁切。
- 内容区文本卡片与导航条在左侧区域垂直居中；详情面板独立滚动（内容过长时）。
- 真实浏览器截图验证（611×742）：
  - 左栏 379px、右栏 232px，均占满 696px 高度。
  - 文本卡片与导航条垂直居中；详情卡片位于右栏顶部，返回/下载按钮固定在右栏底部（bottom=722，视口 742），无底部大面积空白。

## 20. 预览占位背景与导航条稳定性

- 修复不可预览文件的异常背景色带：`.preview-canvas` 改为透明背景并去除外边距，统一使用内容区表面色。
- 文件导航工具条改为在所有预览类型中固定绝对定位在内容区底部居中，并给内容区预留底部 padding，避免文本/图片/无法预览文件切换时导航条上下跳动或遮挡内容。
- 真实浏览器验证：
  - `archive.zip` 预览中 `.preview-canvas` 背景为透明，内容区背景与页面一致。
  - 在 `hello.txt` 与 `archive.zip` 之间切换时，文件导航条坐标完全一致（`top=631, bottom=673, left=134.57`）。

## 21. 预览详情面板与不可预览文件调整

- 移除预览详情面板左侧分割线。
- 详情标题与属性卡片在右侧面板剩余空间内纵向居中；返回/下载操作保留在底部，并收紧按钮内边距使窄面板下也可并排。
- 无法预览的文件不再渲染占位画布与“此文件无法预览。”文案；保留文件导航条与详情面板。
- 真实浏览器验证：`archive.zip` 预览中 `.preview-canvas` 不存在，`.preview-details` 左边框宽度为 0，详情标题/卡片组在面板内居中。

### 21.1 不可预览文件占位修正

- 恢复不可预览文件的占位画布（文件图标 + 文件名），仅隐藏“此文件无法预览。”这一行提示文字。

## 22. 移除全部 Hover 提示

- 移除所有 Vue 模板/组件中的 `data-tooltip` 绑定（54 处，23 个文件），不再显示自定义悬浮提示。
- 移除原生 HTML 元素上的 `title` 悬浮提示（按钮、标签、表格单元格、侧栏链接、置顶徽章、图标选择器等），保留组件的 `title` 属性与 iframe 的无障碍 `title`。
- `npm run build` 与 `make build` 通过，真实后端已重启。

## 23. System 设置精简与 Toast 位置统一

- 移除 System 设置中 Analytics 和 Configuration 分组的多余说明文字，以及“View Configuration YAML”行的副标题。
- Toast 浮层在所有页面统一使用相同的底部留白（80px），不再因文件页存在底部 ActionBar 而出现位置差异。

## 24. 设置分类重构

- 将设置分类“外观”重命名为“外观与体验”（新增 i18n key `ui.appearanceAndBehavior`，翻译到全部 28 locale）。
- 将原“个人资料设置”中的以下分组移入“外观与体验”：
  - 文件列表
  - 侧边栏
  - 预览
- 移除“个人资料设置”分类及页面，删除 `ProfileSettings.vue`。
- 将文件加载从个人设置中独立成新分类/页面“上传和下载”（id `fileLoading`，新增 `ui.uploadsAndDownloads` 并翻译全部 28 locale）。
- 当前 Personal 分组分类：外观与体验、上传和下载。
- 真实浏览器验证：
  - 设置侧栏显示“外观与体验”“上传和下载”，不再显示“个人资料设置”。
  - 外观与体验页面分组为：外观与体验、文件列表、侧边栏、预览。
  - 上传和下载页面标题及分组均为“上传和下载”，包含 5 个文件加载设置项。
- 28 个 locale key 集合校验一致（1983 个叶子 key）；`make build` 通过并重启真实后端。

## 25. 设置分组标题重命名

- 设置侧栏分组标题“个人”重命名为“偏好”（`ui.personal` 同步更新至全部 28 个 locale），与“账户 / 共享 / 管理”分组并列更清晰。

## 26. 侧边栏自定义链接编辑器重做

- 链接类型下拉只保留一项“来源”，不再暴露 `来源 · 最小/Alt/Hybrid/Hybrid 2` 等内部变体。
- 来源链接增加独立“显示样式”区域：
  - 开关“按索引统计显示用量”
  - 开关“显示磁盘/分区报告的已用空间”
  - 同时开启时选择用量文字显示（索引 / 磁盘）
  - 开启磁盘用量时提供“限制在源文件系统内”
  - 提交时按原前端规则派生兼容 category（source / source-minimal / source-alt / source-hybrid / source-hybrid-2 及 -root 后缀）。
- 新增 `AdwDropdown.vue`，替换对话框内所有原生 `<select>`：按钮 + 弹出选项列表 + 选中勾选 + 外点关闭/Escape，样式使用 Libadwaita popover token。
- 列表行操作图标修正：
  - 拖拽手柄 `list-drag-handle`（新增 Adwaita symbolic 图标）
  - 编辑 `document-edit`
  - 删除 `trash`
  - 行双击进入编辑
- 图标选择器重做：
  - 从父对话框内部移出，避免嵌套 dialog DOM。
  - 搜索框 + BoxedList 内平铺图标网格，去除卡片阴影/等宽字体，改用 hover/selected 状态与 accent 选中态。
- 新增 `sidebar.displayStyle` i18n key 并翻译全部 28 个 locale（1984 个叶子 key，校验一致）；`make build` 通过并重启真实后端。

## 27. 复制/移动选择器样式与侧栏链接拖拽修复

- 复制/移动目标选择器调整：
  - 去除列表固定最小高度造成的空白，列表按内容收缩（最大 300px 内滚动）。
  - 文件夹行改为 44px 紧凑 Libadwaita 列表行，移除灰色图标底块，使用 accent 色文件夹图标与弱化箭头。
  - 路径栏、目标路径说明与按钮间距收紧，整体 dialog 宽度调整为 480px。
- 侧栏链接拖拽由 HTML5 Drag & Drop 改为 Pointer Events 实现：
  - 行与拖拽手柄均可按下拖动，移动超过 4px 激活拖拽，显示上下插入线与拖拽态。
  - 支持鼠标与触屏；pointerup 应用重排，pointercancel 取消；拖拽时阻止文本选择。
  - 保留上移/下移按钮与双击编辑。
- 真实浏览器验证：模拟拖动第一行到第二行后顺序由 `["Test","Tools"]` 变为 `["Tools","Test"]`，拖拽指示线出现；`make build` 通过并重启真实后端。

## 28. 复制/移动选择器与侧栏链接列表细节修正

- 目标选择器高度稳定：列表区域固定高度（桌面 280px / 窄屏 220px），BoxedList 内部滚动，空目录/有目录/加载/错误状态不再改变对话框高度。
- 文件夹列表使用全彩 `FileIcon` 图标，不再使用单色 symbolic 图标。
- 修复列表外阴影被裁切：将滚动从外层 `.destination-list` 移到内部 `.boxed-list`，外层保留阴影空间（padding + 负 margin）。
- 侧栏链接列表行禁用文本选择（`user-select: none`），拖拽/点击时不再选中文字。
- 真实浏览器验证：根目录与进入 docs 后 dialog surface 高度均为 `419.25px`、列表区域均为 `280px`；存在全彩图标；列表行 `user-select` 为 `none`。

## 29. 侧栏链接编辑体验修正

- 工具链接默认图标改为 `applications-system`（列表与侧边栏渲染均支持 fallback），旧数据中的不支持图标（如 `build`）不再显示为文件夹。
- 来源路径增加“浏览”按钮，打开复用的目标文件夹选择器，选择后回填路径并关闭选择器。
- 修复 AdwDropdown 被裁切：使用 Teleport 将 popover 提到当前 dialog 顶层并使用 fixed 定位，按视口空间自动向上/向下展开，窗口 resize/scroll 时关闭。
- 表单拆分为多个 BoxedList：链接类型/来源/路径/工具/URL 一组，链接名称/链接图标一组，显示样式一组。
- 真实浏览器验证：Tools 链接 mask 为 applications-system；下拉选项完整显示且不被裁剪；路径浏览按钮可打开选择器并回填。

## 30. 侧栏账户入口、目标文件夹行与链接描述

- 侧栏“位置”标题移除，改为紧凑账户图标按钮（头像图标）放在侧栏顶部操作栏左侧；账户菜单向下弹出，包含账户设置/退出登录。
- 移除侧栏底部重复的账户行。
- 目标文件夹选择器列表行移除圆角（`border-radius: 0`），行间分割线为直线，不再出现圆角上边框。
- 侧边栏链接编辑对话框的说明文字仅在链接列表视图显示，进入添加/编辑表单时隐藏。
- 真实浏览器验证：侧栏无“位置”标题、顶部存在账户图标、底部无用户行；账户菜单在按钮下方正常展开；添加链接表单中说明文字不存在。

## 31. 路径输入与浏览按钮合并为统一控件

- 将路径输入框与“浏览”按钮合并为一个 Libadwaita 风格的统一输入控件：外层统一边框与 focus-within 高亮，内部输入框无独立边框、按钮嵌入右侧，避免边框/焦点被裁切。
- 真实浏览器截图验证：路径行显示为完整单一边框的输入框 + 内嵌浏览按钮。

## 32. Action Dialog 行为与溢出修复

- 侧边栏链接编辑对话框 HeaderBar 改为上下文动作：
  - 列表模式：取消 / 自定义侧边栏链接 / 保存
  - 表单模式：取消（返回列表）/ 添加或编辑链接 / 添加或保存（受 formValid 控制）
  - 移除表单底部与 HeaderBar 重复的“取消 / 添加”按钮。
- 修复窄窗口下表单项被裁切：`.settings-dialog-scroll > * { flex-shrink: 0 }`，防止滚动区域 flex 子项被压缩；BoxedList 内容溢出时由滚动容器正常滚动。
- 窄屏截图验证：路径行、链接名称、链接图标均完整显示；HeaderBar 仅保留一组取消/添加按钮；表单可垂直滚动。

## 33. 移除侧栏“应用程序”区域

- 移除侧栏底部 `.sidebar-application` 区域（应用程序标题 / Tools 入口 / 设置入口），侧栏保留账户图标菜单与链接/文件树区域。
- 设置页面仍可通过账户菜单的“账户设置”进入。

## 34. 视图选项命名澄清

- 将 5 种文件视图模式改为语义更明确的名称，并同步更新全部 28 个 locale：
  - `ui.viewCompact`：紧凑列表 / Compact list
  - `ui.viewList`：标准列表 / Standard list
  - `ui.viewNormal`：标准网格 / Standard grid
  - `ui.viewGrid`：大图标 / Large icons
  - `buttons.galleryView`：图库 / Gallery

## 35. 视图模式改为大小滑条

- 排序/视图弹出菜单移除 5 种视图选项（紧凑列表/标准列表/标准网格/大图标/图库），改为“大小”滑条（1–9 档），配合工具栏主按钮在列表/网格间切换。
- 滑条值持久化到用户 `gallerySize`（PATCH users），并实时驱动：
  - 网格列宽（`--file-tile-size`：92px–220px）与卡片图标尺寸。
  - 列表行图标尺寸（20px–44px，图标容器同步放大）。
  - 网格中图片显示缩略图（依图片预览开关）。
- Appearance 默认视图下拉同步精简为列表/标准网格两项。
- 真实浏览器验证：弹出菜单显示“大小”滑条与排序选项，无视图单选组；将滑条调至 9 后 `--file-tile-size` 为 220px，网格列宽同步变化。

## 36. App Icon 修正与 HIG 图标资源

- About 对话框与 Login fallback 的图标路径从错误的 `/app-icon.svg`（会被 SPA 回退为 HTML）修正为 `/public/static/app-icon.svg`，实际返回 `image/svg+xml`。
- 使用 128×128 HIG 模板风格图标：顶/前两面蓝色、前脸更深、白色清单符号、无外轮廓阴影。
- 补充 symbolic 版本 `frontend/static/app-icon-symbolic.svg`（16×16 currentColor，同样文件夹+清单隐喻）。
- 真实浏览器验证：About 图标 `naturalWidth/Height = 128/128`，`complete=true`，src 为 `/public/static/app-icon.svg?v=...`；static 资源 200 image/svg+xml。

## 37. 补齐公开分享页写操作与上传分享

- `src/api/publicShare.js` 新增公开分享 API：
  - `uploadPublicFile`：XHR 上传，支持进度、密码头、覆盖标志、5MB 分块与 `X-File-*` 头。
  - `createPublicFolder`：POST `public/api/resources?isDir=true`。
  - `deletePublicItems`：DELETE `public/api/resources/bulk`。
  - `renamePublicItem`：PATCH `public/api/resources` rename。
- `PublicShareView.vue`：
  - 普通分享目录页按 `shareInfo.allowCreate/allowModify/allowDelete/allowReplacements/disableDownload/quickDownload` 显示操作：
    - 工具栏上传文件、新建文件夹
    - 行内快捷下载、更多操作菜单（打开/下载/重命名/删除）
    - 重命名/新建文件夹使用 InputDialog，删除使用 AlertDialog，上传冲突复用 UploadConflictDialog
    - 支持拖拽文件上传与上传进度显示
  - 上传分享（`shareType: upload`）：显示独立上传卡片/拖放区，支持进度、拖拽与密码保护。
  - 预览下载受 `disableDownload` 限制。
- 真实后端验证：
  - 创建允许创建/修改/删除的分享，通过 public API 成功创建文件夹、上传文件、重命名、批量删除。
  - 上传分享页面成功显示上传区，并通过浏览器上传 `public-upload.txt` 成功，Toast 显示已上传。
  - 测试分享与测试文件已清理；`make build` 通过并重启后端。

## 38. 恢复并接入文件列表与导航相关个人设置

- 重新加入并真实接入以下选项，而非占位开关：
  - `hideFileExt`：文件列表/网格中隐藏文件名扩展名（实际显示名去掉扩展名，目录不变）。
  - `dateFormat`：文件修改/创建时间使用固定 `YYYY-MM-DD HH:mm` 格式（列表与预览详情）。
  - `hideFilesInTree`：侧栏导航树只在根节点与子节点加载时保留目录，隐藏文件。
  - `disableSearchOptions`：关闭搜索栏筛选按钮与筛选弹层。
- 验证：`make build` 通过并重启后端。

## 39. 侧栏自定义链接 share / shareInfo / download 与 YAML 模式

- `SidebarLinksDialog` 新增链接类型：
  - `share`：从当前可管理的分享列表选择分享 hash，可填写分享内子路径，生成 `/public/share/<hash>/<subpath>` 链接。
  - `shareInfo` / `download`：保留原分享侧栏链接类型与默认图标回退（`info` / `folder-download`）。
- 新增 YAML 编辑模式：
  - 列表头部“编辑为 YAML”切换；支持链接列表的 YAML 序列化显示与解析应用。
  - 支持导出 `sidebar-links.yaml` 与从文件导入并在编辑器内应用。
  - 使用 `linksToYaml` / `yamlToLinks` 简单兼容格式，保留 name/category/sourceName/target/icon 字段。
- 修复列表头部操作区新增工具按钮布局，新增 `.settings-yaml-editor` 样式与 `sidebar-links-dialog-tools`。
- `make build` 通过并重启后端。

## 40. 归档解压编码选择与预览

- 新增 `UnarchiveDialog.vue`：
  - 目标路径输入 + 浏览按钮（复用 DestinationPickerDialog）。
  - ZIP 解压前调用 `POST /api/resources/unarchive` 的 `preview: true` 获取编码建议与候选列表，使用 AdwDropdown 选择编码，显示候选文件名预览、加载态、错误重试与无候选提示。
  - 支持解压后删除源归档开关（沿用用户默认 deleteAfterArchive）。
  - 解压提交携带 `destination`、`filenameEncoding`、`deleteAfter`。
- FilesView 的“解压”操作改用该对话框，不再使用简单路径输入框。
- 真实后端验证：对 `/archive.zip` 调用编码预览成功返回 `suggested: utf-8` 及 7 个候选编码与文件名预览；`make build` 通过并重启后端。

## 41. 文件树右键上下文操作

- `FileTreeNode` 支持触发右键菜单事件（含递归子节点），`FileTree` 统一渲染现有 `ContextMenu`。
- 文件树节点菜单提供：
  - 打开（目录/文件路由跳转）
  - 下载
  - 重命名（InputDialog，非法名称校验，调用 `PATCH /api/resources`，成功后重载树）
  - 删除（AlertDialog 确认，调用 `DELETE /api/resources/bulk`，成功后重载树）
- 真实浏览器验证：登录后以导航树模式右键 `sysenv.md`，菜单完整显示“打开 / 下载 / 重命名 / 删除”；`make build` 通过并重启后端。

## 42. 目录递归拖拽上传与剩余个人设置

- 新增 `src/utils/dragEntries.js`：递归遍历 DataTransfer 的 DirectoryEntry / FileEntry，保留相对路径（如 `folder/sub/file.txt`），FilesView 拖拽上传会创建对应目录层级。
- FilesView 上传流程兼容 `{file, name}` 条目，保留现有冲突/队列/分块逻辑。
- 新增并真实接入设置项：
  - `newFileTemplate`：Appearance 可编辑模板列表（逗号/空格分隔）；空白处与文件项右键菜单出现“新建文件: 模板名”，点击直接创建对应空文件并避免重名覆盖。
  - `showSelectMultiple`：开启后右键菜单显示“多选”，可一次性选中当前目录全部条目。
  - `promptRightCloseButton`：InputDialog 系列对话框将取消按钮移至右侧。
  - `fileLoading.clearAll`：上传队列“清除已完成”时同步清理错误/暂停/冲突项。
- 浏览器验证：Appearance 显示新增开关与模板输入框；上传和下载页显示 clearAll 开关；`make build` 通过并重启后端。

## 43. 公开分享侧栏与分享信息交互

- `PublicShareView` 新增公开分享侧栏：
  - 读取 `shareInfo.sidebarLinks`（遵循 `disableSidebar`），渲染 `custom`、`sourceLocation`、`download`、`shareInfo`、`divider` 链接。
  - 支持桌面侧栏、窄屏侧栏开关、分割线、链接禁用（禁止下载时）、外部/内部链接跳转、下载全部（`download`）、分享信息弹窗（`shareInfo`）。
- `AlertDialog` 新增 `hideCancel` 单按钮模式，用于分享信息弹窗；分享信息展示标题、描述与分享 URL。
- 修复 AlertDialog 正文长 URL 不换行问题（`white-space: pre-line; overflow-wrap: anywhere`）。
- 真实浏览器验证：创建带 `download/shareInfo/divider/custom/sourceLocation` 的分享，侧栏正确渲染“下载全部 / 分享信息 / 分组 / Test 源 / Go to Source Location”，点击分享信息弹出信息对话框；测试分享已清理，`make build` 通过并重启后端。

## 44. 公开分享自定义侧栏链接编辑交互

- `SidebarLinksDialog` 支持 `mode="share"` 与 `shareHash`：
  - 在分享侧栏模式下仅提供 `custom / divider / shareInfo / download` 类型。
  - 初始读取分享的 `sidebarLinks`，过滤后端动态追加的 `sourceLocation` 避免重复保存。
  - 保存调用 `updateShare({ hash, sidebarLinks })`，成功后向父组件发出 `saved` 并关闭。
- `PublicShareView`：
  - 侧栏标题栏在 `canEditShare` 时显示编辑按钮，打开分享模式的侧栏链接编辑器。
  - 保存后立即更新本地 `shareInfo.sidebarLinks` 并刷新侧栏渲染。
- 真实浏览器验证：打开带分享信息的公开分享，点击编辑按钮新增自定义链接 `External → https://example.com` 并保存，Toast 显示“Settings updated!”，侧栏立即出现该链接；测试分享已清理；`make build` 通过并重启后端。

## 45. 新增功能真实回归记录

- 设置 PATCH 验证：`newFileTemplate=["template-reg.txt"]`、`showSelectMultiple=true`、`promptRightCloseButton=true`、`fileLoading.clearAll=true` 持久化成功。
- 浏览器验证：
  - 空白右键菜单出现“新建文件: template-reg.txt”与“多选”，点击模板项成功创建 `template-reg.txt`。
  - 点击“多选”后当前目录 7/7 行全部选中（修复了 select-multiple 分支缺失）。
  - 主菜单打开新建文件夹对话框时，开启 promptRightCloseButton 后取消按钮位于 HeaderBar 右侧，创建按钮同侧。
  - 公开分享侧栏可编辑并持久化新增自定义链接。
  - 文件树右键菜单显示打开/下载/重命名/删除。
  - 解压编码预览 API 返回 7 个候选与文件名预览。
- 目录递归拖拽工具验证：使用模拟 DirectoryEntry/FileEntry 树调用 `extractDroppedEntries`，输出 `folder/a.txt:1,folder/sub/b.txt:1`，保留相对路径。
- 测试文件 `template-reg.txt` 已清理；`make build` 通过并重启后端。

## 46. 统一真实后端回归脚本与端到端验证

- 新增 `frontend/scripts/regression.mjs`，运行 `node scripts/regression.mjs`：
  - 24 项检查全部通过（`ALL PASS (24 checks)`）：登录、newFileTemplate/showSelectMultiple/promptRightCloseButton/clearAll 持久化、文件重命名/删除、递归拖拽条目解析、嵌套目录上传、ZIP 编码预览、实际解压、公开分享创建/建目录/上传/重命名/删除、分享侧栏更新与持久化，结束后清理数据并恢复用户原设置。
- 浏览器端到端验证实际 drop 事件：模拟 DirectoryEntry 拖入 `browser-drop-dir`，FilesView 递归读取并上传 `browser-drop-dir/dropped.txt`，Toast 显示“已上传“browser-drop-dir/dropped.txt””，后端目录查询确认 `dropped.txt` 存在；测试目录已清理。
- 回归中修复：showSelectMultiple 对应的 `select-multiple` 菜单处理分支缺失；补上后浏览器点击“多选”可选中全部 7/7 文件。

## 47. 文本预览内联编辑

- `PreviewView` 新增文本编辑能力（原前端 Editor 基础流程）：
  - 对可修改来源的文本类文件在详情操作区显示“编辑”按钮。
  - 进入内联编辑：文本卡片切换为 textarea，提供取消/保存操作，保存中禁用重复提交。
  - 保存调用 `PUT /api/resources` 更新文件内容，更新本地 size/modified 并显示“已保存”Toast。
  - 错误时 Toast 提示，取消恢复预览。
- 真实浏览器验证：打开 `hello.txt` 点击编辑，将内容改为 `edited via preview` 并保存，后端 `GET resources?content=true` 返回新内容，Toast 显示“已保存”；随后已恢复原测试内容。
- `make build` 通过并重启后端。

## 48. 浏览器端到端回归：文件树重命名/删除、上传队列 clearAll、Markdown 预览与编辑

- 修复 `ContextMenu` 触发顺序：先发出 `select` 再关闭，避免父组件在关闭后读取到已清空的上下文（文件树重命名/删除菜单项曾因此无响应）。
- 浏览器验证文件树右键菜单：打开导航树，对 `tree-reg.txt` 右键重命名，输入新名称后后端出现 `tree-reg-renamed.txt` 且树节点刷新；随后右键删除并确认，后端返回 404 且节点消失。
- 修复 `UploadQueueDialog` 的 `clearAll` 可用性：传入 `clearAll` 属性，开启设置后即使队列只有暂停/冲突项，“清除已完成”按钮也可点击；验证上传 10 个文件后暂停全部，队列显示 10 个已暂停项，点击清除后全部移除，按钮回到禁用状态。
- `PreviewView` 新增 Markdown 渲染工具 `src/utils/markdown.js`：支持标题、粗斜体、行内代码、代码块、引用、列表、链接和分割线，输出前进行 HTML 转义与安全 URL 过滤。
- Markdown 文件打开直接渲染为富文本；点击编辑进入左右分栏的源码/实时预览编辑，取消恢复预览。浏览器验证 `md-reg.md` 渲染标题、粗体、列表，编辑时右侧实时更新，取消后恢复。
- 测试文件与临时文件已清理，用户设置已恢复；`make build` 通过并重启后端。

## 49. DOCX 文档预览

- 前端新增 `mammoth` 依赖（`mammoth/mammoth.browser`），`PreviewView` 支持 `.docx` 文档预览：
  - 通过现有原始视图/公开视图 URL 获取 ArrayBuffer，调用 mammoth 转换为 HTML。
  - 转换结果通过 DOMParser 二次清理：移除 script/style/iframe/object/embed/link/meta、内联事件属性与 `javascript:` URL。
  - 对话框/预览主体提供居中卡片样式，支持标题、段落、列表、表格、图片和移动端内边距。
  - 加载与错误状态复用现有 `loadingContent` / `couldNotLoadFileContent` 文本。
- 使用 Python 构造真实最小 DOCX 并通过浏览器打开：`docx-preview-card` 正常渲染，段落文本为 `DOCX Preview Title` 与 `Hello from real docx file.`，无报错；测试文件已清理，`make build` 通过并重启后端。

## 50. EPUB、3D 模型与 OnlyOffice/WOPI 办公编辑器

- 新增依赖 `@likecoin/epub-ts`、`three`（已有 `mammoth`）。
- EPUB：
  - 新增 `EpubPreview.vue`，按需加载 `@likecoin/epub-ts`，分页渲染 EPUB，支持上一页/下一页按钮、键盘左右/PageUp/PageDown 翻页、随主题设置背景/前景/链接颜色、ResizeObserver 自适应和离开时销毁。
  - `PreviewView` 在 `application/epub` 或 `.epub` 时进入 EPUB 预览。
  - 真实浏览器验证最小 EPUB：首屏显示 `Chapter One / First page of regression EPUB.`，点击“下一页”后切换为 `Chapter Two / Second page of regression EPUB.`。
- 3D：
  - 新增 `ThreePreview.vue`，按需加载 Three.js 与格式加载器，支持 glb/gltf/obj/fbx/stl/ply/dae/3mf/3ds/usdz/usd/usda/usdc/amf/vrml/wrl/vtk/vtp/pcd/xyz/vox/kmz。
  - 提供 OrbitControls 旋转/缩放/拖拽、自动居中与相机取景、重置视图、自动旋转开关、动画剪辑播放、灯光、响应式尺寸与资源释放。
  - 真实浏览器验证 ASCII STL：WebGL canvas 正常创建，状态无报错，工具栏显示“重置/自动旋转”，点击自动旋转后 `aria-pressed=true`。
- OnlyOffice / WOPI：
  - 新增 `src/utils/office.js`：识别 `disableOnlyOfficeExt`、Collabora WOPI 扩展名、OnlyOffice `onlyOfficeId`；实现 WOPI 深色主题 URL 参数。
  - 新增 `OfficePreview.vue`：
    - OnlyOffice：获取 `/api/office/config` 或公开分享 `/public/api/office/config`，加载文档服务器 `.../web-apps/apps/api/documents/api.js`，以 `DocsAPI.DocEditor` 创建编辑器；失败显示错误和重试按钮。
    - WOPI：获取 `/api/wopi/session`，通过隐藏表单 POST `access_token`/`access_token_ttl` 到编辑器 iframe，监听来源校验后的 `App_LoadingStatus` / `UI_Close` 消息。
    - 办公编辑器模式下隐藏详情侧栏并占满预览区域。
- 真实集成验证：
  - 使用临时本地 OnlyOffice API 桩与 Collabora discovery/WOPI 桩（仅测试环境）配置真实后端 `integrations.office`：
    - OnlyOffice：浏览器打开真实 DOCX，`globalVars.officeProduct=onlyoffice`、`onlyOfficeUrl` 正确，`DocsAPI.DocEditor` 收到 `document.title=office-reg.docx`、`documentServerUrl=http://127.0.0.1:9099/`，容器渲染桩页面，详情侧栏隐藏。
    - WOPI：配置 `product: collabora` 后 `globalVars.officeExtensions={docx:"edit"}`，打开同一文件触发 WOPI 表单 POST，桩服务收到包含 `access_token=` 的 POST 请求体，iframe 加载成功。
  - 恢复原始测试配置并清理所有测试文件；`node scripts/regression.mjs` 再次 `ALL PASS (24 checks)`，`make build` 通过并重启后端。

## 51. HTML 沙箱预览与幻灯片放映

- HTML 预览：
  - 新增 `src/utils/htmlPreview.js`：DOMParser 清理 HTML，移除 script/iframe/object/embed/form/base/meta 等危险元素与内联事件、`javascript:` 地址，注入禁止脚本与外联的 CSP。
  - 重写本地图片、音视频、样式表、SVG 引用和 CSS `url()` 为当前来源/公开分享资源地址。
  - `PreviewView` 对 `.html/.htm/.xhtml`/`text/html` 默认显示沙箱 iframe，仅允许同源被动资源、弹窗与用户触发的顶层导航，不允许脚本；编辑按钮仍可切换源码编辑，取消回预览。
  - 真实浏览器验证：`html-reg.html` 正确渲染标题，外部同目录 CSS 生效（`rgb(200, 30, 30)`），本地图片重写为 `/api/resources/download?...inline=true`，内嵌脚本未执行且 srcdoc 中无 `<script>`；编辑/取消后恢复 iframe 预览。
- 幻灯片放映：
  - 新增 `SlideshowOverlay.vue`，主菜单在目录含图片/视频时显示“开始幻灯片放映”。
  - 支持图片定时切换、视频播放与结束切换、上一张/下一张、暂停/继续、循环、随机、文件名、包含视频、视频播放到结尾、平移缩放、适应屏幕；设置持久化到 localStorage。
  - 支持键盘左右键/空格/F/Esc、移动端左右滑动、全屏切换、自动隐藏控制栏与空状态。
  - 真实浏览器验证：主菜单启动放映显示 `1 / 2` 与 `slide-one.png`，下一页显示 `2 / 2 / slide-two.png`，设置面板显示全部 7 个选项，1 秒定时自动切换及 Esc 关闭正常。
- 清理测试文件，`make build` 通过并重启后端；`node scripts/regression.mjs` 再次 `ALL PASS (24 checks)`。

## 52. 预览缩略图设置与幻灯片子文件夹搜索

- 外观与体验 → 预览：
  - 新增图片/视频/音频/办公文档/文件夹/3D 模型 6 个缩略图开关（复用现有翻译），以及 `disablePreviewExt` 扩展名禁用输入。
  - `previewValue` 默认值为开启（仅显式 `false` 关闭），设置写入用户 `preview` 对象并持久化。
  - 网格视图新增 `getPreviewUrl`（`/api/resources/preview?size=small&inline=true`）缩略图：图片/视频/音频/办公/文件夹/3D 均按开关和扩展名过滤；图片无后端预览时回退原始内联图。
  - 真实浏览器验证：设置页显示 6 个预览开关与禁用输入；点击“图像缩略图”后后端 `preview.image=false`；网格中 `preview-reg.png` 缩略图关闭后消失、重新开启后出现且 src 指向 `/api/resources/preview?...size=small&inline=true&key=...`；设置 `disablePreviewExt=.png` 后缩略图隐藏。
- 幻灯片：
  - 新增“包含子文件夹”和“最大项目数”设置；开启后调用 `/api/tools/search?query=type:image|type:video&scope=<source>:<path>`，正确合并作用域相对路径与完整路径、去重、截断并显示“显示前 N 个项目”Toast。
  - 真实浏览器验证：`/Test/slideshow-reg` 仅 1 张图时初始 `1 / 1`，开启包含子文件夹后变为 `1 / 2`（含 `nested/b.png`），最大项目数改为 1 后回到 `1 / 1` 并显示截断 Toast。
- 新增 `.report/Report_9.md` 记录对照 `frontend_old` 的剩余功能清单；测试文件已清理，`make build` 通过并重启后端。

## 53. 媒体播放器：HLS/转码切换、歌词与自动播放设置

- 新增 `MediaPlayer.vue`，替换视频/音频原始裸标签：
  - 视频：原生流播放为默认；当服务端 `ffmpegAvailable=true` 且 `/api/settings/media` 返回转码启用及预设列表时，显示 `AdwDropdown` 画质菜单（默认/质量/均衡/省流模式）。
  - 切换转码预设时 POST `/api/media/transcode/sessions`，使用 `deliveryBaseUrl/index.m3u8` 创建 HLS 会话；Safari 原生 HLS 直连，其余浏览器按需加载 `hls.js` 并 attachMedia。
  - 会话心跳按 `heartbeatIntervalSec` PATCH 播放位置/暂停状态；切换模式或卸载时 keepalive DELETE 会话并销毁 Hls 实例。
  - 转码失败（如服务端未启用 ffmpeg 返回 503）显示行内错误与“转码失败: ...”Toast，并自动回退原生播放且尽量恢复播放进度。
  - 音频：保留原音频卡片布局，新增 `/api/media/lyrics` 歌词加载与可切换歌词面板；`autoplayMedia` 设置同时控制视频/音频自动播放。
- 外观与体验 → 预览新增“观看时自动播放媒体文件”开关，真实读写 `preview.autoplayMedia`。
- 真实后端/浏览器验证：
  - 音频 `audio-reg.mp3` + 同目录 `audio-reg.lrc`：播放器渲染、歌词按钮出现，点击后显示两行歌词；`autoplayMedia` 默认开启时音频带 `autoplay`。
  - 视频 `video-reg.mp4`：原生播放器正常，无 ffmpeg 时不显示转码菜单。
  - 通过页面内模拟 `globalVars.ffmpegAvailable=true` 并开启媒体转码设置验证 UI：菜单显示“默认/质量/均衡/省流模式”，选择“质量”后真实后端 `/api/media/transcode/sessions` 返回 503 `transcoding disabled`，播放器显示行内错误和 Toast 并回退原生视频。
  - `hls.js` 已按需拆包为独立 chunk（`hls-*.js`）；当前测试环境未安装 ffmpeg，因此真实转码切片流播放无法在本地验证，已验证真实后端不可用回退链路。
- 测试媒体与设置已清理恢复；`make build` 通过并重启后端；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 54. OnlyOffice 调试界面与幻灯片剩余选项

- OnlyOffice 调试界面：
  - 新增 `OfficeDebugDialog.vue`，使用 AdwDialog 展示基本配置、配置详情、流程步骤和集成状态。
  - 基本配置包含 OnlyOffice 地址、来源/分享哈希、路径、文件名与浏览器 Origin；配置详情包含文档 key、文件类型、编辑模式、下载 URL、回调 URL 与网络流向。
  - `OfficePreview` 记录配置检查、配置接收、脚本/服务器连接、编辑器初始化成功或失败步骤；当用户 `debugOffice=true` 或加载失败时自动/手动打开调试对话框。
  - 外观与体验 → 预览新增“启用 OnlyOffice 调试模式”开关（`debugOffice`）。
  - 真实后端 + 临时 OnlyOffice 测试桩验证：打开 DOCX 自动弹出“OnlyOffice 调试跟踪”，4 个流程步骤均成功，显示文档 key、docx、edit 模式、下载/回调 URL、正确浏览器 Origin 与成功状态。
- 幻灯片剩余选项：
  - 新增“始终放大以填满屏幕”（`enlargeToFill`，关闭时配合适应屏幕保持原始尺寸上限）和“以全屏模式开始”（`startFullscreen`）。
  - 当前图片切换后预加载下一张图片；进入放映请求 Screen Wake Lock，离开或页面隐藏后释放/恢复。
  - 真实浏览器验证：设置面板共显示 10 项，新增“始终放大以填满屏幕”“以全屏模式开始”均可见并持久化。
- 清理测试文件与临时配置，恢复原始测试后端与 `debugOffice=false`；`make build` 通过，统一回归 `ALL PASS (24 checks)`。

## 55. 列表内联文本预览与悬停弹出预览

- 客户端新增 `fetchTextPreview`（`GET /api/resources/preview/text`）与 `getPreviewUrl` 尺寸参数支持。
- 新增 `InlineTextPreview.vue`：
  - 网格卡片对 ≤64KB 的常见文本/代码/Markdown/HTML/CSV 等文件通过 IntersectionObserver 懒加载文本预览。
  - Markdown 使用现有安全渲染器渲染，HTML 去除脚本/样式后提取正文，其余显示等宽纯文本。
  - 受“办公文档预览”开关、`disablePreviewExt`、搜索状态与视图模式约束。
- 悬停弹出预览：
  - 网格卡片带缩略图的项悬停 550ms 后显示浮层，使用 `/api/resources/preview?...&size=xlarge` 加载大图并展示文件名，移出即关闭。
  - 受“弹出式查看器”（`preview.popup`）开关控制；外观与体验 → 预览新增对应开关，默认开启。
- 真实后端/浏览器验证：
  - `inline-reg.md` 网格卡片显示安全 Markdown 预览（标题 `Inline Markdown`、加粗 `bold`），`hello.txt` 显示纯文本预览。
  - `hover-reg.png` 悬停后出现浮层，`src` 指向 `size=xlarge` 预览接口，图片加载完成且 naturalWidth=1；移出后浮层关闭。
  - 关闭 `preview.popup` 后悬停不再出现浮层，重新开启后恢复。
- 测试文件已清理；`make build` 通过并重启后端；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 56. Ace 高级编辑器、编辑偏好与文件夹动态悬停预览

- Ace 编辑器：
  - 新增 `CodeEditor.vue`，按需加载 `ace-builds`（独立 `ace-*.js` chunk）与对应语言 mode（JavaScript/TypeScript/JSON/Markdown/HTML/XML/CSS/YAML/Python/Go/Shell/SQL/C/C++/Java/Rust/INI/Text）。
  - 编辑器跟随明暗主题切换（textmate/tomorrow_night），支持 ResizeObserver 自适应、外部内容同步与光标保持。
  - 替换 `PreviewView` 文本编辑 textarea，支持保存、取消；有未保存修改时取消会弹出 Adwaita AlertDialog“未保存的更改”，可放弃并退出，并注册 `beforeunload` 提示。
- 编辑偏好：
  - 新增 `editorConfig`（localStorage 持久化）并在“外观与体验 → 编辑器设置”提供 13 项配置：按键方案 Ace/Vim/Emacs/Sublime/VSCode、Tab 大小、过度滚动、折行、折行缩进、行号栏、行号、相对行号、缩进参考线、固定行号栏宽度、自定义滚动条、自动补全、实时自动补全与重置。
  - 配置即时应用到 Ace（tabSize、wrap、indentGuides、relativeLineNumbers、scrollPastEnd、keybinding、autocompletion 等）。
  - 真实浏览器验证：打开 `hello.txt` 进入编辑后出现 Ace 编辑器（行号 + 文本），通过 Ace 修改为 `edited via ace editor` 并保存，后端 `content=true` 返回新内容且显示“已保存”；再次编辑制造修改后点取消，弹出未保存确认对话框，确认放弃后关闭编辑；完整恢复原内容。
  - 设置页显示编辑器分组（13 个配置项），切换按键方案为 Vim 后 localStorage 记录 `keybinding: "vim"`。
- 文件夹动态悬停预览：
  - 外观与体验 → 预览新增“动态预览”（`preview.motionVideoPreview`，默认关闭）开关。
  - 文件夹悬停浮层每 1.2 秒轮换 `atPercentage`（0/33/66/100）展示多帧封面；视频在开启动态预览后按 0/20/40/60/80 轮换预览帧。
  - 真实浏览器验证：`hover-folder` 悬停后弹出浮层，img src 从 `atPercentage=0` 切换为 `atPercentage=33`，移出后关闭。
- 测试目录已清理；`make build` 通过并重启后端；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 57. 音频队列、LRC 逐行歌词、可视化器与 WOPI 调试详情

- 媒体播放器增强：
  - 音频/视频新增循环播放开关（原生 `loop` 属性）。
  - 新增播放队列面板：当同目录存在多个音视频文件时显示“队列”按钮，列出当前目录媒体并高亮当前项，点击条目通过路由切换到对应预览文件。
  - LRC 逐行歌词：解析 `[mm:ss.xx]` 时间戳，监听 `timeupdate` 高亮当前行，点击歌词行跳转到对应时间；无时间戳时保持纯文本歌词显示。
  - Web Audio 可视化器：音频卡片新增“可视化工具”按钮，创建 AudioContext/Analyser，Canvas 实时绘制 32 条频谱柱并跟随当前强调色；切换或卸载时销毁音频上下文与动画帧。
- WOPI 调试详情：
  - `OfficeDebugDialog` 支持 WOPI 会话信息：显示 `WOPI / collabora`、编辑模式、Action URL 与网络流向。
  - WOPI iframe load 后记录“编辑器初始化成功”步骤；基础配置中 Collabora 产品显示为 `Collabora Online`。
- 真实后端/浏览器验证：
  - 上传两个 MP3 与同目录 LRC：按钮显示“循环 / 队列 / 切换歌词 / 可视化工具”；点击歌词后首行高亮，设置 `currentTime=2.2` 并触发 `timeupdate` 后高亮切换为第二行。
  - 队列面板列出 `audio-reg.mp3`、`audio-reg2.mp3`，当前项为 `audio-reg.mp3`；点击第二项后路由与预览名切换为 `audio-reg2.mp3`。
  - 循环按钮切换后 `audio.loop=true`；点击可视化工具后 Canvas 正常创建。
  - 使用 WOPI 测试桩配置后端并开启 `debugOffice`：调试对话框显示 WOPI 会话 product/mode/actionUrl，步骤包含“编辑器初始化成功”，WOPI iframe 正常加载。
- 测试文件清理、后端恢复原始配置；`make build` 通过并重启；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 58. 视频手势区、拖动进度预览与完整播放模式

- 视频手势：
  - 视频上方覆盖手势层（避开原生控制栏），点击左/右 1/3 区域快退/快进 10 秒并显示 `-10s`/`+10s` 指示；点击中间区域播放/暂停并显示状态指示。
  - 在视频上横向拖动进入拖动预览态：暂停播放，显示目标时间，若文件有预览能力则通过 `atPercentage` 请求 `large` 帧预览图，松手后跳转到对应时间。
  - 指针捕获增加异常保护，兼容不支持 pointer capture 的环境。
- 播放模式：
  - 媒体播放器新增 AdwDropdown 播放模式菜单：播放全部一次、循环播放全部、随机播放全部、单曲循环。
  - 单曲循环映射原生 `loop`；播放结束事件根据队列和模式自动切换下一项、随机项或停止。
- 真实后端/浏览器验证：
  - 上传两个真实 MP4，打开视频后手势层和 4 项播放模式菜单正常。
  - 左侧区域点击显示 `-10s` 指示（当前 0 秒时保持在 0）；中间点击在播放/暂停间切换。
  - 横向拖到 75% 时出现拖动预览浮层并显示 `0:03`，松手后 `currentTime` 跳到约 3.75 秒（总长 5 秒）且浮层关闭。
  - 选择“单曲循环”后 `video.loop=true`；队列面板列出 `video-reg.mp4`、`video-reg2.mp4`。
  - 当前测试视频无后端预览帧（无 ffmpeg），因此拖动预览图片分支需在具备 ffmpeg/预览能力的部署中验证；时间/跳转交互已真实验证。
- 测试文件已清理；`make build` 通过并重启后端；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 59. 五段均衡器、歌词锁定与回归/验证脚本

- 音频均衡器：
  - 新增 5 段 BiquadFilter（60 Hz / 230 Hz / 910 Hz / 3.6 kHz / 14 kHz）均衡器，增益范围 -12…+12 dB，支持重置。
  - 音频按钮区新增 `EQ` 按钮，面板内提供 5 个滑杆与 dB 数值；设置持久化到 `filebrowser:audio-eq`。
  - 复用 Web Audio 音频图：AudioContext → MediaElementSource → 5 个滤波器 → Analyser → destination；可视化器与均衡器共享同一音频图，打开可视化或非零均衡时自动接入。
- 移动端歌词交互：
  - 歌词面板新增“锁定歌词/解锁歌词”切换，锁定后当前行变化不再自动滚动；解锁时随 `currentLyricIndex` 自动将当前行滚入视野。
  - LRC 当前行高亮与点击跳转保持可用。
- 真实浏览器验证：
  - 音频加载 LRC 后点击歌词显示定时行；点击锁定按钮 `aria-pressed=true` 且文案变为“解锁歌词”。
  - 点击 EQ 打开 5 段面板，显示 60 Hz/230 Hz/910 Hz/3.6 kHz/14 kHz；将第一段设为 6 后显示 `+6 dB` 且 localStorage 写入 `[6,0,0,0,0]`；点击重置恢复 `0 dB` 与全零数组。
  - 可视化器按钮与新音频图兼容，页面无未捕获错误。
- 统一脚本：
  - 新增 `frontend/scripts/verify-hls.sh`：检查 ffmpeg，若存在则生成测试 MP4、开启转码、创建 HLS 会话、轮询 m3u8 并校验首个分片下载，再清理恢复。当前环境执行结果为 `BLOCKED: ffmpeg is not installed or not on PATH`，退出码 2，已明确记录环境限制。
  - 新增 `frontend/scripts/browser-regression.mjs`：基于 `playwright-core`，覆盖登录、LRC/歌词锁定、5 段 EQ、视频拖动预览、播放模式菜单、幻灯片选项、编辑器设置分组、Ace 保存与页面错误检查；无 Chromium 时给出明确 `BLOCKED` 信息。当前环境未找到 Chromium/Chrome 可执行文件，脚本通过 `node --check` 语法检查并以退出码 2 报告阻塞；本轮交互由内置浏览器逐项真实验证。
- `make build` 通过并重启后端；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 60. 真实 Chromium/ffmpeg 回归执行与 HLS 播放验证

- 环境准备（仅测试临时目录）：
  - 下载静态 ffmpeg 7.0.2 到 `/tmp/opencode/ffmpeg-static`（含 ffmpeg/ffprobe）。
  - 通过 Playwright 下载 Chromium 到 `/tmp/opencode/ms-playwright`。
  - 使用临时配置 `/tmp/opencode/fb-ffmpeg-test.yaml` 启动真实后端（`integrations.media.ffmpegPath` 指向静态 ffmpeg，`skipHwCheck=true`），`globalVars.ffmpegAvailable=true`。
- Playwright 浏览器回归：
  - 执行 `CHROME_BIN=/tmp/opencode/ms-playwright/chromium-1260/chrome-linux64/chrome node scripts/browser-regression.mjs`。
  - 首轮运行捕获并修复真实运行时缺陷：`CodeEditor` 动态主题 import 被 Vite 保留为裸模块说明符，改为静态分别 import `theme-tomorrow_night.js` / `theme-textmate.js`。
  - 修复后结果：`ALL BROWSER PASS (14 checks)`，覆盖登录、LRC 定时歌词、歌词锁定、5 段 EQ、视频拖动预览、播放模式菜单、幻灯片全屏/放大选项、编辑器设置、Ace 保存与无未捕获页面错误。
- HLS 转码验证：
  - `PATH=/tmp/opencode/ffmpeg-static:$PATH bash scripts/verify-hls.sh` 两次成功：
    - 会话 `99eca2c2...`、`58fe0681...` 均输出 `PASS: HLS session ... produced playlist and segment (43331 bytes).`
    - 修复脚本对播放列表内绝对分片路径（`/api/media/transcode/sessions/.../seg/...`）的拼接，并在清理时删除会话。
  - 真实浏览器 HLS 播放：上传 `hls-browser.mp4`，开启媒体转码后选择“质量”：
    - 网络记录显示 POST `/api/media/transcode/sessions` 201、`index.m3u8` 200、`init.m4s` 200/206、`seg/00000.m4s` 200/206。
    - 视频元素 `readyState=4`、`duration=5.066666`、`videoWidth=640`，界面无错误提示/Toast，播放模式显示“质量”。
- 恢复原始测试配置并清理测试文件；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 61. 播放速度、字幕/字幕样式、可视化器高级设置

- 播放速度：
  - 视频与音频播放器新增速度菜单：0.5× / 0.75× / 1× / 1.25× / 1.5× / 2×，切换即时写入 `media.playbackRate`。
  - 28 个 locale 同步新增 `player.speed` 翻译并校验 key 集合一致。
- 字幕：
  - 视频加载时请求 `/api/media/metadata` 获取字幕轨，再通过 `/api/media/subtitles` 拉取 WebVTT 内容并生成本地 Blob URL。
  - 视频工具栏新增字幕轨菜单（关闭/轨道名）与字幕大小菜单（S/M/L/XL）；切换轨时直接设置 `video.textTracks[i].mode = showing/disabled`。
  - 字幕大小持久化到 `filebrowser:caption-size`，通过 `video::cue` 对应 class 控制字号。
- 可视化器高级设置：
  - 新增 `filebrowser:visualizer` 持久化配置与设置面板：条形数量 8–64、FFT 大小 64–2048、最小/最大频率、平滑度、显示峰值、显示刻度、恢复默认。
  - 绘制逻辑按频率范围映射频段（支持峰值的衰减保持与网格刻度），设置变化实时更新 Analyser 与 Canvas。
  - 仅在可视化器开启时显示设置入口，避免多余按钮。
- 移动端歌词细节：
  - 歌词滚动容器启用平滑滚动与移动端宽度/最大高度约束；保持锁定/解锁行为。
- 回归：
  - 扩展 `scripts/browser-regression.mjs` 覆盖可视化器设置持久化、播放速度、字幕启用、字幕大小，实际使用临时 Chromium 执行结果：`ALL BROWSER PASS (20 checks)`。
  - 使用临时静态 ffmpeg 后端重新执行 `scripts/verify-hls.sh` 成功：`PASS: HLS session 7895bedc... produced playlist and segment (43331 bytes).`
  - 恢复原始后端并清理测试文件；`node scripts/regression.mjs` 仍 `ALL PASS (24 checks)`。

## 62. 完整浏览器回归扩展与最终差异审计

- 扩展 `frontend/scripts/browser-regression.mjs`：
  - 新增加固件：HTML/CSS 沙箱页、最小 EPUB、ASCII STL、最小 DOCX；新增公开分享侧栏/信息弹窗、预览设置分组、HTML/EPUB/3D/DOCX 预览检查。
  - 支持 `FB_EXPECT_OFFICE=onlyoffice|collabora` 针对配置了 Office 测试桩的后端额外验证调试对话框、产品类型与文档名。
  - 普通后端运行：`ALL BROWSER PASS (33 checks)`。
  - OnlyOffice 测试桩后端运行：`ALL BROWSER PASS (36 checks)`。
  - WOPI/Collabora 测试桩后端运行：`ALL BROWSER PASS (36 checks)`。
  - EPUB/DOCX fallback 在 Office 配置下会被后端判定为 Office 文件（与原前端优先级一致），条件用例在 Office 模式下改由 Office 调试用例覆盖。
- 最终重跑：
  - `PATH=/tmp/opencode/ffmpeg-static:$PATH bash scripts/verify-hls.sh`：`PASS ... produced playlist and segment (43331 bytes).`
  - 恢复原始后端后 `node scripts/regression.mjs`：`ALL PASS (24 checks)`。
- 新增最终差异清单 `.report/Report_10.md`，列出已完整迁移项、剩余行为/视觉细节差异与范围外能力。

## 63. EPUB 目录/CFI 持久化与随机 Ken Burns

- EPUB：
  - `EpubPreview` 通过 `book.loaded.navigation` 读取目录并展平层级，新增可切换目录侧栏与底部导航“目录”按钮。
  - 点击目录项调用 `rendition.display(href)` 跳转并关闭侧栏。
  - 监听 `relocated` 事件，将当前位置 CFI 以 `#epubcfi=...` 写入 URL（replaceState 防历史污染）；打开页面时读取 hash 并优先恢复到该位置。
  - 28 locale 新增 `ui.tableOfContents` 翻译并校验 key 集合一致。
  - 浏览器回归：EPUB 首屏 Chapter One → 下一页 Chapter Two → 打开目录点击 Chapter 1 回到 Chapter One → 下一页到 Chapter Two → 等待 CFI 写入 URL → reload 后仍恢复 Chapter Two。
- 幻灯片：
  - Ken Burns 改为每张图片切换时生成随机 `--kb-x/--kb-y/--kb-scale/--kb-duration`，动画使用随机平移缩放参数，持续时间跟随设置时长。
- 回归重跑：
  - `browser-regression.mjs` 普通后端：`ALL BROWSER PASS (34 checks)`（新增 EPUB 目录与 CFI 恢复）。
  - 真实静态 ffmpeg 下 `verify-hls.sh`：`PASS: HLS session 5ae22d53... produced playlist and segment (43331 bytes).`
  - 恢复原始后端后 `scripts/regression.mjs`：`ALL PASS (24 checks)`。

## 64. Markdown 公式/代码高亮、编辑器统计、JSON 格式化与滚动同步

- Markdown：
  - 引入 `katex` 与 `highlight.js/lib/common`；`markdown.js` 支持行内 `$...$`、单行/多行 `$$...$$` 公式渲染，以及 fenced code 按语言高亮（带语言 class 与主题配色）。
  - 代码段/公式在行内渲染中先占位保护，避免被强调/链接正则破坏。
- 编辑器增强：
  - 编辑时显示行数/词数/字符数统计（`editor.stats.*`）。
  - `.json` 文件编辑工具栏显示“JSON 格式”按钮，使用 `JSON.parse`/`JSON.stringify(..., null, 2)` 格式化并提示成功/错误。
  - Ace `changeScrollTop` 事件输出滚动比例，Markdown 分栏编辑时同步右侧预览滚动位置。
- 浏览器回归扩展：
  - 新增 Markdown 公式/代码高亮夹具与 JSON 夹具检查：
    - 行内与块级 KaTeX 节点数量 ≥2；代码高亮 `.hljs-keyword` 存在。
    - 编辑器统计存在并显示数字。
    - 将 `{"b":2,"a":1}` 格式化后得到多行缩进 JSON。
  - 实际执行：
    - 普通后端：`ALL BROWSER PASS (40 checks)`。
    - OnlyOffice 桩后端：`ALL BROWSER PASS (38 checks)`。
    - WOPI/Collabora 桩后端：`ALL BROWSER PASS (38 checks)`。
  - HLS：`PASS: HLS session 951a0d61... produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。

## 65. Markdown 编辑工具栏与“保存并退出”分支

- Markdown 编辑工具栏：
  - `CodeEditor` 新增并暴露 `wrapSelection`、`prefixLines`、`insertSnippet`、`undo`、`redo`，支持选区包裹、按行前缀与片段插入。
  - Markdown 编辑态新增工具栏按钮：加粗、斜体、删除线、标题、引用、项目符号列表、编号列表、行内代码、代码块、链接、行内公式、块级公式、撤销、重做；所有按钮均带本地化 aria-label/title。
- 保存并退出：
  - `AlertDialog` 新增 `altLabel` 与 `alt` 事件，支持三按钮确认布局。
  - 未保存修改对话框现在提供“取消 / 保存并退出 / 放弃并退出”；保存调用 `saveEdit`，成功后离开编辑器并返回目录，失败则停留在编辑器。
- 浏览器回归扩展并重跑：
  - 普通后端：`ALL BROWSER PASS (43 checks)`（新增 Markdown 工具栏插入与保存并退出检查）。
  - OnlyOffice 桩后端：`ALL BROWSER PASS (40 checks)`。
  - WOPI/Collabora 桩后端：`ALL BROWSER PASS (40 checks)`。
  - HLS：`PASS: HLS session 31b9254d02ee77409f58059bf401d6bd produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。

## 66. 3D glTF 外部资源解析与回归调整

- `ThreePreview` 新增 LoadingManager URL 重写：
  - 对 glTF `.bin` 缓冲、纹理、贴图等相对/绝对资源引用解析为同源文件 API URL；支持同目录 sibling、`textures/` 子目录回退、根路径、`..` 归一化、Windows 盘符路径剥离与 API URL 中 `file` 参数提取。
  - 加载前读取模型父目录列表用于同名文件/`textures` 目录判断；有 `viewToken` 时用 `/api/resources/view?...&viewToken=...`，否则走 inline 资源 URL。
  - GLTF/OBJ/FBX/Collada/3MF/TDS/AMF/VRML/KMZ 加载器共用该 LoadingManager。
- 浏览器回归：
  - 新增真实 glTF + 外部 `browser-reg-tri.bin` 夹具；断言 canvas 渲染、无错误状态，并通过 Performance Resource 记录确认 `browser-reg-tri.bin` 经文件 API 加载。
  - 修正回归脚本条件包裹，使 Markdown/JSON 检查在 Office 模式下也始终执行，仅 EPUB/DOCX fallback 在 Office 模式下跳过。
  - 普通后端：`ALL BROWSER PASS (46 checks)`。
  - OnlyOffice 桩后端：`ALL BROWSER PASS (48 checks)`。
  - WOPI/Collabora 桩后端：`ALL BROWSER PASS (48 checks)`。
  - HLS：`PASS: HLS session 4495806c9b8029dbe491e950078b008e produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。

## 67. PWA 安装、原生系统分享、SSE 实时状态与 Halloween 事件主题

- PWA：
  - 新增 `utils/pwaInstall.js`，在 `main.js` 初始化 `beforeinstallprompt`/`appinstalled` 监听并维护响应式安装可用状态。
  - 主菜单在可安装时显示“安装应用”，触发 `promptInstall()`；standalone 模式自动隐藏。
- 原生系统分享：
  - 新增 `utils/nativeShare.js`：支持 `navigator.share` 文件字节分享与下载链接回退，捕获用户取消。
  - 单文件/单目录上下文菜单在 `canNativeShare()` 时显示“通过系统分享”，分享失败 Toast 提示；新增 28 locale `ui.systemShare` 翻译。
- SSE 实时通知：
  - 新增 `utils/realtime.js`：登录后连接 `/api/events?sessionId=...`，处理 open/error/reconnect、`acknowledge`、`sourceUpdate`、`fileWatch`、`onlyOfficeLog`、`notification`（服务器关闭 Toast）、心跳与重连提示。
  - 连接成功时在侧栏账户按钮显示实时状态圆点；登出/卸载时断开并清理重连定时器。
  - 保留 `fileWatchEvent` / `onlyOfficeLogEvent` / `sourceUpdateEvent` 自定义事件兼容。
- Halloween 事件主题：
  - 主题列表新增 Halloween；应用时设置 `data-theme=dark` 与 `html.halloween-theme`，主题色/背景氛围渐变，并渲染 `HalloweenLightning` 闪电/闪光效果（尊重 reduced-motion）。
  - `Appearance` 主题变更同步写入后端 `darkMode=dark`。
- 浏览器回归新增：
  - 合成 `beforeinstallprompt` 后主菜单出现“安装应用”，点击触发 `prompt`。
  - 登录后 `.realtime-status-dot` 可见（SSE 已建立）。
  - 上下文菜单显示“通过系统分享”，模拟 `navigator.share` 收到下载 URL。
  - 选择 Halloween 后 `html.halloween-theme` 与 `.halloween-lightning` 存在，再恢复跟随系统。
- 回归结果：
  - 普通后端：`ALL BROWSER PASS (52 checks)`。
  - OnlyOffice 桩后端：`ALL BROWSER PASS (54 checks)`。
  - WOPI/Collabora 桩后端：`ALL BROWSER PASS (54 checks)`。
  - HLS：`PASS: HLS session a73f444f5e1063da5035d8307d881e44 produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。

## 68. 字幕背景样式、均衡器预设、幻灯片搜索/路由启动与双层交叉淡化、网格代码高亮

- 字幕样式：
  - 在前缀尺寸 S/M/L/XL 外新增字幕背景样式 Dark/Light/None，持久化 `filebrowser:caption-style`，通过 `caption-style-*` class 与 `video::cue` 控制背景/文字阴影。
- 均衡器预设：
  - EQ 面板新增 Flat/Bass/Vocal/Treble 预设按钮，直接写入 5 段增益并持久化到 `filebrowser:audio-eq`。
- 幻灯片：
  - 搜索状态下也可从主菜单启动幻灯片（使用当前搜索结果媒体集合）。
  - 支持 `/files/<source>/<path>?slideshow=1` 直接打开放映。
  - 图片切换改为双层结构：新图进入非活动层后设为 active，CSS opacity 0.45s 过渡，旧层过渡结束后隐藏；Ken Burns 随机参数与视频分支保持。
- 网格内联代码高亮：
  - `InlineTextPreview` 对 JS/TS/JSON/CSS/HTML/XML/YAML/Python/Go/Shell/SQL/C/C++/Java/Rust 等使用 highlight.js 渲染，保留纯文本回退。
- 浏览器回归扩展并重跑：
  - 普通后端：`ALL BROWSER PASS (58 checks)`（新增 EQ 预设、字幕背景 Light、?slideshow=1 + crossfade layer、网格 JS 代码高亮）。
  - OnlyOffice 桩后端：`ALL BROWSER PASS (60 checks)`。
  - WOPI/Collabora 桩后端：`ALL BROWSER PASS (60 checks)`。
  - HLS：`PASS: HLS session e37d01e214ba7412c592af45e6dc64f7 produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。

## 69. 逐字歌词、可视化器配色/声道分离与幻灯片起始文件

- 逐字歌词：
  - LRC 解析为每行生成 `words` 时间片：支持 Enhanced LRC `<mm:ss.xx>` 词级时间戳，无词级时间戳时按行时间区间均匀分配到 token（保留尾部空格）。
  - 歌词行用可高亮 word span 渲染，随 `timeupdate` 更新 `currentTimeSec`，区分已唱/当前词样式（强调色、下划线、粗体、渐变透明度）。
- 可视化器：
  - 新增 Color（Accent/Blue/Green/Orange/Purple/Rainbow）与 Channels（Mono/Stereo）设置并持久化。
  - Stereo 模式通过 ChannelSplitter 创建左右声道双 Analyser，左右半区分别绘制并支持各自峰值保持；Rainbow 按条形索引生成 HSL 渐变色。
  - 设置变化同步所有 Analyser 的 fftSize/smoothing，并重置峰值缓存。
- 幻灯片：
  - 支持 `?slideshow=1&start=<filename>`，打开后定位到指定媒体文件；与搜索集合/普通目录启动兼容。
- 浏览器回归扩展并重跑：
  - 普通后端：`ALL BROWSER PASS (61 checks)`（新增歌词词级 span/sung 高亮、可视化器 Green+Stereo 持久化、幻灯片起始文件）。
  - OnlyOffice 桩后端：`ALL BROWSER PASS (63 checks)`。
  - WOPI/Collabora 桩后端：`ALL BROWSER PASS (63 checks)`。
  - HLS：`PASS: HLS session 840c5310daeb09f1c5c5ab1a031fa6a2 produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。

## 70. 字幕字体/边距、歌词字号/偏移、队列拖拽与触屏长按 2×

- 字幕样式：
  - 新增字幕字体（Sans/Serif/Mono）与位置边距（High/Medium/Low），与背景 Dark/Light/None、字号 S/M/L/XL 组合。
  - 字体/边距持久化 `filebrowser:caption-font` / `filebrowser:caption-margin`；边距通过设置 WebVTT cue `snapToLines=false` 与 `line`（70/80/88）调整位置。
- 歌词样式：
  - 歌词面板新增字号 S/M/L/XL 与时间偏移 -2.0…+2.0s 控件，持久化 `filebrowser:lyrics-style`；偏移应用于 LRC 当前词/行计算。
- 播放队列与手势：
  - 音频与视频播放队列条目支持原生 HTML5 拖拽重排（dragstart/dragover/drop），本地队列顺序实时更新。
  - 视频手势层支持触摸长按 500ms 临时 2× 播放，松手恢复当前设定速度；移动超过 8px 取消长按。
- 浏览器回归扩展并重跑：
  - 新增歌词字号 L/偏移 0.5s 持久化、触屏长按 2× 临时加速/恢复、字幕 Serif+Low 字体/边距、播放队列拖拽交换检查。
  - 普通后端：`ALL BROWSER PASS (65 checks)`。
  - OnlyOffice 桩后端：`ALL BROWSER PASS (67 checks)`。
  - WOPI/Collabora 桩后端：`ALL BROWSER PASS (67 checks)`。
  - HLS：`PASS: HLS session 54e45c97d13104a298c5a24b72ef329c produced playlist and segment (43331 bytes).`
  - API：`ALL PASS (24 checks)`。
