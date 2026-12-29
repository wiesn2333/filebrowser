# 第七步：原前端设置树状结构与归类逻辑分析、当前前端对比

## 1. 分析范围与依据

- 原前端：`frontend_old`
  - 设置导航数据源：`src/utils/constants.ts` 中的 `settings` 数组
  - 设置导航渲染：`src/components/sidebar/Settings.vue`
  - 设置容器/路由：`src/views/Settings.vue`、`src/router/index.ts`
  - 设置页面：`src/views/settings/*.vue`
  - 个人偏好分组与字段映射：`src/components/settings/UserProfilePreferences.vue`、`src/utils/userProfileSections.js`
- 当前前端：`frontend`
  - 设置分类定义：`src/App.vue` 的 `settingsCategories`
  - 分类页面：`src/views/SettingsView.vue`
  - 各分类实现：`src/views/settings/*.vue`
- 说明：任务范围排除全局能力（PWA/SSE/系统通知等）与预览/编辑能力，因此部分原设置项不要求迁移，但会在对比中标注。

---

## 2. 原前端设置树状结构

原前端设置没有显式的“Personal / Administration”分组标题，而是侧栏中的扁平卡片列表；部分大项内部可折叠，形成两级树。

### 2.1 根级设置项

| 顺序 | 根项 id | 显示名称 | 图标 | 组件 | 权限 | 子项 |
|---|---|---|---|---|---|---|
| 1 | `profile` | Profile Settings（个人设置） | person | `ProfileSettings` | 登录用户 | 7 个可折叠 section |
| 2 | `fileLoading` | File Loading | cloud_download | `FileLoading` | 登录用户 | 无 |
| 3 | `notifications` | Notifications | notifications | `NotificationsSettings` | 登录用户 | 无 |
| 4 | `shares` | Share Settings | share | `SharesSettings` | `permissions.share` | 无 |
| 5 | `api` | API Keys | key | `ApiKeys` | `permissions.api` | 无 |
| 6 | `users` | （用户管理树） | group | `UserManagement` | 子项按权限显示 | 3 个 section |
| 7 | `media` | Media | movie | `MediaSettings` | `permissions.admin` | 无 |
| 8 | `systemAdmin` | System Administration | admin_panel_settings | `SystemAdmin` | `permissions.admin` | 无 |

补充：

- 原前端存在 `src/views/settings/Global.vue`（`globalSettingsLabel`/`emptyGlobal`），但 `settings` 导航数组中未注册，属于遗留/未启用页面，不应视为有效设置项。
- 原设置路由 `/settings` 使用 URL hash 选择视图（如 `#profile-main`、`#profile-listingOptions`、`#users-main`、`#users-access`），默认落到 `profile-main`；若开启 `showAdvancedProfile` 则默认落到 `profile-listingOptions`。

### 2.2 Profile（个人设置）子树

`profile` 根项下定义 7 个 section：

| section id | 名称 | 主要内容 |
|---|---|---|
| `listingOptions` | Listing Options | 删除确认、提示框关闭按钮、日期格式、隐藏文件、快捷下载、多选、单击打开、复制路径、类型列、创建日期列、归档后删除、默认视图/缩略图尺寸、新建文件模板、隐藏扩展名等 |
| `thumbnailOptions` | Thumbnail Options | 缩略图总开关、图片/视频/音频/Office/文件夹/3D 模型/弹出预览/动态视频预览、禁用预览扩展名 |
| `sidebarOptions` | Sidebar Options | 禁用快捷开关、预览时禁用隐藏、隐藏文件操作、固定侧边栏、文件树隐藏文件、侧栏显示工具 |
| `searchOptions` | Search Options | 禁用搜索选项 |
| `fileViewerOptions` | File Viewer Options | 媒体自动播放、Markdown/HTML 优先编辑器、禁止查看扩展名、禁用 Office 编辑扩展名、Office 调试 |
| `themeLanguage` | Theme and Language | 深色模式、主题色、自定义主题、语言 |
| `accountOptions` | Account Options | 显示高级个人设置（`showAdvancedProfile`） |

个人设置还有两种展示模式：

- **basic 模式**：`profile-main` 且未开启 `showAdvancedProfile` 时，只显示常用项平铺列表（隐藏文件、缩略图总开关、预览时不隐藏侧栏、深色模式、主题色、自定义主题、语言、显示高级设置）。
- **full 模式**：开启 `showAdvancedProfile` 后显示上述 7 个折叠分组，可以通过 hash 直达某个 section。

### 2.3 Users（用户管理）子树

| section id | 名称 | 组件 | 权限 |
|---|---|---|---|
| `main` | Users | `UserManagement` | `permissions.admin` |
| `access` | Access | `AccessSettings` | `permissions.admin` |
| `groups` | Groups | `GroupsSettings` | `permissions.admin` |

原 `UserManagement` 内还包含入口：User Defaults、Sidebar Link Defaults、Tool Access Defaults。

### 2.4 其他根级设置页内容

| 设置页 | 内容 |
|---|---|
| `fileLoading` | maxConcurrentUpload、uploadChunkSizeMb、downloadChunkSizeMb、uploadStallTimeoutSeconds、clearAll、preserveModTime，底部保存 |
| `notifications` | 浏览器/应用通知开关、通知历史、清空历史（属于全局能力） |
| `shares` | 分享列表、创建/编辑/删除分享、Share Defaults |
| `api` | API 密钥列表、创建/删除、权限与有效期 |
| `media` | 转码开关/配置、编码器/硬件加速、图片/视频格式转换、Shadow Regressions |
| `systemAdmin` | Analytics、Analytics 预览、配置查看、通知偏好设置、Office 相关开关 |

### 2.5 原前端归类逻辑总结

1. **按权限域分组**：普通登录用户可见 Profile、File Loading、Notifications；拥有 share/api 权限分别看到 Shares/API；admin 额外看到 Users 树、Media、System Admin。
2. **个人设置按主题折叠**：Profile 内部用 section 折叠，把大量用户偏好拆成 Listing/Thumbnail/Sidebar/Search/File Viewer/Theme & Language/Account Options。
3. **高级模式门控**：`showAdvancedProfile` 是进入完整个人设置分组的入口，未开启时只显示基础常用项。
4. **用户管理为二级树**：Users → Access / Groups 放在同一个根项下，避免侧栏管理项过多。
5. **管理与个人偏好分离**：File Loading 虽然是个人用户配置，但在原树中作为独立根项；Notifications 也独立成根项（全局能力）。
6. **分享与 API 各自独立**：按 `share` / `api` 权限分别显示根项。

---

## 3. 当前前端设置树状结构

当前前端将设置项分成 4 个顶层分组，采用 `category` 查询参数直达分类页面（`/settings?category=...`）。

### 3.1 顶层分类与分组

| 分组 | category | 页面标题 | 权限 | 页面内容概要 |
|---|---|---|---|---|
| Personal | `appearance` | Appearance | 登录用户 | Style（主题）、Accent Color、Default View、Language |
| Personal | `profile` | Profile Settings | 登录用户 | Profile 身份信息、File Listing、Sidebar、Previews、File Loading、Account Options |
| Account | `account` | Account | 登录用户 | Account 信息/登录方式、OTP 二次验证、Passkeys、修改密码、Session/登出 |
| Sharing | `shares` | Share Settings | `permissions.share` | 分享列表/过滤/新建/编辑/删除、Share Defaults |
| Sharing | `api` | API | `permissions.api` | API Token 列表、创建（权限/有效期）、删除 |
| Administration | `users` | User Management | `permissions.admin` | 用户列表/编辑/删除、重置密码；User Defaults、Sidebar Link Defaults、Tool Access Defaults 入口 |
| Administration | `access` | Access | `permissions.admin` | 来源默认权限、强制权限、Access Rules、路径迁移 |
| Administration | `groups` | Groups | `permissions.admin` | 组列表、新建/编辑/删除、成员 |
| Administration | `quotas` | Folder Quotas | `permissions.admin` | 来源配额列表、新建/编辑/删除配额、计量方式 |
| Administration | `media` | Media | `permissions.admin` | 硬件加速、编码器、转码配置/缓存、图片/视频转换、Shadow Regressions |
| Administration | `system` | System Administration | `permissions.admin` | Analytics、Analytics Preview、Configuration YAML、通知偏好 |

默认进入 `appearance`；分类不存在或无权访问时回退到 `appearance`（无权分类会显示权限提示页）。

### 3.2 Profile 页面当前分组

当前 Profile 已移除原先重复的 Appearance 分组，页面分组为：

1. Profile（头像/账号/来源范围摘要）
2. File Listing（showHidden、singleClick、quickDownload、deleteWithoutConfirming、deleteAfterArchive、showCopyPath、showTypeColumn、showCreationDateColumn、preferEditor Markdown/HTML）
3. Sidebar（stickySidebar、showToolsInSidebar、disableUpdateNotifications）
4. Previews（image/video/audio/office/folder/models/motionVideoPreview/popUp/autoplayMedia/disableHideSidebar）
5. File Loading（并发上传、上传/下载分块大小、上传停滞超时、preserveModTime）
6. Account Options（showAdvancedProfile）

### 3.3 当前归类逻辑总结

1. **GNOME 设置式分组**：Personal / Account / Sharing / Administration 四组，左栏分组展示。
2. **当前用户 vs 账户安全分离**：个人偏好归 Profile，密码/OTP/Passkey/会话归 Account。
3. **外观独立**：Style/Accent/Default View/Language 独立成 Appearance 页。
4. **管理项平铺**：Users、Access、Groups 从原来的 Users 二级树拆平成 Administration 下的平级分类。
5. **新增 Quotas 独立分类**：文件夹配额从旧的用户编辑/配额提示中独立为管理页。
6. **权限控制**：`shares`、`api`、`admin` 按权限过滤侧栏分类；admin 页面内部仍校验 `permissions.admin`。

---

## 4. 原前端与当前前端逐项对比

### 4.1 结构映射表

| 原前端位置 | 原内容 | 当前前端位置 | 差异/状态 |
|---|---|---|---|
| Profile > themeLanguage | 深色模式、主题色、自定义主题、语言 | Appearance | 已迁移；新增 Default View；未迁移 Custom Theme |
| Profile > listingOptions | 默认视图/缩略图尺寸 | Appearance > Default View | Default View 位置从 Listing Options 调整到 Appearance；Gallery Size 未迁移 |
| Profile > listingOptions | 删除确认、隐藏文件、快捷下载、单击打开、复制路径、类型列、创建日期列、归档后删除 | Profile > File Listing | 已迁移并接入真实行为 |
| Profile > listingOptions | promptRightCloseButton、dateFormat、showSelectMultiple、newFileTemplate、hideFileExt | 无 | 未迁移（非预览/编辑项，可补齐） |
| Profile > thumbnailOptions | 图片/视频/音频/Office/文件夹/模型/弹出/动态视频预览 | Profile > Previews | 已迁移大部分；禁用预览扩展名未迁移 |
| Profile > thumbnailOptions | 缩略图总开关 | 无 | 未迁移；当前只有分项开关 |
| Profile > sidebarOptions | stickySidebar、showToolsInSidebar | Profile > Sidebar | 已迁移 |
| Profile > sidebarOptions | disableQuickToggles、hideFileActions、hideFilesInTree | 无 | 未迁移 |
| Profile > sidebarOptions | disableHideOnPreview | Profile > Previews | 已迁移但分组位置不同（放在 Previews 而非 Sidebar） |
| Profile > searchOptions | disableSearchOptions | 无 | 未迁移 |
| Profile > fileViewerOptions | autoplayMedia | Profile > Previews | 已迁移但归入 Previews |
| Profile > fileViewerOptions | preferEditorForMarkdown/HTML | Profile > File Listing | 已迁移（属于排除的编辑相关设置） |
| Profile > fileViewerOptions | disableViewingExt、disableOnlyOfficeExt、debugOffice | 无 | 预览/编辑相关，按任务排除 |
| Profile > accountOptions | showAdvancedProfile | Profile > Account Options | 已保留开关，但当前没有旧版 basic/full 模式切换行为 |
| Profile > basic 模式 | 常用项平铺 + 高级设置开关 | Profile 单页全部显示 | 当前不再区分 basic/full，开关仅为持久化字段 |
| Notifications | 应用通知/通知历史 | 无（System 仅保留账号通知偏好开关） | 全局能力，按任务排除 |
| File Loading | 独立根项：并发、分块、超时、clearAll、preserveModTime | Profile > File Loading | 分项已迁移；clearAll 未迁移；位置从根项移入 Profile |
| Shares | 分享管理 + Share Defaults | Sharing > Shares | 已迁移并扩展 |
| API | API Keys | Sharing > API | 已迁移并扩展权限/有效期选择 |
| Users > main | 用户管理 + User Defaults + Sidebar Link Defaults + Tool Access Defaults | Administration > Users | 已迁移并平铺为独立分类 |
| Users > access | Access | Administration > Access | 已迁移并增加路径迁移 |
| Users > groups | Groups | Administration > Groups | 已迁移 |
| （无独立根项） | 配额管理分散在用户编辑/配额提示 | Administration > Quotas | 新增独立分类 |
| Media | 转码、格式转换、Shadow Regressions | Administration > Media | 已迁移并扩展 |
| SystemAdmin | Analytics、配置查看、Office、通知偏好 | Administration > System | Analytics/配置/通知偏好已迁移；Office 拆到 Media |
| Global.vue | 遗留空页面，未注册 | 无 | 不迁移 |

### 4.2 归类逻辑差异

| 维度 | 原前端 | 当前前端 | 评价/注意点 |
|---|---|---|---|
| 顶层组织 | 扁平根项 + Profile/Users 内部折叠 | 四个显式分组（Personal/Account/Sharing/Administration） | 当前更符合 GNOME 设置导航分组，层级更清晰 |
| 默认入口 | `/settings` 默认 `profile-main`（高级模式为 `profile-listingOptions`） | `/settings` 默认 `appearance` | 默认页变化，需确认产品预期 |
| 用户偏好拆分 | Profile 内部折叠为 7 个 section；basic/full 两套展示 | Profile 单页分 6 个可见分组 | 当前更直接，但页面较长；`showAdvancedProfile` 未真正控制 basic/full |
| 主题/外观 | 位于 Profile > themeLanguage | 独立 Appearance 分类 | 当前独立性更好；Default View 从 Listing Options 移到 Appearance 属合理的“视图外观”归类，但也可考虑保留在 File Listing |
| 账户安全 | 原设置树无独立 Account 根项（密码/OTP/Passkey 在提示框/用户编辑流程） | 独立 Account 分类（密码/OTP/Passkey/Session） | 当前更完整清晰 |
| 用户管理 | Users 根项下二级树（Users/Access/Groups） | Administration 下平级分类 | 当前直达更快；但 Access/Groups 仅 admin 可见，已通过权限过滤 |
| 配额管理 | 无独立设置分类，分散在用户/配额提示 | Administration > Quotas | 当前集中管理更合理 |
| 文件加载 | 独立根项 `fileLoading` | 移入 Profile 分组 | 两者都是个人设置；当前减少根级项，但设置页内容较长，可评估是否保留独立分类 |
| 通知 | 独立根项（应用通知/历史） | 全局能力排除；System 仅保留通知偏好 | 符合任务排除范围 |
| 搜索选项 | Profile > Search Options（disableSearchOptions） | 无 | 若需完整迁移非排除功能，可补回 Profile 分组 |
| 管理配置拆分 | Media 与 SystemAdmin 分开 | Media 与 System 分开 | 基本一致；Office 设置从 System 移至 Media 更贴近内容媒体 |

### 4.3 当前前端相比原前端新增的设置内容

- Account 分类中的 OTP（TOTP）/Passkey / 修改密码 / Session 管理。
- Quotas 分类的独立配额管理页（来源、路径、用户名/全部用户、限额、计量方式）。
- Access 的路径迁移与来源默认/强制权限。
- Share 自定义 hash、Share Defaults 扩展、Share 过滤。
- API Token 权限自定义与有效期。
- Media 的转码 profile、缓存、编码器覆盖、硬件加速等扩展项。
- System 的 Analytics Preview、Configuration YAML 查看/复制。
- Profile 中 `autoplayMedia` 等部分原选项的新增。

### 4.4 原前端存在但当前未迁移的非排除项（建议后续补齐）

以下项目不属于“全局能力/预览与编辑”排除范围，但当前树中没有对应项：

1. `promptRightCloseButton`（提示框右侧关闭按钮）
2. `dateFormat`（日期格式）
3. `showSelectMultiple`（多选显示选项）
4. `newFileTemplate`（新建文件模板）
5. `hideFileExt`（隐藏文件扩展名）
6. `disableQuickToggles`（侧栏快捷开关）
7. `hideFileActions`（隐藏侧栏文件操作）
8. `hideFilesInTree`（文件树隐藏文件）
9. `disableSearchOptions`（禁用搜索选项）
10. `gallerySize` / 缩略图总开关（原 thumbnailOptions 的总开关与默认缩略图尺寸）
11. `fileLoading.clearAll`（加载设置清空/重置）

预览/编辑相关（preferEditor、disablePreviewExt、disableViewingExt、disableOnlyOfficeExt、debugOffice）和 Notifications 根项按任务排除，不计入缺口。

---

## 5. 结论

- 原前端的设置树是“扁平根项 + 个人设置内部折叠 + 用户管理二级树”，依赖权限字段过滤根项/子项，并通过 `showAdvancedProfile` 控制个人设置基础/完整模式。
- 当前前端改成了“四组顶层分类 + Admin 管理页平铺 + 个人偏好单页分组”，并新增了独立的 Appearance、Account、Quotas 分类；整体导航层级和可发现性更清晰，管理权限控制保持完整。
- 当前与旧结构的主要差距：
  1. 原 Profile 中的部分列表/侧栏/搜索/文件加载选项未迁移（见 4.4）；
  2. `showAdvancedProfile` 当前只保存字段，未实现旧版 basic/full 展示切换；
  3. `File Loading` 从独立根项移入 Profile，`Default View` 从 Listing Options 移到 Appearance，属于归类调整，后续可结合用户偏好决定是否保持；
  4. 账号安全独立成 Account、配额独立成 Quotas，是相对旧版更清晰的改进。
