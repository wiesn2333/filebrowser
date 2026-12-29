# 第二步：按 GNOME HIG / Libadwaita 组件结构重写设计

## 0. 依据与总体约束
已阅读 `~/repos/gnome-hig` 的核心文档（`docs/00` 设计原则、`01` 视觉基础、`03` 容器、`04` 导航、`05` 控件、`06` 反馈、`09` 控件映射、`10` 配方、`14` Web 前端、`15` Libadwaita 源码数值、`rules/hig-rules.json`）及 `web/` Vue 参考实现。结合本项目是 **Vue Web 应用**，采用如下原则：

1. **结构按 Libadwaita 组件树设计，实现用 Vue 等价组件**：
   - Web 端不能使用真实 GTK 控件，因此建立内部 `Adw*` 组件层（参考 `gnome-hig/web/src/components/`），组件名与结构与 Libadwaita 一一对应：`AdwToolbarView`、`AdwHeaderBar`、`AdwNavigationSplitView`、`AdwOverlaySplitView`、`AdwNavigationView`、`AdwViewStack`/`AdwViewSwitcher`、`AdwPreferencesPage`/`AdwPreferencesGroup`、`AdwActionRow`/`AdwSwitchRow`/`AdwComboRow`/`AdwEntryRow`/`AdwSpinRow`/`AdwExpanderRow`/`AdwButtonRow`、`AdwStatusPage`、`AdwBanner`、`AdwToast`、`AdwDialog`/`AdwAlertDialog`、`GtkSearchBar`、`GtkMenuButton`/`GtkPopoverMenu`、`GtkListView`/`GtkGridView`/`GtkColumnView`、`AdwActionBar`、`AdwClamp`。
   - 不伪造桌面窗口按钮（最小化/最大化/关闭/拖拽区/全局菜单），浏览器标签页或 PWA 下只保留应用自己的 headerbar 控件。
2. **只使用主题化样式**：颜色、字号、圆角、阴影全部来自 Libadwaita 命名 token（`--window-bg-color`、`--view-bg-color`、`--headerbar-bg-color`、`--card-bg-color`、`--accent-*`、`--destructive-*`、`--toast-bg-color` 等），样式类使用 `.suggested-action`、`.destructive-action`、`.flat`、`.pill`、`.boxed-list`、`.card`、`.navigation-sidebar`、`.osd`、`.title-1..4`、`.heading`、`.body`、`.caption`、`.monospace`、`.numeric`。禁止硬编码色值/字体/px 字号。
3. **视觉按源码对齐**：Adwaita Sans 可变字体，Adwaita symbolic 图标（CSS mask + `currentColor`），flat headerbar（高 46–47px），无边框 boxed-list 卡片（12px 圆角 + 三层阴影），按钮 9px 圆角、tinted destructive、`#505053` 胶囊 Toast、18px AlertDialog / 15px Dialog 圆角。
4. **导航与反馈语义**：
   - 层级下钻用 `AdwNavigationView`（返回在左上）；集合→详情、设置分类→子页均按此结构。
   - 反馈：一次性事件用 `AdwToast`（优先 Undo 而非确认），持续状态用 `AdwBanner`，空/错误/无结果用 `AdwStatusPage`，阻塞性确认才用 `AdwAlertDialog`，选项/表单用 `AdwDialog`。
   - 破坏性操作用 toast + Undo；无法撤销才进 `AdwAlertDialog`，取消在前、确认在后，破坏性动作不设 Enter 默认、Esc 取消。
   - 自适应用容器查询/媒体查询对应 `AdwBreakpoint`：窄屏 <600px 折叠 split view、headerbar ViewSwitcher 移到底部 `AdwViewSwitcherBar`、Dialog 变 bottom sheet；保证 360px 宽与 1024×600 桌面可用。
   - 搜索用 `GtkSearchBar`（headerbar 下方滑出，`Ctrl+F` / type-to-search / 搜索按钮触发），结果实时增量，无结果用 `AdwStatusPage`。
   - 可访问性：语义 HTML + 正确 ARIA（`role=switch/tablist/menu/dialog` 等），图标按钮同时有 `aria-label` 与 tooltip，原生 `<dialog>.showModal()` 实现焦点循环/Esc/遮罩关闭并归还焦点。

## 1. 基础组件层（新建，放在 `src/css/libadwaita/` 与 `src/components/adwaita/`）

| 现有组件/概念 | 重写后的 Libadwaita 结构组件 | 说明 |
| --- | --- | --- |
| `Layout.vue` 外壳 | `AdwApplicationWindow`（概念）→ `.app-shell` + `AdwToolbarView` + `AdwToastOverlay` | Web 中不用窗口装饰，仅应用内容 |
| `Default.vue` | `AdwHeaderBar`（start / title / end 三栏） | start=侧栏/返回；title=`AdwWindowTitle`/`AdwViewSwitcher`；end=搜索/次菜单/主菜单 |
| `Sidebar.vue` | `AdwNavigationSplitView`（collapsed 时自动退化为导航栈）+ `AdwNavigationPage` sidebar | 折叠后 sidebar 作为 page 展示 |
| `Prompts.vue` 浮动窗口 | `AdwDialog` 宿主（原生 `<dialog>`）+ `AdwAlertDialog` | 不再手写任务栏拖拽/8 向缩放；保留 `state.prompts` 栈语义做调用兼容 |
| `ContextMenu.vue` / `OverflowMenu` | `GtkPopoverMenu`（`role=menu`） anchored to `GtkMenuButton` | 右键菜单用上下文 popover |
| `Search.vue` | `GtkSearchBar` + `GtkSearchEntry` + 结果 `GtkListView`/`AdwStatusPage` | 作为 ToolbarView 独立 top 条也可 |
| `Toast.vue` | `AdwToastOverlay` + `AdwToast` | 底部居中胶囊，可暂停/关闭/Undo |
| `Notifications.vue` | `AdwToast`（应用内）+ 通知历史 `AdwPreferencesGroup` 列表 | Web Notification 仅用户授权后使用 |
| `StatusBar.vue` | `AdwActionBar`（ToolbarView `[bottom]` 槽） | 选择信息/统计/滑块/编辑器字号 |
| `Shelf.vue` | `AdwToolbarView` 内容顶部的 sticky 工具条（面包屑）+ 列表列头 | 简化滚动隐藏逻辑 |
| `Banner`（更新/PWA/错误/只读） | `AdwBanner` | 放在 headerbar 下、内容顶部 |
| 空/错误/无结果 | `AdwStatusPage`（128px symbolic 图标 + `.title-1` + `.body` + `.pill` 动作） | 替换所有 `message`/`Errors.vue` 内联排版 |
| 设置控件 | `AdwPreferencesGroup` + Row 系列 | 见下文逐页映射 |
| 文件列表项/图标 | `GtkListView`/`GtkGridView` item factory + `AdwActionRow` 风格行 | 保留缩略图/图标逻辑，用 symbolic/文件图标资源 |
| `FloatingActionButton.vue` | 顶部 headerbar 图标按钮、`AdwButtonRow`、`AdwStatusPage` 内 `.pill` 按钮 | 按 HIG 避免常驻 FAB，不再用右下角自定义 FAB 作为主入口 |
| 进度线/Spinner | `GtkProgressBar.osd`（headerbar 底部细条）+ Spinner | <3s 不出 spinner；>30s 用进度条/百分比 |

## 2. 全局外壳重设计

```
AdwToastOverlay
└── AdwToolbarView (app-shell)
    ├── [top] AdwHeaderBar
    │   ├── [start] GtkToggleButton 侧栏 (sidebar-show-symbolic, tooltip "Sidebar")
    │   │           或 GtkButton 返回 (go-previous-symbolic, 仅折叠/子页)
    │   ├── [title] AdwWindowTitle(当前页面标题) / AdwViewSwitcher(仅多等价视图时)
    │   └── [end] GtkToggleButton 搜索 (system-search-symbolic)
    │              GtkMenuButton 次菜单 / 主菜单 (open-menu-symbolic, "Main Menu")
    ├── [top] GtkSearchBar (可折叠，Ctrl+F / 搜索按钮 / type-to-search 展开)
    ├── [top] AdwBanner (更新可用 / PWA 安装 / 只读 / 离线，仅在需要时 reveal)
    ├── content: AdwNavigationSplitView
    │   ├── sidebar: AdwNavigationPage "Sidebar"
    │   │   └── AdwToolbarView
    │   │       ├── [top] AdwHeaderBar (标题/主菜单可置于侧栏列表上方)
    │   │       └── content: AdwSidebar (navigation-sidebar)
    │   │           ├── 用户/账户区 (AdwActionRow / AdwSwitchRow 快捷开关收入菜单或此区)
    │   │           ├── AdwSidebarSection "Places": 来源/自定义链接/工具入口
    │   │           ├── AdwSidebarSection "Browse": 文件树 (GtkTreeList 或折叠 ActionRow)
    │   │           └── 设置模式下: 设置分类 AdwSidebarSection
    │   └── content: AdwNavigationPage
    │       └── AdwNavigationView (Files 内列表→预览/编辑 push；Settings/Tools 内部页)
    │           └── 当前页面 (Listing / Viewer / Settings / Tools)
    ├── [bottom] AdwActionBar / 状态条（列表统计、选择批量动作、编辑器状态/字号）
    └── (可选) AdwOverlaySplitView 作为右侧工具面板: 预览队列/歌词、属性、文件信息
```

关键变化：
- 顶栏 `Default.vue` 从“左侧关闭按钮 + 中间标题 + 右侧图标”改为标准 **HeaderBar 三栏**：`start` 只放侧栏切换或返回；`title` 用 `AdwWindowTitle` 或 `AdwViewSwitcher`；`end` 放搜索、次菜单、主菜单。所有控件都有 tooltip + accessible label。
- `General.vue` + `Links.vue` 合并为 `AdwSidebar` 分区：账户行（`AdwActionRow` 点击进设置/登录；登出为次菜单项或行尾按钮）、快捷开关（单击选择/深色模式/固定侧栏）移入主菜单或偏好设置，不占据侧栏首屏；来源/链接/工具作为 `AdwSidebarSection` + `AdwSidebarItem`（图标+标题+可选 `ProgressBar` 或 suffix 信息图标）；导航模式切换改为 headerbar / sidebar 顶部的 `AdwToggleGroup` 或按钮，文件树用 `GtkTreeList`/折叠 `AdwExpanderRow` 实现。
- 更新横幅/PWA 横幅改 `AdwBanner`（持续状态），不放 sidebar 彩色按钮。
- 提示/更新/错误统一由 `AdwToastOverlay` 与 `AdwStatusPage` 承担；弹层全部改原生 `<dialog>`（`AdwDialog`/`AdwAlertDialog`），不再有可拖拽的浮动任务栏窗口；原有 prompt 的 props/回调接口保留，宿主按 prompt 名称映射到对话框类型。
- 主菜单（`GtkMenuButton`，`open-menu-symbolic`，末尾放 Preferences / Keyboard Shortcuts / Help / About FileBrowser）包含：新建、上传、偏好设置、键盘快捷键、帮助、关于；不出现“关闭/退出”窗口语义项。

## 3. 各页面重设计

### 3.1 登录页（`Login.vue`）

```
AdwApplicationWindow (独立，无 Layout)
└── AdwToolbarView
    ├── [top] AdwHeaderBar (可选：仅品牌标题，无窗口控件)
    └── content: AdwClamp (max 400)
        └── GtkBox vertical (居中)
            ├── AppIcon (128px) + AdwWindowTitle 站点名
            ├── AdwBanner / AdwStatusPage 错误区（登录失败/recaptcha 错误）
            └── AdwPreferencesGroup
                ├── AdwEntryRow "Username"
                ├── AdwPasswordEntryRow "Password"
                ├── AdwEntryRow "Confirm Password"（注册模式，AdwExpanderRow 渐进披露）
                ├── recaptcha 区域（第三方 iframe）
                ├── GtkButton `.pill.suggested-action` "Sign In" / "Create Account"
                └── AdwButtonRow "Create an Account" / "Sign In Instead"（切换模式）
            └── AdwPreferencesGroup "Other Sign-In Options"
                └── AdwButtonRow "Continue with OpenID Connect" (外部跳转)
```

- 去掉 Halloween 装饰/墓碑/猫/骷髅等自定义主题（或降级为可关闭装饰），不硬编码色彩。
- TOTP/强制改密用 `AdwDialog` + `AdwPreferencesGroup`（`AdwEntryRow` 验证码 / `AdwPasswordEntryRow` 新密码）+ headerbar Cancel / Verify `.suggested-action`；Enter 验证码提交、Esc 关闭。
- 提交中按钮变 insensitive + 行内 spinner；错误优先用行内 Banner/字段 `.error`，避免弹 AlertDialog。

### 3.2 文件浏览容器（`Files.vue`）

- 保持为数据加载容器，不再自带可视外壳；`currentView` 决定 `AdwNavigationView` 当前页：
  - 目录 → `AdwNavigationPage "Files"` 内嵌列表视图。
  - 文件 → 由 `AdwNavigationView` push 预览/编辑页（list 页留在栈底，左上返回即 pop）；单文件分享也作为独立 page。
  - 列表加载中用 `AdwStatusPage` 的 loading 变体或内容区 Spinner + `.osd` 细进度条（`AdwToolbarView` top 下方）；顶部进度线改 `GtkProgressBar.osd` 紧贴 headerbar 底部。
- 错误（401/403/404/500/无 source/分享失效）统一用 `AdwStatusPage`（icon、title、description、动作按钮 `.pill`，如 Retry / Back to Files / Sign In），不再显示独立 `/403|/404|/500` 无 Layout 路由时用户迷路；分享密码用 `AdwDialog` + `AdwPasswordEntryRow`。
- 全局快捷键保留 F1/F2/F4/Ctrl+E/Ctrl+F1-F3/Ctrl+, 逻辑，但 F1 改打开 `AdwShortcutsDialog` 风格帮助/快捷键对话框。

### 3.3 文件列表页（`ListingView.vue`）

```
AdwNavigationPage "Files"
└── AdwToolbarView
    ├── [top] AdwHeaderBar (来自全局 headerbar，随选择模式更新)
    │   ├── 普通模式: start=返回(折叠时)/侧栏; title=当前文件夹名 / 面包屑(AdwWindowTitle); end=搜索/视图切换/次菜单(排序/新建/上传)
    │   └── 选择模式: start=取消(×); title="N Selected"; end=更多动作菜单
    ├── [top] 路径与表头条（替代 Shelf）
    │   ├── 面包屑: 横向 Scrollable 的 flat GtkButton/GtkLinkButton 路径段 + 首项 home icon；窄屏折叠为 "…" 菜单
    │   └── 列头（list/compact 模式）: GtkColumnView 表头（name/size/modified/created/kind/duration）带排序箭头，或列表模式下的简洁排序菜单
    └── content: 文件集合视图（同一数据源，可切换）
        ├── list/compact 模式: GtkColumnView 或 GtkListView + AdwActionRow 行
        │   └── 行: [图标/缩略图] 名称 + 元数据；行尾可选操作按钮；支持多选/矩形选择/键盘导航
        ├── normal/icons/gallery 模式: GtkGridView (Gio.ListModel + MultiSelection)
        │   └── item: 缩略图/文件图标 + 文件名标签；网格支持缩放 (gallery-size 映射到 GtkGridView 列宽/子项尺寸)
        ├── 分组: Pinned / Folders / Files 作为独立 ListModel section 或分组标题
        ├── 虚拟滚动: 仅保留渲染层虚拟化实现，语义上对应 ListView/GridView 的 lazy item factory
        └── 空状态: AdwStatusPage (icon folder-symbolic, title "This Folder Is Empty", description + "Upload…" / "New Folder…" `.pill` 按钮)
```

- 选择模式按 HIG 规范：仅当可对选中项做 ≥3 种动作时进入；headerbar 显示取消 + 数量，底部 `AdwActionBar` 放批量动作（Move/Copy/Delete/Share/Download/Archive）。原有右键菜单/键盘等价操作保留。
- 拖拽上传/移动：使用 `GtkDropTarget` 类比的全屏 overlay `AdwStatusPage`（`cloud-upload-symbolic` + “Drop Files to Upload”），内部拖拽语义保留；内部移动通过 Breadcrumb 行的 drop target。
- 右键/长按上下文菜单用 `GtkPopoverMenu`，`ContextMenu.vue` 的条目逻辑不改，只换呈现。
- `Breadcrumbs.vue` 改为可横向滚动的 flat 按钮路径条；右键面包屑仍弹出 popover 菜单；面包屑可作为拖放目标。
- `ListingHeader.vue` 的排序表头由 `GtkColumnView`（列模式）或次菜单里的排序 radio 项承担；状态栏统计迁移到 `AdwActionBar`。
- 状态栏与缩放：底部 `AdwActionBar` 左侧显示 `N folders | M files (size)` 或选中信息，右侧 `GtkScale` 调整 gallery size（图标模式下）或编辑器字号；App 状态栏不再覆盖内容，而作为 `AdwToolbarView [bottom]`。

### 3.4 预览与查看器（`Preview.vue` 及子查看器）

统一外壳：

```
AdwNavigationPage "Preview"
└── AdwToolbarView
    ├── [top] AdwHeaderBar
    │   ├── [start] 返回 (go-previous-symbolic)；折叠时自动
    │   ├── [title] AdwWindowTitle(文件名)
    │   └── [end] 文件切换上一项/下一项 (go-previous/next-symbolic)、次菜单 (下载/信息/分享/幻灯片/重命名/删除)
    ├── content: 预览内容区
    └── [bottom] (如适用) AdwActionBar (媒体进度/音量/字幕等)
```

逐类内容：
- **图片**：`GtkPicture`/`AdwBin` 居中内容 + 手势；翻页/缩放/关闭用覆盖控件 `.osd` `GtkOverlay` 浮动工具条（左右 `.circular.osd` 按钮、顶部信息 `.osd` 标签）；幻灯片入口放 headerbar 次菜单或 `.pill` 按钮（不再用 FAB）。
- **PDF**：iframe/PDF 渲染器放 `GtkScrolledWindow` 内容；工具栏（页码/缩放/下载）用 `.osd` 浮动条或 headerbar 下拉；移动端回退用 `AdwStatusPage`（description 提示 + 下载 `.pill` 按钮）。
- **音视频 `plyrViewer.vue`**：
  - 播放器本体自定义为 `GtkOverlay` 上的视频/音频内容 + 底部 `.osd` 播放控制条。
  - 音频：左侧专辑封面/元数据区用 `AdwClamp`/居中 `GtkBox`；右侧队列/歌词用 **`AdwOverlaySplitView`**（`sidebar-position: end`，窄屏折叠为 overlay，F9 可切换），内部 `GtkStack` + `AdwViewSwitcher` 在 Queue / Lyrics 间切换；移动端用底部 `AdwBottomSheet` 或 `AdwDialog` 显示歌词/队列。
  - 转码提示/会话列表用 `AdwDialog` + `AdwPreferencesGroup` + `AdwActionRow`（会话文件名/来源） + 取消/开始转码按钮（suggested）。
- **未知/无预览**：`AdwStatusPage`（icon `image-missing-symbolic`，description “No preview available”，主操作 `.pill.suggested-action` Download；无权限时 description 说明）。
- **幻灯片 `Slideshow.vue`**：独立全屏 `AdwWindow`（概念）/全屏 route，`GtkOverlay` 内容 + `.osd` 顶部/底部浮动工具条（退出、上一张/下一张、播放/暂停、全屏、页码、文件名），设置项 `SlideshowOptions` 改 `AdwDialog` 里的 `AdwPreferencesGroup`/`AdwSwitchRow`/`AdwComboRow`/`AdwSpinRow`。
- **编辑器 `Editor.vue`**：
  - `AdwNavigationPage "Editor"` → `AdwToolbarView` [top] `AdwHeaderBar`（返回、文件名、保存 `.suggested-action` 或 headerbar 图标；次菜单：搜索/替换/编辑器设置/模式）；[bottom] `AdwActionBar` 显示字数/字符/行数 + 字号 `GtkSpinButton`（或 `AdwSpinRow` 在设置中），替代临时滑块。
  - Markdown 分栏用 **`AdwOverlaySplitView`**（左侧编辑器、右侧预览，可拖拽分隔），或 `AdwNavigationSplitView` 同语义；窄屏切换为 `AdwViewSwitcher`（Editor / Preview）两页 `AdwViewStack`。
  - 未保存退出用 `AdwAlertDialog`（Discard 为 destructive，Cancel 在前，Save 为 suggested；初始焦点在 Cancel）；保存失败用 `AdwToast`/错误 Banner。
  - `EditorToolbar.vue` 的按钮合并进 headerbar/次菜单，不再做第二层应用工具栏。
- **MarkdownViewer.vue**：纯 `GtkScrolledWindow` + `AdwClamp`（最大宽度 800–900 适合阅读）文档内容（`.document` 样式）；HTML 仍是 sandbox iframe；分栏切换用 headerbar 按钮或 `AdwViewSwitcher`（Markdown / Preview）。
- **EpubViewer.vue**：`AdwToolbarView` headerbar（目录/主题/字号菜单）+ `GtkScrolledWindow`/epub 内容区 + 底部 `.osd`/`AdwActionBar` 上一页/下一页；目录可用 `AdwDialog` + `GtkListView`/`AdwActionRow`。
- **DocViewer.vue**：`GtkScrolledWindow` + `AdwClamp` 内文档页卡片（`.card` 白纸）；加载/错误用 `AdwStatusPage`/Spinner。
- **ThreeJs.vue**：`GtkOverlay` 3D 画布；左下/右上 `.osd` 工具按钮打开 `ThreeJSControls` `AdwDialog`（`AdwPreferencesGroup` 放相机/光照/动画等开关和下拉）；加载错误用 `AdwStatusPage`。
- **OnlyOfficeEditor.vue / WopiEditor.vue**：`AdwToolbarView` + headerbar（标题、返回/关闭、重载/全屏）；内容为编辑器 iframe；加载失败用 `AdwStatusPage`（Retry `.pill`）；关闭确认用 `AdwAlertDialog`（若可能丢未保存内容）。

### 3.5 设置页（`Settings.vue` 及 `views/settings/*`）

整体由“设置侧栏 + 卡片表单”改为标准偏好设置结构（桌面用分栏，窄屏折叠）：

```
AdwNavigationSplitView (设置模式)
├── sidebar: AdwNavigationPage "Settings"
│   └── AdwSidebar (navigation-sidebar)
│       ├── AdwSidebarSection "Personal"
│       │   └── AdwSidebarItem: Profile / File Loading / Notifications
│       ├── AdwSidebarSection "Sharing & Access"
│       │   ├── AdwSidebarItem: Shares
│       │   └── AdwSidebarItem (可展开): Users → Users / Access / Groups
│       ├── AdwSidebarSection "Administration"
│       │   ├── AdwSidebarItem: API Keys
│       │   ├── AdwSidebarItem: Media
│       │   └── AdwSidebarItem: System
│       └── 按权限过滤（沿用 shouldShow/权限）
└── content: AdwNavigationPage (title=当前设置页)
    └── AdwPreferencesPage (AdwClamp max 600，padding 24px 12px)
        └── AdwPreferencesGroup × N
            └── Row 组件（见下）
```

- 导航项对应现有 hash 视图（`#profile-main`、`#profile-listingOptions`…、`#users-main`、`#users-access`、`#users-groups`、`#shares-main`、`#media-main` 等）；路由与 hash 行为保留，但由 `AdwSidebar` 激活态与 `AdwNavigationView` 页面切换表达。高级模式开启后 `profile` 拆分为多个 `AdwPreferencesPage`/Group，不再单页塞满。
- 所有标题/说明用 `AdwPreferencesGroup title/description`；不再用 `card-title`/`card-content` 手写卡片。
- 各设置页结构：
  - **Profile**：`AdwPreferencesGroup` 按 section 分组（Listing Options、Thumbnail Options、Sidebar Options、Search Options、File Viewer Options、Theme & Language、Account Options）。行类型映射：
    - 布尔 → `AdwSwitchRow`（整行开关，title + subtitle）
    - 枚举/下拉 → `AdwComboRow`（当前值 + 箭头 + listbox popover）
    - 数值范围且需精确 → `AdwSpinRow` 或 `AdwActionRow` 后缀 `GtkSpinButton`；大致调节用 `GtkScale`（配 `.numeric` 值）
    - 文本/扩展名 → `AdwEntryRow`（与列表编辑结合）
    - 主题色 → 调色板单选组（原生 radio + `role=radiogroup`）或 `AdwComboRow` + 强调色 swatch（9 色预设）
    - 点击进入子页/弹窗 → `AdwActionRow`（末尾 `go-next-symbolic`）或 `AdwButtonRow`
    - 默认视图模式 → `AdwComboRow`/分栏单选；缩略图网格选项用 `AdwExpanderRow`
    - 账号相关 → `AdwButtonRow`（Change Password、Setup TOTP、Passkeys、Log Out 等）
  - **File Loading**：`AdwPreferencesGroup` + `AdwSpinRow`（并发上传数、分块大小、超时）+ `AdwSwitchRow`（清空/保留时间）；改动即时保存，移除底部 Save 按钮或保留轻量 `.suggested-action` 仅在有显式提交语义时。
  - **Notifications**：`AdwSwitchRow`（应用通知）+ 历史通知 `AdwPreferencesGroup` 内的 `AdwActionRow` 列表（标题/正文/时间 + 可选行尾动作），清空历史用 headerbar 次菜单或 `AdwButtonRow.destructive-action`（带确认 `AdwAlertDialog`）。
  - **Shares**：headerbar start `+`（新建分享，图标按钮）替代 FAB；主体 `GtkColumnView`（列：Hash/Path/Expiration/Downloads/Username/Status/编辑/删除/复制）或窄屏 `GtkListView` + `AdwActionRow` 自适应；`AdwActionRow` 仅图标按钮需 tooltip；管理员“分享默认值”放顶部 `AdwActionRow` 或 headerbar 次菜单；空状态 `AdwStatusPage`（“No Shares” + 新建按钮）。
  - **API Keys**：headerbar `+` 新建；`GtkColumnView`（Name/Created/Expires/Permissions/Actions）或 `AdwActionRow` 列表；权限详情用 `AdwDialog` + `AdwPreferencesGroup` 只读 `.property` 行（`AdwActionRow.property`）；TOTP/复制用行尾图标按钮 + toast 反馈。
  - **Users**：headerbar `+` 新建（管理员）；顶部管理员入口用 `AdwPreferencesGroup` 内 `AdwActionRow`（User Defaults / Sidebar Link Defaults / Tool Access Defaults / Activity）作为可进入子页的行，替代 SettingsButton 卡片；用户表格 `GtkColumnView` 或窄屏列表；每行编辑按钮→ `AdwDialog`（UserEdit，见弹层映射）。用户详情子路由 `/settings/users/:id` 可映射为 push 的 `AdwNavigationPage`（若确实需要独立页面）或继续弹层。
  - **Access**（users 子页）：headerbar 标题 + 来源 `AdwComboRow`（多来源时）；`AdwExpanderRow`“Source Access Defaults”展开显示 `AdwSwitchRow`/权限行（`SourceFilePermissions` 从自定义网格改 boxed list 行 + 开关）；规则表格 `GtkColumnView`/`AdwActionRow` 列表；新建规则 headerbar `+`；编辑规则用 `AdwDialog`。
  - **Groups**：headerbar `+` 新建组；`GtkColumnView`/列表（Group/Members/Edit/Delete）；新建/编辑用 `AdwDialog`（`AdwEntryRow` 名称 + 成员选择列表/`AdwActionRow`）。
  - **Media**（管理员）：`AdwPreferencesGroup “Playback”`（`AdwComboRow` Accel Device、`AdwSwitchRow` Always Use FFmpeg、Debug、`AdwActionRow` Conversion Formats→Dialog）；`AdwPreferencesGroup “Transcoding”`（`AdwSwitchRow` Enable Transcoding、`AdwActionRow` Transcode Settings→Dialog）；`AdwPreferencesGroup “Maintenance”`（Shadow Regressions→Dialog）。配置锁定项显示 subtitle/工具提示说明，禁用控件 insensitive（不用点击后报错）。
  - **System**（管理员）：`AdwPreferencesGroup` 内 `AdwSwitchRow`（Update Notifications、Analytics）、`AdwActionRow`（Analytics View、Config Viewer）、`AdwSwitchRow`（Always Use OnlyOffice）、失败重试 `AdwActionRow`。
  - **Global.vue**：不再作为死页面；若保留则并入 System 或删除导航注册，空提示用 `AdwStatusPage`。
- 保存反馈：成功 `AdwToast`；失败 `AdwBanner`/字段 `.error` + 保持原值；即时设置无需保存按钮的行为保留。

### 3.6 工具页（`Tools.vue` + `views/tools/*`）

- 工具首页：
  - `AdwNavigationPage "Tools"` → headerbar 标题 “Tools” + 搜索（可选过滤工具）；内容 `AdwPreferencesPage`（`AdwClamp` 最大 720）内 `AdwPreferencesGroup “Tools”`，每个工具用 `AdwActionRow`（icon、title、subtitle=description、末尾 `go-next-symbolic`）或 `AdwButtonRow`；空/无权限用 `AdwStatusPage`。不再用大卡列表项 + 自定义图标背景。
- 工具子页：通过 `AdwNavigationView` push（`/tools/:toolName` 仍保留路由），headerbar 自动出现返回按钮；标题为工具名，次菜单放该工具动作。各工具：
  - **SizeViewer**：`AdwNavigationPage` → `AdwToolbarView` headerbar（title “Size Analyzer”，start 返回）。内容 `AdwPreferencesPage`：`AdwPreferencesGroup “Search”`（`AdwActionRow` 路径选择→ `PathPicker` Dialog；`AdwSpinRow` Larger Than；`AdwSwitchRow` Include Folders；`AdwButtonRow` Analyze `.suggested-action` 或 headerbar 动作）；`AdwPreferencesGroup “Results”` 顶部统计（`AdwActionRow.property` 行：Total Files / Total Size / 完整性 warning `AdwBanner`），主体 treemap 自定义绘制放在 `.card` 内；点击项详情放右侧 `AdwOverlaySplitView` 或 `AdwDialog`（属性 `.property` 行 + 打开/信息动作）。
  - **DuplicateFinder**：配置 group（路径、Min Size spin、Find Duplicates 按钮）；结果区 `GtkListView`（虚拟化保留）按组显示 `AdwExpanderRow` 或分组列表（组头 + 文件 `AdwActionRow`，含删除/定位）；选中进入选择模式：headerbar 取消/数量 + 底部 `AdwActionBar`（Delete/Keep/Open），删除确认用 `AdwAlertDialog`（destructive）；完整性提示用 `AdwBanner`；空结果 `AdwStatusPage`。
  - **AdvancedSearch**：独立页面 `AdwNavigationPage "Advanced Search"`（对应现有左上角关闭按钮→headerbar start 返回）；headerbar 次菜单/搜索栏放搜索词；内容 `AdwToolbarView` + `GtkSearchBar` / 搜索词 `AdwEntryRow`（多词用 `AdwExpanderRow` 或重复 EntryRow + 添加按钮行）、`AdwPreferencesGroup “Scope”`（`AdwComboRow` 来源多选、`AdwActionRow` 路径选择）、`SearchFilters` 展开为 `AdwExpanderRow “Search Options”`（开关/条目/范围）；结果视图 `AdwViewSwitcher`（List / Table）或直接 `GtkListView`/`GtkColumnView`；结果选择→ `AdwActionBar` 批量动作；无结果 `AdwStatusPage`。
  - **MaterialIconPicker**：`AdwToolbarView` headerbar（标题 + 外链按钮）；`GtkSearchBar` + `GtkSearchEntry`；`GtkGridView` 图标集合（每项 icon + caption 名称，点击复制→ `AdwToast` 反馈）；无结果 `AdwStatusPage`（icon `system-search-symbolic` + “No Icons Found”）。移除自定义 search-box/卡片网格样式。
  - **FileWatcher**：headerbar title 文件名 + 播放/暂停 toggle 图标按钮（tooltip）；`AdwPreferencesGroup “Options”`（路径 ActionRow、`AdwComboRow` Interval、`AdwSpinRow` Lines）；输出区 `GtkScrolledWindow` + `.card` + `.monospace` 文本行（空状态 `AdwStatusPage.compact` 或 `.dim-label` 提示），顶部延迟/最后修改/更新时间用 `AdwActionRow.property` 两列布局；不再自制终端 header 卡片。
  - **ActivityViewer**：headerbar 标题 + 刷新/导出动作；顶部配置 `AdwPreferencesGroup`（或 toolbar 下折叠 `AdwExpanderRow “Filters”`）：Scope/Time Range/User/View Type 用 `AdwComboRow`，Custom Range 用两个日期输入行，Event Types 多选用 popover listbox，Interval/Split By `AdwComboRow`，Path Filter 用路径 ActionRow；内容 `AdwViewSwitcher`（Table / Chart）驱动 `AdwViewStack`：表格 `GtkColumnView`/虚拟 `GtkListView`，图表用 Chart.js 放 `.card` 内；事件详情/诊断用 `AdwDialog`（`AdwPreferencesGroup.property` 行）+ 关闭按钮；加载用 Spinner/进度条。
- 权限/不存在态：`AdwStatusPage`（icon `dialog-warning-symbolic`/`system-search-symbolic`，title “Access Denied”/“Tool Not Found”，description + Back `.pill` 按钮），不再把 Errors 组件拼在自定义布局里。

### 3.7 错误页与全局状态

- `/403` `/404` `/500` 独立页：`AdwApplicationWindow`（或 Layout 内 `AdwStatusPage` 全屏）+ `AdwHeaderBar`（可选返回）+ `AdwStatusPage`（symbolic 图标、title、description、`.pill` 主操作如 Go Back / Sign In / Retry）。
- 内联错误（Files/Settings/Tools）：不渲染整页错误，改为内容区 `AdwStatusPage` 或 `AdwBanner`（非阻塞状态）；`Errors.vue` 只保留错误码到 icon/title/description 的映射数据，供 `AdwStatusPage` 使用。

## 4. 弹层与交互组件重设计（`components/prompts/*` 等）

统一原则：不再手写 `floating-window` 任务栏；用 `AdwDialog`（原生 `<dialog>`）或 `AdwAlertDialog`。`Prompts.vue` 保留 `state.prompts` 栈、props/confirm/discard/cancel 回调与 `Esc`/Enter 语义，但渲染为：

```
AdwDialog (native <dialog>, modal)
├── AdwToolbarView
│   ├── [top] AdwHeaderBar
│   │   ├── [start] GtkButton Cancel / Close (flat)
│   │   ├── title: AdwWindowTitle(prompt title)
│   │   └── [end] 主操作 GtkButton `.suggested-action`（或 destructive 时 `.destructive-action`）
│   └── content: AdwPreferencesPage / AdwClamp / GtkBox
│       └── AdwPreferencesGroup + Row 表单项 / 列表 / 自定义内容
└── 原生 dialog 语义：showModal、焦点陷阱、Esc 取消、遮罩点击取消、关闭后焦点归还
```

按类别映射现有 prompts：
- **Alert / 确认类** → `AdwAlertDialog`（标题 `.title-2` 居中、正文 `.body`、取消在前、确认在后；破坏性用 tinted `.destructive-action`，不设 Enter 默认、Esc 取消）：
  - `Delete.vue`（批量删除优先改为 toast + Undo 时可不弹；不可恢复/目录删除才 Alert）
  - `Replace.vue`、`ReplaceRename.vue`、`SaveBeforeExit.vue`、`CloseWithActiveUploads.vue`、`CopyPasteConfirm.vue`、`Unarchive.vue`（若会覆盖）、`Quota` 超限提示、`RequirePasswordChange` 的阻止提示。
- **简单输入 / 凭据类** → `AdwDialog` + `AdwPreferencesGroup`；
  - `Rename.vue`、`NewDir.vue`、`NewFile.vue`、`NewFileTemplate.vue`：`AdwEntryRow`（重命名/名称）+ 可选模式行；主按钮 `.suggested-action`；空值禁用按钮（insensitive）。
  - `Password.vue`、`Totp.vue`、`RequirePasswordChange.vue`：`AdwPasswordEntryRow` / `AdwEntryRow`（OTP）+ 错误行内 `.error` + 说明文字。
  - `Generic.vue`：`AdwAlertDialog` 或小 `AdwDialog`。
- **文件操作 / 选择类**：
  - `MoveCopy.vue`：headerbar 标题 Move/Copy + 目标路径 `AdwActionRow`；内容用 `AdwNavigationView` 或内嵌 `PathPicker` 列表（`GtkListView`/`AdwActionRow` 文件夹行），底部 `AdwActionBar` 或 headerbar 主操作；冲突时替换/重命名走 Alert。
  - `PathPicker.vue` / `FileListing.vue` / `EntityPicker.vue` / `SharePicker.vue`：改为 `AdwDialog`（大尺寸、可滚动）内含 `AdwToolbarView` 顶部路径栏 + `GtkListView` 文件夹/文件/实体行（icon+title+subtitle+选择态）；搜索用 `GtkSearchBar`；底部取消/选择按钮。
  - `Upload.vue`：放入 `AdwDialog`（headerbar Cancel + Upload `.suggested-action`）+ `GtkListView`/`AdwActionRow` 队列（文件名、大小、`GtkProgressBar` 进度、状态图标、取消按钮）+ `AdwBanner`（配额/错误）+ 总进度条；拖放目标仍在主列表，不强制弹窗。
  - `Archive.vue` / `Unarchive.vue` / `Download.vue`：`AdwDialog` + `AdwEntryRow`（归档名/格式 `AdwComboRow`）或 `AdwPreferencesGroup` 选项 + 进度条/取消。
  - `IconPicker.vue`：`AdwDialog` + `GtkSearchBar` + `GtkGridView` 图标网格，点击选择；无结果 `AdwStatusPage.compact`。
- **分享 / 信息类**：
  - `Share.vue` / `ShareInfo.vue`：`AdwDialog` + headerbar（Cancel/Save）+ `AdwPreferencesGroup`（`AdwSwitchRow` 权限、`AdwEntryRow` 过期/配额、`AdwPasswordEntryRow` 密码、`AdwComboRow` 分享类型/主题/视图模式）+ 复制链接 `AdwButtonRow` + QR 区域（保留 qrcode.vue，放在 `.card` 内）。
  - `Info.vue`：`AdwDialog` + `AdwPreferencesGroup` 只读 `.property` 行（Name/Path/Size/Modified/Created/Type 等，值 `subtitle-selectable`），复制路径行尾按钮。
  - `Help.vue`：`AdwShortcutsDialog` 风格（`AdwDialog` + 分组 heading + boxed list 快捷键行 + keycap），或链接到外部帮助；保留 F1 打开。
  - `ShareInfo.vue`（侧栏分享卡片）/ `ShareInfo` prompt：卡片内容改 `AdwPreferencesGroup` 属性行 + 按钮行。
- **编辑器 / 设置类大弹层**（`SidebarLinks.vue`、`SidebarLinksEditor`、`UserEdit.vue`、`UserEditPreferences.vue`、`UserEditTools.vue`、`UserEditSidebarLinks.vue`、`GroupEdit.vue`、`Access.vue`、`UserDefaults.vue`、`ShareDefaults.vue`、`SidebarLinkDefaults.vue`、`ToolAccessDefaults.vue`、`EditorSettings.vue`、`DefaultViewPrefs.vue`、`MediaConversionFormats.vue`、`MediaTranscodeSettings.vue`、`ConfigViewer.vue`、`YamlEditorPanel.vue`、`ShadowRegressions.vue`、`AnalyticsDiagnostic.vue`、`OfficeDebug.vue`、`ThreeJSControls.vue`、`VisualizerSettings.vue`、`PlaybackQueue.vue`、`SlideshowOptions.vue`）：
  - 统一 `AdwDialog`（`width/height` 大尺寸、内部可滚动）+ `AdwToolbarView` headerbar（标题、Cancel、Save/Apply `.suggested-action`）；
  - 内容使用 `AdwPreferencesPage`/`AdwPreferencesGroup` + Row：开关→`AdwSwitchRow`，下拉→`AdwComboRow`，数值→`AdwSpinRow`/`AdwEntryRow`，列表编辑→`GtkListView` + `AdwActionRow` + 行尾删除按钮 + 末尾 `AdwButtonRow “Add …”`（可重排时行首 drag-handle + 行尾菜单 Move Up/Move Down/Remove，保证键盘可操作）；
  - YAML/JSON 编辑用 `.monospace` 的 `AdwEntryRow`/多行文本区或保留 Ace 编辑器但外包 `AdwDialog` + headerbar 工具栏；配置只读查看用 `GtkScrolledWindow` + `.card.monospace`；
  - `PlaybackQueue.vue` 更适合作为音视频查看器的右侧 `AdwOverlaySplitView` 面板（F9），窄屏用 `AdwDialog`/底部 sheet；
  - `ActivityEventDetails` / `AnalyticsDiagnostic`：`AdwDialog` + `AdwPreferencesGroup.property` 行 + 可展开原始数据（`AdwExpanderRow` + `.monospace`）。
- **上下文菜单 / 溢出菜单**：
  - `ContextMenu.vue` 作为 `GtkPopoverMenu` 的菜单模型渲染：分组、最多 12 项、无嵌套；菜单项带 symbolic 图标与快捷键提示；checkbox/radio 项用于排序/视图模式；危险项（删除）放底部组。
  - `OverflowMenu` 合并进 headerbar 的 `GtkMenuButton` 次菜单；列表空白处右键只显示创建类操作（保留 `createOnly` 逻辑）；移动端长按触发同一菜单。
  - 菜单项禁用用 `disabled`/`insensitive`，不点击报错。
- **其他覆盖层**：
  - `PopupPreview.vue`：改为 `AdwOverlaySplitView` 右侧工具面板或 `AdwDialog`（大图/文件信息），不再任意浮动预览层。
  - `nextPrevious.vue`：列表/预览翻页按钮并入 headerbar/`GtkOverlay` `.osd` 工具条，键盘快捷键保留。
  - `Tooltip.vue`：统一用 CSS/ARIA tooltip，样式对齐 `GtkTooltip`（圆角 9px、半透明深底、白字、细边框），不自定义手绘气泡。
  - `LoadingSpinner`/`ProgressBar`：改为 Libadwaita spinner/`GtkProgressBar` 样式；上传/长任务用 `.osd` 细条或 `AdwDialog` 内进度条 + 描述文字。

## 5. 现有组件到 Libadwaita 结构总映射

| 现有实现 | 重写目标 |
| --- | --- |
| `Default.vue` header + `title.topTitle` | `AdwHeaderBar` + `AdwWindowTitle`/`AdwViewSwitcher` |
| `Sidebar.vue` + `General.vue` + `Links.vue` | `AdwNavigationSplitView.sidebar` + `AdwSidebar`（sections/items）+ `AdwNavigationPage` |
| `Shelf.vue` + `Breadcrumbs.vue` + `ListingHeader.vue` | `AdwToolbarView` top 子条（路径 flat 按钮条 + `GtkColumnView` 列头） |
| `ListingView.vue` + `ListingItem.vue` | `GtkListView`/`GtkGridView`（或 `GtkColumnView`）+ item factory + `AdwActionRow` 语义 |
| `StatusBar.vue` | `AdwActionBar`（ToolbarView bottom） |
| `Prompts.vue` | `AdwDialog`/`AdwAlertDialog` 宿主（原生 dialog） |
| `ContextMenu.vue` / 溢出菜单 | `GtkPopoverMenu` + `GtkMenuButton` |
| `Search.vue` | `GtkSearchBar` + `GtkSearchEntry` + 结果列表 |
| `Toast.vue` / `Notifications.vue` | `AdwToastOverlay` + `AdwToast`；通知历史 `AdwPreferencesGroup` |
| `Errors.vue` / 空状态 | `AdwStatusPage` |
| `Settings.vue` + `views/settings/*` | `AdwPreferencesPage` + `AdwPreferencesGroup` + Row 组件 |
| `Tools.vue` 列表卡片 | `AdwPreferencesGroup` + `AdwActionRow`（icon/subtitle/go-next） |
| 工具页自定义卡片/输入框 | `AdwPreferencesGroup` + `AdwActionRow`/`AdwEntryRow`/`AdwSpinRow`/`AdwComboRow`/`AdwSwitchRow`/`AdwExpanderRow` |
| `FloatingActionButton.vue` | headerbar 图标按钮 / `AdwButtonRow` / StatusPage `.pill` |
| `SettingsItem/Button/ToggleSwitch/ExpandDropdown/Table/SlidingTabs` | 替换为 `AdwActionRow`/`AdwButtonRow`/`AdwSwitchRow`/`AdwComboRow`/`GtkColumnView`/`AdwViewSwitcher` 或内部 Adw 对应组件 |
| 编辑器/预览自定义工具栏 | headerbar + 次菜单 + `.osd` 覆盖工具条 + 底部 `AdwActionBar` |
| Material Symbols 图标 | Adwaita symbolic SVG（`src/assets/adwaita-icons/`，CSS mask + currentColor） |
| `css/_variables.css` 的 `--primaryColor` 等 | Libadwaita token 集（`src/css/libadwaita/tokens.css` + `components.css`） |

## 6. 自适应与断点设计

| 断点（容器查询宽度） | 行为 |
| --- | --- |
| `> 900px` 桌面 | 侧栏常显；列表/详情可并排或 push；工具结果/预览属性可用右侧 `AdwOverlaySplitView` |
| `≤ 700px` 平板/窄窗 | 侧栏折叠为 `AdwNavigationView` 根页（`show-content=false`）；headerbar 出现返回按钮；设置页 sidebar 变 page；Dialog 宽度收到 90vw |
| `≤ 600px` 移动 | headerbar ViewSwitcher 移到底部 `AdwViewSwitcherBar`；偏好设置切换器移到底部；表格改 `GtkListView` 行式列表；`AdwOverlaySplitView` 折叠为 overlay；编辑器分栏切换为 ViewSwitcher 分页 |
| `≤ 540px` 手机 | `AdwDialog` 变 bottom sheet（顶部圆角、`max-height: 88dvh`，底部 `safe-area-inset-bottom`）；列表行高/触控目标增大；面包屑截断为 `…`；`GtkSearchBar` 占满宽度 |
| 最小宽度 360px | 无横向滚动；headerbar 仅保留最关键 2–3 个控件，其余进主/次菜单；长文本换行/省略；图片/视频内容自适应 |

- 使用 `prefers-reduced-motion` 关闭动画，`prefers-contrast: more` 增强边框/焦点环，`prefers-color-scheme` + `data-theme` 支持 Light/Dark/System，`data-accent` 支持 9 色强调色，并尊重现有用户 `themeColor`/深色模式设置。
- 容器查询用于组件级自适应（列表项、设置行、工具卡片），而非仅视口媒体查询。
- 键盘：保留现有目录快捷键（F1/F2/F4/Ctrl+E/Ctrl+F1-F3/Ctrl+,/Esc/Ctrl+B），补齐标准导航（Alt+← 返回、Alt+↑ 父目录、Ctrl+L 路径输入、Ctrl+F 搜索、F9 工具面板、Ctrl+? 快捷键帮助）；不占用浏览器保留键（Ctrl+W/T/N/L、Ctrl+Tab、Alt+Tab、F11 等），交互逻辑中现有 `Ctrl+W` 等需按 Web 规范移除或重新映射。

## 7. 迁移落地顺序建议（仅设计规划，不在本步改代码）

1. **Token + 基础组件层**：在 `src/css/libadwaita/` 建 tokens/base/components 样式；在 `src/components/adwaita/` 建 ToolbarView、HeaderBar、NavigationSplitView、OverlaySplitView、NavigationView、ViewSwitcher、PreferencesPage/Group + Row 系列、BoxedList、StatusPage、Banner、ToastOverlay、Dialog、AlertDialog、SearchBar、MenuButton/PopoverMenu、ActionBar、Clamp、Spinner/ProgressBar；接入 Adwaita Sans 字体与 symbolic 图标。
2. **全局外壳**：用 `AdwToolbarView + AdwHeaderBar + AdwNavigationSplitView + AdwSidebar` 重写 `Layout.vue`/`Default.vue`/`Sidebar.vue`，把 `Prompts.vue` 切到原生 dialog 宿主，接入 ToastOverlay、Banner、SearchBar。
3. **核心文件浏览**：`Files.vue` 保持数据逻辑不变，`ListingView` 改 List/Grid/ColumnView + 选择模式 ActionBar + StatusPage 空态 + Popover 菜单；`Shelf` 面包屑/列头改 ToolbarView 子条。
4. **预览与编辑器**：各 viewer 套入统一 NavigationPage/ToolbarView 外壳，媒体控制/分栏/属性面板改用 `.osd`/OverlaySplitView/ActionBar。
5. **设置与工具**：按第 3.5/3.6 节将页面改为 PreferencesPage + Row 和 ColumnView/ListView，移除卡片/FAB 写法。
6. **弹层迁移**：按第 4 节逐批将 `prompts/*` 从 floating-window 改为 AdwDialog/AlertDialog，同时保持 `state.prompts` 与所有回调行为兼容。
7. **回归验证**：按 `docs/14 §8` 与 `docs/11` 检查主题（浅/深/高对比/强调色）、360px 窄屏、键盘与屏幕阅读器、焦点归还、i18n 文案、现有路由/守卫/权限/分享/上传/拖拽行为。
