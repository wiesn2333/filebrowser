# 原前端与当前前端差异清单（最终审计）

对照 `frontend_old/src` 与 `frontend/src` 的页面、组件、工具与设置项，记录最终状态。测试范围与结果见 `Report_6.md` 第 60–62 节。

## 已完整迁移并验证

- 认证：密码、OIDC、OTP、Passkey、reCAPTCHA、强制改密/OTP 设置、语言与主题。
- 核心文件管理：列表/网格/图标/紧凑视图、排序、搜索与过滤、新建文件模板、新建目录、上传（队列、冲突、分块、暂停/继续、clearAll、递归拖拽目录）、下载、复制/移动目标选择、重命名、删除、置顶、归档、解压（编码预览/选择/重试/完成后删除）、文件树菜单、移动端长按与选择。
- 公开分享：浏览、密码、预览、下载、分享侧栏、分享信息、自定义侧栏链接编辑；公开分享上传/新建/重命名/删除/冲突处理与 upload 分享页。
- 预览：图片、原生音视频、PDF、文本源码编辑、Markdown 渲染/分栏编辑、HTML 沙箱预览与资源重写、DOCX（mammoth）、EPUB 阅读器、3D 多格式与动画/相机控制、OnlyOffice/WOPI 集成、文本内联预览与悬停弹出预览。
- 媒体：HLS/服务端转码预设与会话生命周期、真实 ffmpeg HLS 播放、播放速度、循环/队列/播放模式、字幕轨与字幕大小、LRC 逐行歌词与锁定/滚动、手势区/拖动预览、5 段均衡器、可视化器与高级参数。
- 设置：访问规则、API 令牌、外观与体验（6 类缩略图、弹窗/动态预览/自动播放、禁用扩展名、编辑器 13 项偏好）、上传下载、媒体转码/转换设置、分享、用户/群组、配额、系统/分析/配置、工具默认权限、用户默认值、侧栏链接/YAML 与分享链接默认值。
- 工具：高级搜索、活动查看器、重复文件、文件监控、大小分析、图标选择器。
- 国际化与 Libadwaita 组件：28 locale key 集合一致，AdwDropdown/ComboRow/CheckButton/AdwDialog/AlertDialog/ContextMenu 等。

## 仍存在的行为/视觉细节差异（不阻塞主流程）

1. **媒体控制栏**：当前使用原生 `<video>/<audio>` 控制栏 + 自定义覆盖工具栏，而非完整 Plyr UI；已支持字幕字号 S/M/L/XL 与背景 Dark/Light/None、均衡器 Flat/Bass/Vocal/Treble 预设；已实现触屏长按 2×、播放队列拖拽排序、字幕字体（Sans/Serif/Mono）与边距（High/Medium/Low）自定义；仅剩完整 Plyr 风格皮肤/设置面板外观差异。
2. **歌词**：LRC 行级同步、点击跳转、锁定/滚动与逐字/卡拉 OK 词级高亮已实现（Enhanced LRC 或按行均匀分配），已实现歌词字号 S/M/L/XL 与 ±2s 偏移微调；仍未实现内嵌封面/歌词在线编辑保存。
3. **可视化器/均衡器**：已支持 5 段 EQ、Flat/Bass/Vocal/Treble 预设、条形数/FFT/频率范围/平滑/峰值/刻度、6 种配色与 Mono/Stereo 左右声道分离绘制。
4. **幻灯片**：已支持子文件夹搜索、最大项目数、全屏启动、放大上限、预加载、Wake Lock、每张随机 Ken Burns 参数、搜索集合启动、`?slideshow=1` 路由启动、`start=<filename>` 起始文件与双层交叉淡化；仅剩零散视觉细节。
5. **预览增强**：DOCX 使用 mammoth HTML 预览而非高保真分页；EPUB 已支持目录侧栏与 CFI URL 持久化/恢复，仍未实现阅读主题/字体设置；3D 已支持 glTF 外部 `.bin`/纹理解析、同目录与 `textures/` 回退和 viewToken 重写；网格内联文本已支持代码语法高亮与 Markdown/HTML 正文；动态封面仅在悬停浮层轮换，网格静态首帧。
6. **高级编辑器**：Ace 已支持多语言 mode、主题、键位/缩进/换行/行号/补全/保存确认，Markdown 已支持 KaTeX 数学公式、代码高亮与分栏滚动同步，JSON 已支持格式化，编辑时显示行/词/字符统计；已实现 Markdown 快捷编辑工具栏（加粗/斜体/删除线/标题/引用/列表/代码/链接/公式/撤销重做）与“保存并退出 / 放弃并退出 / 取消”分支。
7. **全局能力**：PWA 安装提示、原生系统分享、SSE 实时连接/状态/通知事件与 Halloween 事件主题已按用户确认迁移；经复核 `frontend_old` 本身也未实现 Service Worker 离线缓存/后台同步（仅有 manifest 与安装提示），当前已与其 PWA 能力对齐；部分工具/活动详情的高级诊断交互仍为简化版。

## 自动化回归覆盖

- `frontend/scripts/browser-regression.mjs`：
  - 普通后端：65 项通过（登录、上传夹具、LRC/歌词锁定、5 段 EQ、可视化器参数、视频拖动预览、播放模式/速度/字幕/字幕大小、幻灯片选项、编辑器设置、Ace 保存、HTML 沙箱、EPUB（含目录与 CFI 恢复）、3D（含 glTF 外部资源）、Markdown 公式/代码高亮与编辑工具栏、JSON 格式化、保存并退出、DOCX、预览设置、公开分享侧栏/信息弹窗、页面无错误）。
  - OnlyOffice 桩后端：67 项通过（额外覆盖 OnlyOffice 调试对话框/产品/文档名）。
  - WOPI/Collabora 桩后端：67 项通过（额外覆盖 WOPI 调试详情）。
- `frontend/scripts/verify-hls.sh`：真实静态 ffmpeg 下通过会话/播放列表/分片校验；浏览器实测 HLS 会话、m3u8、init、分片请求成功且视频可播放。
- `frontend/scripts/regression.mjs`：24 项 API 回归通过。
