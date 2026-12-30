# 第八步：Libadwaita 源码对照与组件一致性审计

## 1. 审计依据

对照本地 Libadwaita 源码与样式：

- `~/repos/gnome-hig/libadwaita/src/stylesheet/_common.scss`
- `_buttons.scss`、`_header-bar.scss`、`_entries.scss`、`_switch.scss`
- `_lists.scss`、`_popovers.scss`、`_dialogs.scss`、`_message-dialog.scss`
- `adw-alert-dialog.ui`、`adw-alert-dialog.c`、AdwAlertDialog 图标/尺寸常量
- GNOME HIG `docs/06-patterns-feedback.md`、`docs/11-review-checklist.md`

对照当前前端：

- `frontend/src/styles/tokens.css`
- `frontend/src/styles/components.css`
- `frontend/src/styles/app.css`
- `frontend/src/components/*.vue`
- `frontend/src/views/**/*.vue`

---

## 2. 总体结论

**当前项目是“使用 Libadwaita token 与视觉规则重建的高保真 Web 复刻”，视觉和主要交互已较接近 Libadwaita，但不是严格、统一的 Libadwaita 组件实现。**

具体表现：

- **做得较好的部分**：设计 token、圆角、阴影、按钮颜色公式、Switch 几何、Dialog 阴影/描边、Entry 基础高度、BoxedList、Popover 阴影、Adwaita 图标等大量取自 Libadwaita 源码。
- **主要问题**：组件层不统一，同一个语义组件存在多套 CSS/JS 实现；`app.css` 大量覆盖 `components.css` 的基础组件样式；部分组件命名/尺寸/结构与 Libadwaita 源码不一致；残留死样式和重复选择器。

结论：**样式方向正确，但“组件实现”层面存在明显分裂，尚不能称为严格一致的 Libadwaita 实现。**

---

## 3. 与 Libadwaita 源码一致或基本一致的部分

| 项目 | Libadwaita 源码 | 当前项目 | 结论 |
|---|---|---|---|
| 圆角 | `$button_radius: 9px`、`$card_radius: 12px`、`$menu_radius: 9px`、`$popover_radius: 15px`、`$dialog_radius: 15px`、`$alert_radius: 18px` | `tokens.css` 对应 9/12/9/15/15/18px | 一致 |
| 阴影 | Dialog / Popover / Card 的阴影公式 | `--dialog-shadow`、`--popover-shadow`、`--card-shadow` 基本逐值对应 | 一致 |
| 按钮颜色 | `$button_color: color-mix(currentColor 10%)`、hover 15%、active 30% | `--button-bg/hover/active` 对应 | 一致 |
| Suggested / Destructive | accent 背景 + currentColor 10% hover；destructive 15%/20%/35% | `.btn.suggested` / `.btn.destructive` 对应 | 基本一致 |
| Switch | 3px padding、20px slider、14px radius、accent checked、slider 阴影 | `.switch` 46x26、3px padding、20px thumb、对应状态色 | 基本一致 |
| Entry 基础 | min-height 34px、9px 左右 padding、9px 圆角、`$button_color` 背景 | `components.css` 的 `.entry` 接近；但被 `app.css` 覆盖（见问题 1） | 部分偏离 |
| Dialog 外观 | `$dialog_radius`、Dialog 阴影、`outline: 1px window-outline` | `AdwDialog` surface 对应 | 基本一致 |
| BoxedList/Card | card 圆角 12、card shadow、行间 1px shade | `.boxed-list` 对应 | 基本一致 |
| 图标 | Adwaita symbolic `/usr/share/icons/Adwaita` | `src/icons` + mask 渲染 | 一致 |
| Alert 内边距 | `_message-dialog.scss` message-area 32/24、response-area 12/24/24 | `.alert-dialog` / `.alert-actions` 近似对应 | 基本一致 |

---

## 4. 明确的偏离与错误

### 4.1 `.entry` 被覆盖，且与源码行为不一致

- `components.css` 中 `.entry` 基本遵循 `_entries.scss`：
  - `min-height: 34px`
  - `background: var(--button-bg)`（对应 `$button_color`）
  - focus 使用 outline/focus ring
- 但 `app.css` 又定义了一次 `.entry`，并覆盖：
  - `:hover` 改成 `--button-hover-bg`
  - `:focus` 改成 `--button-active-bg` + `inset box-shadow`
  - `outline: none`
- `_entries.scss` 中 Entry 默认背景是 `$button_color`，hover 不切换为 button-hover，focus 是 focus ring，不是把背景改成 active 色。
- 另外 `.field-row .entry` 又覆盖为 `--view-bg-color` + border 内描边，把 Entry 变成了另一种“表单输入”样式，却复用了同一个 `.entry` 类。
- **结论**：同一 Entry 组件被 3 层 CSS 覆盖出 3 种视觉/交互状态，且基础覆盖与 Libadwaita 源码不符。

### 4.2 按钮语义类名与源码不统一

Libadwaita 使用：

- `button` 基础 + `.flat` / `.suggested-action` / `.destructive-action` / `.pill` / `.circular`
- `.image-button` / `.text-button` / `.image-text-button` 控制 padding
- `.btn` 只是样式实现内部命名，不是组件复用方式

当前项目：

- 使用 `.btn` + `.flat` / `.suggested` / `.destructive` / `.pill`
  - `.suggested` 对应源码 `.suggested-action`
  - `.destructive` 对应源码 `.destructive-action`
- `.btn` 默认 padding 是 `5px 17px`（text-button），但带图标按钮也经常使用 `.btn` 或 `.btn.flat`（10px），没有 `.image-text-button` 的 9px 规则。
- `.icon-button` 是另一套完全独立的按钮样式，不继承 `.btn`；尺寸与源码 `image-button`（min-width 24 + padding 5）只在默认 34px 时相近。

### 4.3 Icon Button 尺寸存在多套硬编码

同一个“图标按钮”语义，项目中存在：

- `.icon-button` 34×34
- `.icon-button.small` 28×28
- `.sidebar-action-button` 26×26
- `.context-menu-button` 30×30
- `.osd-btn` 34×34（另有独立 hover/active 样式）
- `.tree-expand-button` 22×24
- `.search-inline-button` 26×26
- `.quick-download-button` 30×30
- `.sort-menu-button` 30×30
- `.sidebar-account-icon` 30×30

Libadwaita 中这些通常是同一个 Button 组件配合 `image-button` / `circular` / `flat` / headerbar 上下文尺寸，而不是每个区域重新定义尺寸与 hover。

### 4.4 下拉选择/菜单存在至少 5 套实现

当前项目同一“选择/下拉/菜单”语义存在：

1. **原生 `<select class="entry">`**：16 处，分布于 10 个文件
   - `SearchFiltersPopover.vue`
   - `AccessRuleDialog.vue`
   - `ApiSettings.vue`
   - `MediaSettings.vue`（2 处）
   - `QuotasSettings.vue`
   - `ShareDefaultsDialog.vue`
   - `ShareEditDialog.vue`（3 处）
   - `SharesSettings.vue`
   - `UserDefaultsDialog.vue`
   - `UserEditDialog.vue`（2 处）
2. **`ComboRow.vue`**：使用原生 Popover API + `.combo-popover`
3. **`AdwDropdown.vue`**：Teleport 到 dialog + fixed + `.adw-dropdown-popover`
4. **自定义弹出菜单**：
   - `MenuButton.vue` + `.menu-popover`
   - `SortMenu.vue` + `.sort-popover`
   - `ContextMenu.vue` + Teleport body + `.context-menu`
   - `SidebarAccountMenu.vue` + `.account-popover`
   - `SearchFiltersPopover.vue` + `.search-filters-popover`
5. **原生 checkbox 列表**（媒体格式选择等多选场景）

实现差异：

- 定位方式：absolute / fixed / Teleport body / Teleport dialog / native Popover API 各一套
- 点击外部关闭：capture pointerdown / bubble pointerdown / native popover light dismiss 各自实现
- padding：6px / 8px / 10px 不一致（源码 popover `> contents { padding: 8px }`）
- 箭头：部分有 `::before` 箭头，部分没有
- 键盘处理：各自维护，部分支持 Arrow/Home/End，部分仅 Esc

这是当前最严重的组件分裂问题，也是近期“菜单点两次不关闭”“dropdown 被裁切”等问题的根源。

### 4.5 Dialog 实现分裂

- 共有 **26 个 Vue 文件**直接使用 `AdwDialog`（列表来自 `grep -rl "AdwDialog"`）。
- `InputDialog.vue` 与 `settings/PasswordPrompt.vue` 是几乎相同的“单输入框 + HeaderBar 取消/确认”对话框，只是分别实现。
- 其他表单/确认对话框各自编写：
  - `.settings-dialog-body`、`.settings-dialog-scroll`、`.settings-dialog-message`、`.settings-dialog-section`
  - `.upload-conflict-body`、`.destination-dialog-body`、`.sidebar-links-dialog`、`.sidebar-icon-picker-dialog`
  - `.settings-error`、`.share-dialog-body` 等
- AlertDialog 使用自定义 `.alert-dialog` / `.alert-actions`，而 Libadwaita `AdwAlertDialog` 源码结构为：
  - `.message-area`（padding 32px 24px 9px）
  - `.response-area`（padding 24px，padding-top 12px，按钮间距 12）
  - response 按钮在底部横向响应区，且默认/close response 语义独立
- Dialog 宽度与源码不一致：
  - 源码 AlertDialog：preferred width 300、max width 372、wide 600
  - 当前 `.adw-dialog--alert .adw-dialog-surface` 固定 `min(420px, ...)`
  - `.adw-dialog--prefs` 固定 `min(640px, ...)`、`.adw-dialog-surface` 默认 480px；Libadwaita AdwDialog 是自适应 floating sheet / bottom sheet，不是固定像素宽度思路
- 26 个对话框没有共享的 ActionDialog 基座/响应区/按钮区组件；只有 `AdwDialog` + `HeaderBar` 外壳被复用。

### 4.6 Row / List 样式分裂

Libadwaita 源码关键值：

- list row padding 2px
- AdwActionRow content margin 12px，header min-height 50px，间距 12px
- hover 使用 `$view_hover_color`（4%），selected 使用 `$view_selected_color`

当前项目：

- `.row`：min-height 54px，padding 2px 12px
- `.switch-row`：又重新实现 min-height 54px、padding 2px 12px、hover 3%、active 8%
- `.combo-row`：再次重复同样一套
- `.file-row`：min-height 50px、padding 2px 6px
- `.sidebar-item`：min-height 36px、padding 4px 10px
- `.tree-node-row` / `.destination-folder-row`（44px）/ `.sidebar-link-row` / `.menu-item`（32px）/ `.action-row` / `.upload-conflict-option` / `.upload-queue-row` 各自一套
- hover 背景出现 3%、4%、7%、10% 多种口径，而不是统一到 `--view-hover-color` / `--hover-color` / `--selected-color`

### 4.7 Checkbox / Switch / 选择控件分裂

- Switch：
  - `SwitchRow.vue` 使用 `<button role="switch">` + `.switch`，几何基本对齐源码
- Checkbox：
  - 设置页大量使用原生 `<input type="checkbox">`（约 10 处）
  - 文件选择使用 `.file-select`（button role="checkbox"）
  - 样式上原生 checkbox 只使用浏览器/accent-color，没有 Libadwaita `GtkCheckButton` 的 24px 圆形/方形 check 视觉
  - 还有 `.settings-check-row` / `.settings-check-inline` / `.search-filter-check` 等不同包装
- 结果：同样是“布尔选择”，存在 Switch、原生 checkbox、自定义按钮 checkbox 三套实现。

### 4.8 HeaderBar 样式分散覆盖

`components.css` 与 `app.css` 共同定义的顶层选择器共 **17 个**，包括：

- `.headerbar`
- `.headerbar-title`
- `.headerbar .window-title`
- `.entry` / `.entry::placeholder` / `.entry:focus`
- `.adw-dialog .headerbar`
- `.toast-overlay`
- `.toolbar-view-top` / `.toolbar-view-bottom`
- `.prefs-page` / `.prefs-clamp` / `.prefs-group` 等

HeaderBar 在源码中：

- 普通 headerbar min-height 47px，flat 变体 min-height 46px
- 普通 headerbar 有背景色与 inset 底边框；flat headerbar 无背景无边框
- Dialog 内 headerbar 为 flat 风格

当前项目：

- `tokens.css` 里 `--headerbar-height: 46px`
- `components.css` 与 `app.css` 都重写 `.headerbar` 高度
- `app.css` 又强制 `.main-column > .toolbar-view { background: var(--view-bg-color) }`、HeaderBar transparent、`.main-column .headerbar` / `.adw-dialog .headerbar` / `.adw-dialog--shortcuts .headerbar` 各自加滚动阴影
- 这导致 HeaderBar 行为依赖文件加载顺序与上下文覆盖，而不是一个统一组件变体。

### 4.9 CSS 重复与死代码

- `app.css` 有约 522 个顶层选择器，`components.css` 约 192 个；
- `.preview-details` 等在 `app.css` 中被定义多轮；
- `.destination-list`、`.sidebar-link-row`、`.sidebar-icon-tile` 等在文件末尾又追加覆盖块；
- 已移除的功能留有死样式：
  - `[data-tooltip]` 规则 8 处（所有 data-tooltip 已删除）
  - `.file-list.compact`、`.file-grid.icons`、`.file-grid.gallery`（5 种视图已改为滑条）
  - `.sort-menu-button`、`.view-dropdown-button`、`.sidebar-user`、`.upload-queue-button` 等遗留样式
- 这会造成后续维护时无法判断哪套样式是“当前有效实现”。

---

## 5. 分裂实现汇总矩阵

| 语义组件 | 当前实现数量/形式 | 主要代表 | 风险 |
|---|---|---|---|
| 普通按钮 | `.btn` + `.icon-button` + 大量局部 button 类 | 侧栏/树/菜单/OSD/行按钮 | 尺寸、padding、hover、focus 不一致 |
| 图标按钮 | 至少 10 种尺寸类 | icon-button 34/28、sidebar 26、context 30、tree-expand 22×24 | 视觉不统一 |
| 下拉选择 | 至少 5 套 | native select、ComboRow、AdwDropdown、菜单 popover、搜索过滤 popover | 行为/定位/键盘/宽度不一致 |
| 弹出菜单 | 至少 6 套 | MenuButton、SortMenu、ContextMenu、AccountMenu、SearchFilters、AdwDropdown | 关闭逻辑/层级/裁剪问题 |
| Dialog | AdwDialog 外壳 + 26 个自定义内容结构 | InputDialog/PasswordPrompt/AlertDialog/Destination/Upload... | 间距、HeaderBar 操作、宽度不一致 |
| 列表行/ActionRow | 至少 10 套 | row、switch-row、combo-row、file-row、sidebar-item、tree-node-row、destination-row、menu-item | 行高/hover/selected 不统一 |
| 布尔控件 | Switch / native checkbox / 自定义 checkbox | SwitchRow、设置页 checkbox、file-select | 视觉与可访问性不一致 |
| Entry/输入框 | `.entry` 多层覆盖 + `.search-field` + `.sidebar-path-field` | 设置表单、搜索框、路径组合框 | 背景/focus 与源码不一致 |
| HeaderBar | 组件 + 两文件多处覆盖 | main、dialog、shortcuts、scroll shadow | 行为依赖 CSS 顺序 |

---

## 6. 修复优先级建议

### P0：先统一基础组件原语

1. **统一 Button 原语**
   - 只保留一个基础 button 样式层，支持 `.flat`、`.suggested-action`、`.destructive-action`、`.pill`、`.circular`、`.image-button`、`.text-button`、`.image-text-button`
   - `.icon-button` 应作为 `image-button` 变体而不是另一套完整按钮实现
   - 收拢 `.sidebar-action-button`、`.context-menu-button`、`.osd-btn`、`.tree-expand-button` 等局部尺寸覆盖

2. **统一 Entry 原语**
   - 删除 `app.css` 对 `.entry` 的重复定义
   - 恢复与 `_entries.scss` 一致的默认背景/focus ring
   - 将表单表单字段样式定义为明确变体而不是覆盖 `.entry`
   - 统一 `.search-field`、`.sidebar-path-field` 为 Entry + suffix 组合

3. **统一 Popover/Dropdown 原语**
   - 建立单一 `PopoverMenu` 基础组件（top-layer/fixed 定位、outside-click、Esc、Tab、Arrow/Home/End、宽度/偏移/箭头统一）
   - `ComboRow`、`AdwDropdown`、`MenuButton`、`SortMenu`、`ContextMenu`、`SearchFiltersPopover` 复用同一 popover 层
   - 将 16 处原生 `<select>` 替换为统一 AdwDropdown/Combo 组件

### P1：统一 Dialog 与 Row

4. **统一 Action Dialog 基座**
   - 抽取 `ActionDialog`：HeaderBar（取消/标题/具体动词）、内容 slot、可选响应区
   - `InputDialog` 与 `PasswordPrompt` 合并或共享模板
   - AlertDialog 对齐 AdwAlertDialog 的 `.message-area` / `.response-area` 结构与 300–372px 宽度
   - 统一 Dialog 宽度为内容/断点驱动，减少固定 420/480/640px

5. **统一 Row/List 原语**
   - `.switch-row`、`.combo-row`、`.row.action-row`、`.destination-folder-row` 复用同一个 ActionRow 基础样式
   - 统一行高、内边距、图标容器间距、hover/selected 使用 `--view-*` token

6. **统一布尔选择控件**
   - 提供 Libadwaita 风格 CheckButton 组件，替换原生 checkbox
   - 明确区分 Switch（立即生效的开关）与 CheckButton（表单多选）

### P2：CSS 结构清理与回归

7. 将 `app.css` 中的覆盖拆回组件层或明确页面级样式，消除两文件同名选择器覆盖。
8. 删除已移除功能遗留的死 CSS（tooltip、compact/icons/gallery、旧 view dropdown、sidebar-user 等）。
9. 补充与 `_buttons.scss`、`_entries.scss`、`_popovers.scss`、`_dialogs.scss` 的逐项对齐测试（视觉或 token 测试）。

---

## 7. 最终判断

- **设计 token 与整体视觉语言：正确方向，约 80%+ 与 Libadwaita 源码一致。**
- **组件实现一致性：不足，存在明显的“同一组件多套实现”和“基础样式被页面样式覆盖”。**
- **当前状态更适合称为“Libadwaita 风格的 Web 还原”，而不是“严格按 Libadwaita 组件体系实现”。**
- 建议先完成 P0 的 Button / Entry / Popover-Dropdown 统一，这是后续所有样式与交互一致性的基础。

---

## 8. 第一轮样式修复记录

已按审计结果完成以下修复：

- 删除 `app.css` 中重复的 `.entry` 定义与 `.field-row .entry` 覆盖，恢复 `components.css` 中与 Libadwaita `_entries.scss` 一致的 Entry 背景/focus ring 行为。
- 删除已移除功能的死样式：
  - `[data-tooltip]` 相关 CSS（components.css 与 app.css）
  - `.file-list.compact`、`.file-grid.icons`、`.file-grid.gallery` 旧视图模式样式
  - `.sort-menu-button`、`.view-dropdown-button`、`.sidebar-user`、旧 `.upload-queue-button` 残留样式
- 统一 `.switch-row` 与 `.combo-row` 的 hover/active 状态到 `--view-hover-color` / `--view-active-color`。
- Alert Dialog 宽度从 420px 调整为 396px 以内更接近 Libadwaita：`min(372px, calc(100vw - 24px))`。
- 为 `.btn` 增加 `suggested-action` / `destructive-action` 标准 Libadwaita 命名别名，与现有 `.suggested` / `.destructive` 共用同一套颜色公式。
- `make build` 通过并已重启后端验证。

剩余待继续统一项：

- 16 处原生 `<select>` 与 `ComboRow` / `AdwDropdown` / 自定义 Popover 仍并存，需要继续统一为单一 Dropdown/Popover 组件。
- 26 个 AdwDialog 使用点仍各自实现 body/间距，`InputDialog` 与 `PasswordPrompt` 仍重复，后续可收拢到统一 ActionDialog/AlertDialog 基座。
- 原生 checkbox 与 `SwitchRow` 仍并存，需要统一 CheckButton 原语。

## 9. 第二轮组件统一修复

- **原生 select 全部移除**：16 处 `<select class="entry">` 全部替换为统一 `AdwDropdown`，覆盖 Shares 过滤、API 时长、用户登录方式/配额计量、用户默认值、分享编辑/默认值、访问规则、媒体编码器后端、配额、搜索过滤；当前源码 `grep <select` 数量为 0。
- **CheckButton 原语**：
  - 新增 `CheckButton.vue`（role=checkbox、支持 boolean 与数组多选、row 变体、键盘焦点样式）。
  - 替换设置页、分享编辑、组/用户编辑、搜索过滤、高级搜索中的全部原生 checkbox；当前 `<input type="checkbox">` 数量为 0。
  - 修复 CheckButton 未选中时指示环颜色被 accent-fg 白色污染的问题，改用 window-fg 15%/20% trough 色。
- **Dialog 统一**：
  - `PasswordPrompt` 改为复用 `InputDialog`（支持 message/error/autocomplete/trim/confirmDisabled），删除重复的 HeaderBar/BoxedList 实现。
  - `AlertDialog` 结构与类名对齐 Libadwaita：`.message-area` / `.response-area`，宽度 372px。
- **Popover 表面统一**：
  - 统一 menu-popover / combo-popover / search-filters-popover / adw-dropdown-popover / context-menu 的 padding(8px)、圆角、背景与阴影 token。
  - 统一 combo-option / adw-dropdown-option 的 32px 行高、9px 圆角与 selected 背景。
- **按钮度量统一**：
  - 去掉一组零散 icon-button 尺寸（26/30px），统一到 28px；tree-expand 统一 24px。
  - `.btn` 带图标时按 Libadwaita image-text-button 使用 9px 水平 padding。
- **验证**：`make build` 通过；真实浏览器验证搜索过滤 popup 内 2 个 CheckButton、0 个原生 select，AdwDropdown 选择后 label 更新、CheckButton 点击后 aria-checked=true 且 accent 背景生效。
