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

## 第九步补充 1
- 补齐公开分享页写操作（上传/新建文件夹/重命名/删除/冲突处理/拖拽上传/进度）及上传分享模式。详见 [Report_6](./Report_6.md) 第 37 节。

## 第九步补充 2
- 恢复并真实接入 hideFileExt、dateFormat、hideFilesInTree、disableSearchOptions 等原个人设置项。详见 [Report_6](./Report_6.md) 第 38 节。

## 第九步补充 3
- 自定义侧栏链接补齐 share/shareInfo/download 类型与 YAML 编辑/导入/导出。详见 [Report_6](./Report_6.md) 第 39 节。

## 第九步补充 4
- 归档解压支持 ZIP 编码预览/选择、文件名预览与删除源归档选项。详见 [Report_6](./Report_6.md) 第 40 节。

## 第九步补充 5
- 文件树节点右键上下文菜单实现打开/下载/重命名/删除并完成真实浏览器验证。详见 [Report_6](./Report_6.md) 第 41 节。

## 第九步补充 6
- 实现目录递归拖拽上传与 newFileTemplate/showSelectMultiple/promptRightCloseButton/clearAll 个人设置。详见 [Report_6](./Report_6.md) 第 42 节。

## 第九步补充 7
- 公开分享页补齐侧栏（custom/sourceLocation/download/shareInfo/divider）与分享信息弹窗交互。详见 [Report_6](./Report_6.md) 第 43 节。

## 第九步补充 8
- 公开分享侧栏支持作者编辑自定义链接（custom/divider/shareInfo/download），保存后实时刷新。详见 [Report_6](./Report_6.md) 第 44 节。

## 第九步补充 9
- 完成新增功能回归（模板新建、多选、右侧取消按钮、目录递归解析、公开分享侧栏编辑、解压编码、文件树菜单）。详见 [Report_6](./Report_6.md) 第 45 节。

## 第九步补充 10
- 新增并运行统一回归脚本 `frontend/scripts/regression.mjs`（24 项全部通过），完成真实浏览器目录拖拽上传验证。详见 [Report_6](./Report_6.md) 第 46 节。

## 第九步补充 11
- 文本预览支持内联编辑保存（PUT resources）。详见 [Report_6](./Report_6.md) 第 47 节。

## 第九步补充 12
- 修复 ContextMenu 选择顺序与 clearAll 队列清理按钮；新增 Markdown 渲染与分栏编辑；完成文件树 UI 重命名/删除、上传队列 clearAll 浏览器端到端回归。详见 [Report_6](./Report_6.md) 第 48 节。

## 第九步补充 13
- 新增 DOCX 文档预览（mammoth + HTML 清理），真实 DOCX 浏览器验证通过。详见 [Report_6](./Report_6.md) 第 49 节。

## 第九步补充 14
- 补齐 EPUB 阅读器、Three.js 3D 模型查看器（多格式/动画/视图控制）与 OnlyOffice/WOPI 办公编辑器集成，完成真实浏览器与真实后端配置验证。详见 [Report_6](./Report_6.md) 第 50 节。

## 第九步补充 15
- 新增沙箱化 HTML 预览（含资源重写、源码编辑切换）与幻灯片放映（定时/视频/键盘/滑动/全屏/7 项持久化选项）。详见 [Report_6](./Report_6.md) 第 51 节。

## 第九步补充 16
- 完成 `frontend_old` 差异审计（[Report_9](./Report_9.md)）；补齐 6 类预览缩略图开关、`disablePreviewExt` 与幻灯片子文件夹/最大项目数，并完成浏览器验证。详见 [Report_6](./Report_6.md) 第 52 节。

## 第九步补充 17
- 新增 HLS/转码媒体播放器切换、转码会话生命周期/心跳/错误回退、音频歌词面板与自动播放设置。详见 [Report_6](./Report_6.md) 第 53 节。

## 第九步补充 18
- 新增 OnlyOffice 调试对话框与 `debugOffice` 设置；补齐幻灯片始终放大、全屏启动、下一张预加载与 Wake Lock。详见 [Report_6](./Report_6.md) 第 54 节。

## 第九步补充 19
- 新增网格内联文本/Markdown 预览与悬停弹出大图预览，接入 `preview.popup` 设置并完成浏览器验证。详见 [Report_6](./Report_6.md) 第 55 节。

## 第九步补充 20
- 新增 Ace 高级编辑器、13 项持久化编辑偏好、未保存修改确认，以及文件夹/视频动态悬停预览帧。详见 [Report_6](./Report_6.md) 第 56 节。

## 第九步补充 21
- 新增音频/视频循环与队列面板、LRC 逐行歌词同步/跳转、Web Audio 频谱可视化器，以及 WOPI 调试会话详情。详见 [Report_6](./Report_6.md) 第 57 节。

## 第九步补充 22
- 新增视频左右/中间手势区、横向拖动时间预览与跳转，以及四种播放队列模式（全部一次/全部循环/随机/单曲循环）。详见 [Report_6](./Report_6.md) 第 58 节。

## 第九步补充 23
- 新增 5 段 Web Audio 均衡器与持久化、歌词锁定/自动滚动，新增 `scripts/browser-regression.mjs` 和 `scripts/verify-hls.sh` 可复现验证脚本并记录环境阻塞。详见 [Report_6](./Report_6.md) 第 59 节。

## 第九步补充 24
- 在临时安装的 Chromium 与静态 ffmpeg 环境中成功执行 Playwright 浏览器回归（14 项）与真实 HLS 转码播放验证，修复 Ace 主题动态 import 缺陷与 HLS 验证脚本分片路径。详见 [Report_6](./Report_6.md) 第 60 节。

## 第九步补充 25
- 新增播放速度菜单、WebVTT 字幕选择与字幕大小、可视化器高级设置面板及 28 语言 `player.speed`；浏览器回归扩展至 20 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 61 节。

## 第九步补充 26
- 浏览器回归扩展至 33 项（普通后端）/36 项（OnlyOffice 与 WOPI 测试桩后端），完成最终差异审计 [Report_10](./Report_10.md)，并重跑 HLS 与 API 回归通过。详见 [Report_6](./Report_6.md) 第 62 节。

## 第九步补充 27
- 新增 EPUB 目录侧栏与 CFI URL 持久化/恢复、幻灯片随机 Ken Burns 参数；浏览器回归扩展至 34 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 63 节。

## 第九步补充 28
- 新增 Markdown KaTeX 数学公式与代码高亮、编辑器行列词统计、JSON 格式化与 Markdown 分栏滚动同步；浏览器回归扩展至普通 40 项/Office 模式 38 项并全部通过。详见 [Report_6](./Report_6.md) 第 64 节。

## 第九步补充 29
- 新增 Markdown 快捷编辑工具栏与未保存对话框“保存并退出”分支；浏览器回归扩展至普通 43 项/Office 模式 40 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 65 节。

## 第九步补充 30
- 新增 3D glTF 外部缓冲/贴图资源解析与 `textures/` 回退，浏览器回归加入 glTF 外部 bin 加载检查并修正条件结构；普通 46 项、Office 模式 48 项全部通过。详见 [Report_6](./Report_6.md) 第 66 节。

## 第九步补充 31
- 迁移 PWA 安装提示、原生系统分享、SSE 实时连接/状态圆点/通知事件与 Halloween 事件主题；浏览器回归扩展至普通 52 项/Office 模式 54 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 67 节。

## 第九步补充 32
- 新增字幕背景样式三选、均衡器 Flat/Bass/Vocal/Treble 预设、幻灯片搜索/`?slideshow=1` 启动与双层交叉淡化、网格代码高亮；浏览器回归扩展至普通 58 项/Office 60 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 68 节。

## 第九步补充 33
- 新增逐字/卡拉 OK 歌词高亮、可视化器配色与立体声双声道绘制、幻灯片 `start` 指定起始文件；浏览器回归扩展至普通 61 项/Office 63 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 69 节。

## 第九步补充 34
- 新增字幕字体/边距、歌词字号/时间偏移、播放队列拖拽重排与触屏长按 2×；浏览器回归扩展至普通 65 项/Office 67 项并重跑 HLS/API 回归通过。详见 [Report_6](./Report_6.md) 第 70 节。
