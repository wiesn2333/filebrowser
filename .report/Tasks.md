# 任务：把前端重写为 Gnome/LibAdwaita 系软件风格

# 第一步：分析各个页面布局功能、各部分功能，页面路由和跳转逻辑 分析结果写在下面

[Report_1](./Report_1.md)

# 第二步：阅读 ~/repos/gnome-hig 并应用设计原理, 尝试把各个页面布局或子组件重新设计成只使用 Libadwaita 组件的结构，表述出来

[Report_2](./Report_2.md)

# 第三步：创建原型为`/frontent`，把原有 `/frontend` 命名为 `/frontend_old`
- 仅实现最小可交互界面，不实现具体可用功能
- 开发工具：bun，vue

# 第四步：完成基础架构与核心文件浏览功能

[Report_4](./Report_4.md)

# 第五步：推进到可部署使用状态

[Report_5](./Report_5.md)

# 第六步：完善所有功能与 i18n（除全局能力、预览与编辑）

[Report_6](./Report_6.md)

## 第六步补充
- 剩余设置功能（Quota 管理页、Access 路径迁移、Share 自定义 hash、TOTP/Passkey 管理、Shadow Regressions、Analytics Preview）已完成。
- 主要非英语 locale（zh-tw/de/fr/es/ja）的 `ui` 文案已补真实翻译。
- 详细记录见 [Report_6](./Report_6.md) 第 9 节。

## 第六步补充 2
- 剩余 21 个 locale 的 `ui` 文案已全部真实翻译并校验 key 一致。
- 侧栏自定义链接编辑、导航文件树模式、5 种文件视图模式已实现并验证。
- 详细记录见 [Report_6](./Report_6.md) 第 10 节。

## 第六步补充 3
- 新建文件、分块上传/暂停续传/取消/冲突处理/上传队列、快速搜索过滤已实现。
- 侧栏链接拖拽排序与图标选择器已实现。
- 界面细节反馈修复；新增 6 个 i18n key 已翻译并同步全部 28 个 locale。
- 详细记录见 [Report_6](./Report_6.md) 第 11 节。

## 第六步补充 4
- 按界面反馈修复 Tools 副标题、New File 对话框文案、Preview Details/OSD/Toast 布局与图标语义等。
- 新增 1 个 i18n key 已翻译全部 28 locale；详细见 [Report_6](./Report_6.md) 第 12 节。

## 第六步补充 5
- 修复界面反馈：输入框关闭拼写检查、设置分类重组、移除视图更新 Toast、排序菜单标题、新建文件夹对话框、网格长按菜单/隐藏操作按钮、Shortcuts 快捷键、About 应用图标、Settings/对话框 HeaderBar 背景与滚动阴影。
- Profile 中的 singleClick / quickDownload / deleteWithoutConfirming / deleteAfterArchive / showCopyPath / showTypeColumn / showCreationDateColumn 已接入真实行为。
- 详细记录见 [Report_6](./Report_6.md) 第 13 节。

## 第六步补充 6
- 修复上传不可用：input 清空前复制 FileList，单次/分块上传均已真实后端验证。
- 统一 zh-cn 置顶术语；修正 ActionBar/右键菜单图标语义；修复列表文件名竖排布局。
- 详细记录见 [Report_6](./Report_6.md) 第 14 节。

## 第六步补充 7
- 修复列表列对齐与快捷下载 hover 提示；移除工具栏重复上传队列按钮。
- 新增复制/移动目录选择对话框（面包屑、目录懒加载、上一级、校验、错误重试），真实后端验证通过。
- 记录原前端自定义侧边栏链接能力对照与当前差异；详细见 [Report_6](./Report_6.md) 第 15 节。

# 第七步：分析原前端设置大项、设置小项树状结构和归类逻辑，与当前前端页面比较

分析结果见 [Report_7](./Report_7.md)

## 第七步分析摘要
- 原前端设置树：扁平根项（profile、fileLoading、notifications、shares、api、users、media、systemAdmin）+ Profile 内部 7 个折叠分组 + Users 下 Access/Groups 二级树，权限过滤根项，`showAdvancedProfile` 控制基础/完整模式。
- 当前前端设置树：Personal（appearance、profile）、Account（account）、Sharing（shares、api）、Administration（users、access、groups、quotas、media、system）四个分组；新增独立 Account、Quotas，并将 Users/Access/Groups 平铺。
- 主要归类变化：主题/语言/默认视图独立为 Appearance；File Loading 移入 Profile；Default View 从 Listing Options 移至 Appearance；Account 安全独立；Office 设置从 System 移至 Media；Notifications 按全局能力排除。
- 发现未迁移的非排除项与旧版行为差异（如 showAdvancedProfile 未实现 basic/full 切换、部分 listing/sidebar/search/fileLoading 选项缺失），已逐项列于 Report_7 第 4 节。

# 第八步：对照 Libadwaita 源码检查实现一致性与组件分裂问题

分析结果见 [Report_8](./Report_8.md)

## 第八步审计摘要
- 设计 token（圆角、阴影、颜色混合、Switch 几何、Dialog 外观）总体较接近 Libadwaita 源码。
- 存在明显的组件实现分裂：Button/图标按钮、Entry、Popover/Dropdown、Dialog、Row/List、Checkbox/Switch 均有多套实现或重复覆盖。
- 明确偏离：`.entry` 被 app.css 覆盖成 hover/active 背景；AlertDialog 宽度 420px 与源码 300–372px 不一致；16 处原生 `<select>` 与 ComboRow/AdwDropdown/自定义 popover 并存；`.prefs` 对话框采用固定宽度；存在死 CSS 与 17 个跨文件重复顶层选择器。
- 修复优先级：统一 Button/Entry/Popover 原语 → 统一 ActionDialog/AlertDialog 与 Row → 清理死 CSS 与覆盖。
