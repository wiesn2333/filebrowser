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
