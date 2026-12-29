# 第一步：前端现状分析

## 1. 总体架构

- 技术栈：Vue 3 + TypeScript + vue-router 5 + vue-i18n，状态管理为自研 `frontend/src/store`（`state` / `getters` / `mutations`，非 Pinia/Vuex），构建工具 Vite。
- 入口：`main.ts` → `App.vue`（仅 `router-view` + 字体加载与全局 loading 清理）。
- 应用外壳：`views/Layout.vue` 包裹除 `Login` 与错误页外的所有主页面（`/files`、`/share`、`/public`、`/tools`、`/settings`）。
- 页面视图选择不是由路由直接决定子组件，而是由 `getters.currentView()` 根据当前路由、`state.req`（当前文件/目录数据）和用户偏好动态计算：
  - `listingView` / `slideshow` / `preview` / `editor` / `markdownViewer` / `epubViewer` / `docViewer` / `threeJsViewer` / `onlyOfficeEditor` / `wopiEditor` / `loading` / `login` / `settings` / `tools`。
- 全局 UI 基础设施：
  - `views/bars/Default.vue`：顶部 header 栏。
  - `components/sidebar/Sidebar.vue`：左侧边栏（普通模式 `General.vue` + `Links.vue`；设置模式 `Settings.vue`）。
  - `components/Shelf.vue`：列表页顶部的面包屑 + 列表表头浮层，滚动时自动隐藏/显示。
  - `components/StatusBar.vue`：底部状态栏（列表统计/选中统计、编辑器字数统计、视图尺寸/字号滑块）。
  - `components/prompts/Prompts.vue`：统一的“浮动窗口”弹层系统，所有对话框/操作面板都通过 `state.prompts` 栈管理，可拖动、缩放、多窗口堆叠、置顶/阻塞。
  - `components/ContextMenu.vue`、`Search.vue`、`PopupPreview.vue`、`Notifications.vue`、`Toast.vue`、`Tooltip.vue`、`nextPrevious.vue` 等全局覆盖层。
- 样式现状：以 `css/_variables.css` 的 CSS 变量 + Material Symbols 图标为主；仓库中已预留空的 `src/css/libadwaita/` 和 `src/assets/adwaita-icons/` 目录，可作为后续 Adwaita 样式与图标资源落地位置。

## 2. 路由表与守卫逻辑（`src/router/index.ts`）

| 路由 | 名称 | 组件/布局 | 说明 |
| --- | --- | --- | --- |
| `/login` | Login | `Login.vue` | 独立页面，无 Layout |
| `/share/:path*` | Share | `Layout` → `Files.vue` | 分享链接浏览页（公开访问，无 `requiresAuth`） |
| `/public/:path*` | PublicShare | `Layout` → `Files.vue` | 同 Share 组件，`meta.optionalAuth`，可匿名 |
| `/files/:path*` | Files | `Layout` → `Files.vue` | 登录后主文件浏览页，`requiresAuth` |
| `/tools/:toolName?` | Tools / ChildTool | `Layout` → `Tools.vue` | 工具首页或某个具体工具页（子路由 path 为空，靠 `$route.params.toolName` 区分） |
| `/settings` | Settings | `Layout` → `Settings.vue` | 设置页，`requiresAuth` + `requireSettingsEnabled` |
| `/settings/users/:id` | User | `Layout` → `Settings.vue` | 用户管理子页面，实际通过 hash 切换设置子视图 |
| `/403` `/404` `/500` | Forbidden / NotFound / InternalServerError | `Errors.vue` | 独立错误页（无 Layout） |
| `/:catchAll(.*)*` | — | 重定向 | 将所有未匹配路径重定向到 `/files/<path>` |

- 守卫 `router.beforeResolve` 流程：
  1. 相同路径/查询/hash 的递归导航直接取消。
  2. `uploadNavigationGuard`：跨应用路由切换时检查是否存在上传中的任务，必要时弹出确认（`CloseWithActiveUploads`）。
  3. 清空预览源、设置 `document.title`、写入 `state.route`。
  4. 对 `requiresAuth` 或 `optionalAuth` 路由：
     - 用户未加载时调用 `validateLogin`（公开路由跳过部分校验），失败则设为 anonymous。
     - 非 optionalAuth 且未登录：清理状态并跳转 `/login?redirect=<安全化的 to.fullPath>`。
     - `requiresAdmin` 时非管理员跳 `/403`。
     - `requireSettingsEnabled` 且用户 `disableSettings` 时跳 `/files/`。
  5. 已登录用户访问 `*/login` 时重定向 `/files/`。
- 其他跳转逻辑：
  - `Files.vue` 中访问 `/files/` 根路径时，根据当前 source 或用户 sidebarLinks 中的首个 source 链接自动 push 到 `/files/<source>/...`。
  - `url.goToItem(source, path, ...)` 是列表/面包屑/链接/文件树共用的核心跳转工具，负责拼接 `/files/...` 或 `/share/...` URL 并处理选中高亮。
  - 设置页通过 hash 切换视图（如 `#profile-main`、`#profile-listingOptions`、`#shares-main`），`Settings.vue` 监听 `$route.hash` 与 `hashchange` 更新 `state.activeSettingsView`；侧边栏设置菜单调用 `router.push({ path: '/settings', hash })`。
  - 文件预览/编辑器之间通过 hash 切换实现在线编辑与预览：`#edit`、`#preview`；EPUB 使用 `#epubcfi=...` 定位，CSS `Ctrl+E` 在 editor 与 markdownViewer 间切换。
  - `/tools/advancedSearch` 的关闭按钮优先 `router.go(-1)`，无历史记录时退回 `/files`。
  - 返回/关闭 header 按钮（`Default.vue#multiAction`）根据当前视图分别处理：列表/分享切换侧栏、设置页回到上一历史项或 `/files`、预览页回到父目录或 `previousHistoryItem`、编辑器需检查未保存修改并弹 `SaveBeforeExit`。
  - iframe 内运行时 `afterEach` 向父窗口 postMessage `filebrowser:navigation`。

## 3. 全局 Layout 与导航骨架

`views/Layout.vue`：
- 顶部：`Default.vue` header
  - 左侧关闭/返回/侧栏切换按钮（`multiAction`，移动操作时禁用）。
  - 搜索入口（仅登录且是列表视图且非分享时显示，点击打开 `Search.vue` 全屏搜索层）。
  - 中间标题：设置→“设置”，分享→分享标题或文件名，工具→工具名，文件→当前文件名。
  - 右侧：列表视图/高级搜索显示视图模式切换按钮（list/normal/icons 循环，受管理员强制视图锁定）；其他情况显示溢出菜单（`OverflowMenu`，无项目或浮动侧栏时禁用）。
- 左侧：`Sidebar.vue` 固定/浮动抽屉，可拖拽调整宽度（保存到用户设置），移动端覆盖层模式。
  - 非设置视图：`General.vue`（用户卡片/登录入口/登出、快捷开关：单击选择、深色模式、固定侧栏；文件操作入口按钮）+ `Links.vue`（首页、链接/导航模式切换、来源切换下拉、自定义链接/来源列表、使用量进度条、文件树、分享信息卡片、编辑分享/自定义链接）。
  - 设置视图：`SidebarSettings.vue` 根据 `utils/constants.ts` 的 `settings` 配置渲染按权限过滤的设置导航树，移动端含退出按钮。
  - 顶部可显示版本更新横幅和 PWA 安装横幅。
  - 快捷键 `Ctrl+B` 切换/固定侧栏。
- 主内容区：`Scrollbar#main`（含 `Shelf` 和 `router-view`），随侧栏 sticky 状态调整左内边距；OnlyOffice/WOPI 去除顶部 padding；编辑器预留底部状态栏空间。
- 浮层：进度条、遮罩层、`Prompts`、`Search`、`Notifications`、`Toast`、`StatusBar`、`ContextMenu`、`Tooltip`、`NextPrevious`、`PopupPreview`。
- 初始化：加载 source 信息、同步事件主题（Halloween）、启动 SSE 实时事件、首次登录提示、Halloween 提示、绑定 toast 回调。

## 4. 主要页面与布局功能

### 4.1 登录页（`views/Login.vue`）
- 居中卡片式表单，品牌图标 + 站点名称。
- 密码/LDAP 登录：用户名、密码、确认密码（注册模式）、reCAPTCHA、提交按钮、注册/登录切换链接。
- OIDC 登录入口按钮（可自动跳转）。
- 错误提示（`wrong-login`），提交中显示 spinner。
- 弹层：TOTP 验证、强制改密、通用提示。
- 特殊事件主题（Halloween 墓碑/猫/骷髅装饰、闪电、云），来自 `eventTheme`。
- 忽略路由 `redirect` 查询参数并安全化后跳转。

### 4.2 文件页（`views/Files.vue`，所有浏览/预览/编辑内容的容器）
- 只负责根据 `currentView` 动态挂载子视图，并负责数据拉取：
  - 普通模式：解析 source/path（`extractSourceFromPath`），调用 `resourcesApi.fetchFiles`，支持列表缓存（`listingCache`）先显示后刷新、目录元数据补全、父目录项复用、401 跳登录、错误内联显示不跳 `/403` 等。
  - 分享模式：解析 hash 与 `/public/share/<hash>/<subPath>`，调用 `shareApi.getShareInfoPublic` + `resourcesApi.fetchFilesPublic`；处理分享密码（localStorage `sharepass:<hash>` + `Password` prompt）、单文件分享、上传分享、主题色、`?download=true` 直接下载。
- 视图子组件：
  - 目录 → `ListingView.vue`（或 `?slideshow=1` → `Slideshow.vue`）；上传型分享 → ListingView 内嵌 `Upload.vue` 上传界面。
  - 图片/音视频/PDF/未知文件 → `Preview.vue`。
  - 文本/代码 → `Editor.vue` 或 `MarkdownViewer.vue`（按 MIME、用户偏好、`#edit/#preview` hash、是否可编辑、是否开启 markdown 分栏决定）。
  - Markdown/HTML 富文本 → `MarkdownViewer.vue`（HTML 使用 sandbox iframe）；可编辑时 `Editor.vue` 可带 `MarkdownSplitView` 左右分栏。
  - EPUB → `EpubViewer.vue`；DOCX → `DocViewer.vue`；3D 模型 → `ThreeJs.vue`；OnlyOffice → `OnlyOfficeEditor.vue`；WOPI → `WopiEditor.vue`。
- 全局快捷键（`Files.vue#keyEvent`）：
  - `F1` 帮助弹窗；`Ctrl+,` 打开设置；`Esc` 分享页清空选择。
  - `F2` 重命名（列表单选或预览页，需要 modify 权限）。
  - `F4` 刷新列表与缓存。
  - `Ctrl+E` 编辑器/Markdown 预览切换。
  - `Ctrl+F1/F2/F3` 切换视图模式（normal/icons/list 或 compact/gallery）。
- 动态 loading 进度线（`loadingProgress` 顶部 1px 进度条）。

### 4.3 文件列表页（`views/files/ListingView.vue`）
- 顶部浮层由 `Shelf` 提供：面包屑（`Breadcrumbs.vue`，可点击、拖动放置、右键菜单、移动端截断）与列表表头（`ListingHeader.vue`，按名称/大小/修改时间/类型/创建时间/时长排序）。
- 内容按 pinned / folders / files 三个分组渲染 `ListingItem.vue`，仅列首有分组标题。
- 支持四种视图模式：`list` / `compact` / `normal` / `icons` / `gallery`（由 `getters.viewMode()` 决定），网格列数由 `useListingLayout` 计算。
- 大目录启用虚拟滚动（`useListingVirtualization`，`virtual.active/settled/group`）。
- 交互能力：
  - 单击/多选、Ctrl/Shift 选择、矩形框选（`useRectangleSelection`）、键盘导航（`useListingKeyboard`）、右键上下文菜单（`useListingContextMenu`）、复制粘贴（`useListingClipboard` + 系统剪贴板文件粘贴上传）。
  - 拖拽文件/文件夹到列表上传（外部文件）、内部拖拽移动（`application/x-filebrowser-internal-drag`）、拖到面包屑移动；空状态提示 + 隐藏的 file/folder input。
  - 拖入时显示 `cloud_upload` 遮罩与“拖放到此”提示。
- 状态栏协同：`StatusBar` 显示目录/选中数量与大小，`gallery-size` 滑块调整图标大小（1–9）。
- 移动端响应式布局与 `zebra-row` 斑马纹展示。

### 4.4 预览与查看器
- `Preview.vue`：
  - 导航过渡 loading 遮罩；图片走 `ExtendedImage`（缩放、手势/导航上一张下一张、关闭手势）；
  - 音视频走 `plyrViewer.vue`（基于 Plyr，支持 HLS、字幕、歌词、播放队列面板、音频专辑封面/元数据、桌面端队列歌词侧面板、转码提示/会话、画中画、自动播放偏好）；
  - PDF 使用 iframe，移动端不支持时回退提示/下载按钮；
  - 不可预览文件显示“无预览” + 下载按钮（无下载权限则提示）；
  - 图片且目录内媒体数 ≥2 时显示幻灯片 FAB（`SlideshowOptions`）。
- `Slideshow.vue`：全屏幻灯片，支持图片/视频、Ken Burns、过渡、播放/暂停/上一张/下一张/全屏/退出、文件名/页码、键盘与触摸手势、配置持久化。
- `Editor.vue`：Ace 编辑器，工具栏 `EditorToolbar.vue`（保存、模式选择、搜索等），支持语法模式、主题、字号、脏状态跟踪、未保存退出确认；Markdown 可分栏实时预览。
- `MarkdownViewer.vue`：Markdown 渲染（marked + highlight.js + DOMPurify，块级行号/滚动同步/分栏模式/复制代码）；HTML 用 sandbox iframe 加载与资源重写。
- `EpubViewer.vue`：epub-ts 渲染，上一页/下一页，CFI 写入 URL hash 定位，主题、尺寸自适应。
- `DocViewer.vue`：mammoth 转 HTML 后页面式展示（DOCX）。
- `ThreeJs.vue`：Three.js 3D 模型查看（GLTF/OBJ/FBX/STL 等多种 loader），左下角控制设置 FAB。
- `OnlyOfficeEditor.vue` / `WopiEditor.vue`：`@onlyoffice/document-editor-vue` 或可配置 WOPI 编辑器 iframe；顶部居中关闭 FAB；仅 WOPI 使用 POST 表单传递 token。
- 共享文件详情弹窗：`components/files/ShareInfo.vue`、`prompts/ShareInfo.vue`、`prompts/Share.vue`（编辑/创建分享，密码、权限、过期、配额等）。

### 4.5 设置页（`views/Settings.vue` + `views/settings/*`）
- 左侧设置导航（`SidebarSettings.vue`）根据 `settings` 配置与用户权限渲染；右侧内容卡片区域限宽 1000px。
- 设置分组（`utils/constants.ts`）：
  - `profile`（profile-main 概览 + 基础模式整页表单 / 高级模式启用后拆分为：listingOptions、thumbnailOptions、sidebarOptions、searchOptions、fileViewerOptions、themeLanguage、accountOptions），由 `Profile.vue` + `UserProfilePreferences.vue` 渲染，改动即时保存。
  - `fileLoading`：并发上传数滑杆、上传/下载分块大小、上传超时、清空/保留修改时间开关、保存按钮。
  - `notifications`：PWA 应用通知开关 + 通知历史列表（清空历史、按钮操作）。
  - `shares`：分享管理表格（hash/path/过期/下载次数/用户名/路径告警/编辑/删除/复制链接/复制下载链接），管理员可见“分享默认值”和活动查看入口。
  - `api`：API key 表格（名称、创建/过期时间、权限、查看详情/复制）、新建 FAB。
  - `users`：用户管理分组：主页面用户表格（用户名、登录方式、管理员、scopes、编辑）+ 管理员入口（用户默认值、侧栏链接默认值、工具访问默认值、活动查看）；子节 `access`（访问规则表格 + 源默认权限，可折叠）、`groups`（用户组表格/增删改）。
  - `media`（管理员）：硬件加速设备下拉、ffmpeg 开关、调试、格式转换、转码设置、Shadow Regressions 入口。
  - `systemAdmin`（管理员）：更新通知开关、分析开关/查看、配置查看器、Always Use OnlyOffice、媒体加载失败重试。
  - 另有 `Global.vue`（旧版全局设置，当前内容为空提示，仍在组件注册中但未列入 settings 导航）。
- 用户详情路由 `/settings/users/:id` 实际由 `Settings.vue` 中 `userPage` 分支渲染 `Users.vue`（用户列表组件），编辑弹层 `prompts/UserEdit.vue` 等处理用户 CRUD、偏好、工具、侧栏链接、配额、TOTP 等。
- 设置页弹层/对话框较多：`UserDefaults`、`ShareDefaults`、`SidebarLinkDefaults`、`ToolAccessDefaults`、`MediaConversionFormats`、`MediaTranscodeSettings`、`ConfigViewer`、`AnalyticsDiagnostic`、`ShadowRegressions` 等。

### 4.6 工具页（`views/Tools.vue` + `views/tools/*`）
- 无 `/tools/:toolName` 时显示工具列表卡片网格（路由来自 `utils/constants.ts` 的 `tools()`，按 `hasToolAccess` 过滤）。
- `/tools/:toolName` 动态挂载对应工具组件，同时检查已知路径与访问权限，分别显示 403 无权限页或“工具不存在”页及返回 `/tools` 按钮。
- 已有工具：
  - `SizeViewer.vue`：路径选择、大小阈值、是否包含文件夹、分析按钮；结果统计 + treemap 矩形树图（展开/右键菜单/触摸支持）。
  - `DuplicateFinder.vue`：路径/最小大小配置；重复文件分组列表、浪费空间统计、结果完整性提示、虚拟滚动、批量删除操作（`DuplicateFinderActions` 浮现在 Shelf）、右键菜单。
  - `AdvancedSearch.vue`：多搜索词（可增删、AND/OR）、来源多选与路径范围、搜索过滤器折叠、结果表格/列表、结果限制滑杆；左上角关闭按钮。
  - `MaterialIconPicker.vue`：Material 图标搜索、网格展示、点击复制图标名，外链 Google Fonts Icons。
  - `FileWatcher.vue`：选择文件、轮询间隔、行数；播放/暂停监控；类终端输出面板（延迟、最后修改、更新时间等信息）。
  - `ActivityViewer.vue`：活动范围/时间范围/用户/视图类型（表格或图表）筛选、事件类型/图表间隔/分组/路径过滤等配置、Chart.js 图表与活动表格、事件详情与诊断弹层。

### 4.7 错误页（`views/Errors.vue`）
- 居中图标 + 错误文案，按 `errorCode` 映射连接错误/401/403/404/share404/500，同时被 `Files.vue`、设置页、工具页作为内联错误组件复用。

## 5. 弹层与交互组件（Adwaita 重写时重点）
- `Prompts.vue` 是所有模态/非模态窗口的统一宿主，使用绝对定位浮动窗口：任务栏标题 + 关闭按钮 + 缩放角 + 8 方向 resize handle；支持拖拽、缩放、置顶、pinned 阻塞、父子 prompt 阻塞、prompt 边框高亮动画、编辑器类 prompt 默认尺寸、移动端不拖动置顶；`Esc` 关闭顶层、`Enter` 触发最后一个 `.card-actions button`。
- 现有弹层清单（`components/prompts/`）：Delete/Rename/NewFile/NewDir/Replace/ReplaceRename/MoveCopy/Archive/Unarchive/Upload/Download/Share/ShareInfo/SharePicker/PathPicker/EntityPicker/FileListing/Info/Help/Password/Totp/RequirePasswordChange/SaveBeforeExit/CopyPasteConfirm/CloseWithActiveUploads/Generic/IconPicker/PlaybackQueue/VisualizerSettings/SlideshowOptions/EditorSettings/ThreeJSControls/UserEdit*/UserDefaults*/ShareDefaults/SidebarLinks*/ToolAccessDefaults/GroupEdit/Access/Quota/NewFileTemplate/DefaultViewPrefs/MediaConversionFormats/MediaTranscodeSettings/ActivityEventDetails/AnalyticsDiagnostic/ConfigViewer/ShadowRegressions/OfficeDebug 等。
- `ContextMenu.vue`：右键菜单（新建、上传、移动、复制、重命名、删除、分享、下载、信息、固定等），支持列表项、面包屑、空白区域只显示创建项；移动端居中显示。
- `Search.vue`：顶层搜索面板（输入、来源切换、筛选、结果列表、预览图、打开高级搜索），`Ctrl+F`/快捷键入口，点击外部关闭。
- `Notifications.vue` / `Toast.vue` / `Tooltip.vue` / `nextPrevious.vue` / `PopupPreview.vue`。
- `components/settings/*` 已有一批设置控件（ToggleSwitch、ExpandDropdown、SettingsItem、SettingsButton、SettingsAccordion、SlidingTabs、Table、FloatingActionButton、Theme/Language/ViewMode 等），是 Adwaita 化最直接可复用的组件层。
- `components/files/*` 列表项组件（`ListingItem.vue`、`Icon.vue`、`FileTree.vue`、`PathPickerButton.vue`、`Scrollbar.vue` 等）承担文件图标、缩略图、选择态、右键和拖拽。

## 6. Adwaita 风格重写关注点
- 外壳层：`Layout.vue` + `Default.vue` + `Sidebar.vue` 应替换为 Adwaita 的 `AdwApplicationWindow` / `AdwHeaderBar` / `AdwNavigationSplitView`（桌面）与 `AdwOverlaySplitView`（移动端），统一使用 `HeaderBar` 的侧栏切换与工具按钮模式。
- 导航层：
  - 列表/预览可映射为 `AdwNavigationView`（列表页 push 预览页，返回即 pop），设置页映射为 `AdwPreferencesWindow` + 侧栏/页面导航（当前 hash 子视图可映射为 preferences page 或 `AdwViewStack`）。
  - 工具页可使用 `AdwToolbarView` + `AdwViewSwitcher` / 列表页面。
- 设置页：现有 `SettingsItem`/`ToggleSwitch`/`ExpandDropdown` 等可直接映射到 `AdwPreferencesGroup`、`AdwActionRow`、`AdwSwitchRow`、`AdwComboRow`、`AdwEntryRow`、`AdwSpinRow`；设置导航由 `AdwPreferencesWindow`/侧栏承担。
- 弹层：浮动窗口系统可改为 `AdwDialog`/`AdwMessageDialog` 统一视觉；保留 `state.prompts` 栈语义以兼容现有调用方，但由 Adwaita 风格对话框渲染。
- 视觉层：颜色变量、圆角、阴影、标题栏、列表行高、焦点环、深浅主题分别对照 libadwaita 的 `window`/`view`/`headerbar`/`card`/`row`/`accent` 等样式；图标从 Material Symbols 替换为 Adwaita 图标集（预留 `src/assets/adwaita-icons/` 与 `src/css/libadwaita/`）。
- 现有行为需保持：路由表、守卫、`currentView` 动态分派、快捷键、上传导航拦截、分享模式、权限过滤、i18n、移动端响应式与拖拽上传/选择等。
