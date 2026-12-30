<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AboutDialog from './components/AboutDialog.vue'
import AppIcon from './components/AppIcon.vue'
import HeaderBar from './components/HeaderBar.vue'
import MenuButton from './components/MenuButton.vue'
import SearchBar from './components/SearchBar.vue'
import SidebarAccountMenu from './components/SidebarAccountMenu.vue'
import SidebarLinksDialog from './components/SidebarLinksDialog.vue'
import FileTree from './components/FileTree.vue'
import ShortcutsDialog from './components/ShortcutsDialog.vue'
import ToastOverlay from './components/ToastOverlay.vue'
import ToolbarView from './components/ToolbarView.vue'
import FilesView from './views/FilesView.vue'
import LoginView from './views/LoginView.vue'
import PublicShareView from './views/PublicShareView.vue'
import SettingsView from './views/SettingsView.vue'
import ToolsView from './views/ToolsView.vue'
import { parentPath } from './api/client.js'
import { appState, defaultSource, logoutUser, sourceNames } from './store/app.js'
import { globalVars } from './config.js'
import { filesRoute } from './router/index.js'
import { useTheme } from './composables/useTheme.js'
import { showToast } from './composables/useToasts.js'
import HalloweenLightning from './components/HalloweenLightning.vue'
import { installAvailable, promptInstall } from './utils/pwaInstall.js'
import { startRealtime, stopRealtime } from './utils/realtime.js'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const { theme, accent } = useTheme()

watch(
  () => appState.user?.username,
  (username) => {
    if (username) startRealtime()
    else stopRealtime()
  },
  { immediate: true },
)

const sidebarVisible = ref(window.innerWidth > 700)
const searchButtonEl = ref(null)
const searchBarRef = ref(null)
const searchOpen = ref(false)
const query = ref('')
const SEARCH_FILTERS_KEY = 'quickSearchFilters'
function defaultSearchFilters() {
  return {
    entryType: 'all',
    fileType: 'all',
    smallerThan: '',
    largerThan: '',
    olderThanDate: '',
    newerThanDate: '',
    useWildcard: false,
    caseExact: false,
  }
}
function loadSearchFilters() {
  try {
    const raw = localStorage.getItem(SEARCH_FILTERS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        return { ...defaultSearchFilters(), ...parsed }
      }
    }
  } catch {
    // localStorage may be unavailable or contain invalid data
  }
  return defaultSearchFilters()
}
const searchFilters = ref(loadSearchFilters())
watch(
  searchFilters,
  (value) => {
    try {
      localStorage.setItem(SEARCH_FILTERS_KEY, JSON.stringify(value))
    } catch {
      // localStorage may be unavailable
    }
  },
  { deep: true },
)
function updateSearchFilters(next) {
  searchFilters.value = { ...(searchFilters.value || {}), ...(next || {}) }
}
const showAbout = ref(false)
const showShortcuts = ref(false)
const menuRef = ref(null)
const filesViewRef = ref(null)
const mainPaneEl = ref(null)
const headerScrolled = ref(false)
const showSidebarLinksDialog = ref(false)

function readSidebarMode() {
  try {
    return localStorage.getItem('sidebarMode') === 'navigation' ? 'navigation' : 'links'
  } catch {
    return 'links'
  }
}
const sidebarMode = ref(readSidebarMode())
watch(sidebarMode, (mode) => {
  try {
    localStorage.setItem('sidebarMode', mode)
  } catch {
    // localStorage may be unavailable
  }
})

const filesStatus = ref({
  isFile: false,
  folderCount: 0,
  fileCount: 0,
  selectedCount: 0,
  canRename: false,
  canCreate: true,
  canModify: true,
  uploading: false,
  uploadActive: false,
  uploadPaused: false,
  uploadProgress: 0,
  uploadQueueCount: 0,
  hasPrev: false,
  hasNext: false,
})

const settingsCategories = computed(() => {
  const perms = appState.user?.permissions || {}
  const list = [
    { id: 'appearance', title: t('ui.appearanceAndBehavior'), icon: 'appearance', section: t('ui.personal') },
    { id: 'fileLoading', title: t('ui.uploadsAndDownloads'), icon: 'document-send', section: t('ui.personal') },
    { id: 'account', title: t('ui.account'), icon: 'avatar-default', section: t('ui.account') },
  ]
  if (perms.share) {
    list.push({ id: 'shares', title: t('general.shareSettings'), icon: 'mail-send', section: t('ui.sharing') })
  }
  if (perms.api) {
    list.push({ id: 'api', title: t('api.title'), icon: 'network-server', section: t('ui.sharing') })
  }
  if (perms.admin) {
    list.push(
      { id: 'users', title: t('general.userManagement'), icon: 'system-users', section: t('ui.administration') },
      { id: 'access', title: t('general.access'), icon: 'emblem-system', section: t('ui.administration') },
      { id: 'groups', title: t('general.groups'), icon: 'system-users', section: t('ui.administration') },
      { id: 'quotas', title: t('ui.folderQuotas'), icon: 'drive-harddisk', section: t('ui.administration') },
      { id: 'media', title: t('general.media'), icon: 'video-x-generic', section: t('ui.administration') },
      { id: 'system', title: t('settings.systemAdmin'), icon: 'preferences-system', section: t('ui.administration') },
    )
  }
  return list
})

const tools = computed(() => [
  { id: 'sizeViewer', name: t('tools.sizeAnalyzer.name') },
  { id: 'duplicateFinder', name: t('tools.duplicateFinder.name') },
  { id: 'advancedSearch', name: t('tools.advancedSearch.name') },
  { id: 'fileWatcher', name: t('tools.fileWatcher.name') },
  { id: 'activityViewer', name: t('tools.activityViewer.name') },
  { id: 'iconPicker', name: t('tools.materialIconPicker.name') },
])

const activeTool = computed(() => String(route.params.toolName || ''))
const currentTool = computed(() => tools.value.find((tool) => tool.id === activeTool.value))

const section = computed(() => {
  if (route.name === 'settings') return 'settings'
  if (route.name === 'tools') return 'tools'
  if (route.name === 'files') return appState.currentIsFile ? 'preview' : 'files'
  return 'files'
})

const settingsCategory = computed(() => {
  const value = String(route.query.category || 'appearance')
  return settingsCategories.value.some((item) => item.id === value) ? value : 'appearance'
})

const pageTitle = computed(() => {
  if (section.value === 'settings') {
    return settingsCategories.value.find((item) => item.id === settingsCategory.value)?.title || t('general.settings')
  }
  if (section.value === 'tools') return currentTool.value?.name || t('tools.title')
  if (section.value === 'files' || section.value === 'preview') {
    return appState.currentTitle || t('general.files')
  }
  return globalVars.name || 'FileBrowser'
})

const settingsSections = computed(() => {
  const groups = []
  for (const item of settingsCategories.value) {
    let group = groups.find((entry) => entry.title === item.section)
    if (!group) {
      group = { title: item.section, items: [] }
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
})

const defaultSidebarLinks = computed(() =>
  Object.entries(appState.sources || {}).map(([name, info]) => ({
    name: info?.name || name,
    category: 'source',
    target: '/',
    sourceName: name,
    icon: '',
  })),
)

const sidebarLinks = computed(() => {
  const custom = appState.user?.sidebarLinks
  return Array.isArray(custom) && custom.length ? custom : defaultSidebarLinks.value
})

const KNOWN_SIDEBAR_ICONS = new Set([
  'add', 'appearance', 'applications-system', 'audio-x-generic', 'avatar-default', 'back', 'check', 'close',
  'circle-check', 'completed', 'dialog-error', 'dialog-information', 'dialog-warning', 'document-new',
  'document-open', 'document-save', 'document-send', 'down', 'drive-harddisk', 'edit-delete', 'emblem-system',
  'folder', 'folder-new', 'folder-saved-search', 'go-next', 'go-previous', 'help', 'image-x-generic', 'info',
  'keyboard', 'list', 'list-add', 'list-remove', 'media-playback-start', 'mail-send', 'menu', 'network-server',
  'next', 'offline', 'open-menu', 'pan-down', 'pan-end', 'pan-up', 'preferences', 'preferences-system', 'search',
  'sidebar-show', 'star', 'star-filled', 'starred', 'system-search', 'system-users', 'text-x-generic', 'tasks',
  'trash', 'undo', 'user-home', 'utilities-terminal', 'video-x-generic', 'view-grid', 'view-reveal',
  'view-conceal', 'view-filter', 'view-list', 'window-close', 'chevron-down', 'chevron-right', 'palette',
])

const toolAccessMap = computed(() => (
  appState.user?.effectiveToolAccess && typeof appState.user.effectiveToolAccess === 'object'
    ? appState.user.effectiveToolAccess
    : null
))

const hasAnyTools = computed(() => {
  const map = toolAccessMap.value
  if (map) return Object.values(map).some(Boolean)
  const fallback = appState.user?.toolAccess
  if (fallback && typeof fallback === 'object' && Object.keys(fallback).length) {
    return Object.values(fallback).some(Boolean)
  }
  return true
})

const hasToolsSidebarLink = computed(() => sidebarLinks.value.some((link) => (
  link?.category === 'tool' && String(link?.target || '').startsWith('/tools')
)))

function isSourceSidebarLink(link) {
  const category = String(link?.category || '')
  if (!category) return Boolean(link?.sourceName)
  return category.startsWith('source')
}

function baseSidebarCategory(category) {
  return String(category || '').replace(/-root$/, '')
}

function isHybridSidebarLink(link) {
  const base = baseSidebarCategory(link?.category)
  return base === 'source-hybrid' || base === 'source-hybrid-2'
}

function isSourceLinkAvailable(link) {
  return Boolean(link?.sourceName && appState.sources?.[link.sourceName])
}

function toolIdFromTarget(target) {
  const path = String(target || '').split(/[?#]/)[0]
  if (!path || path === '/tools' || path === '/tools/') return ''
  const match = path.match(/^\/tools\/([^/]+)/)
  return match ? match[1] : ''
}

function isToolLinkAvailable(link) {
  const target = String(link?.target || '/tools')
  if (target.split(/[?#]/)[0] === '/tools') return hasAnyTools.value
  const toolId = toolIdFromTarget(target)
  if (!toolId) return false
  const map = toolAccessMap.value
  const alias = toolId === 'iconPicker' ? 'materialIconPicker' : toolId
  if (map) return Boolean(map[toolId] ?? map[alias])
  const toolAccess = appState.user?.toolAccess
  if (toolAccess && typeof toolAccess === 'object') {
    if (toolId in toolAccess) return Boolean(toolAccess[toolId])
    if (alias in toolAccess) return Boolean(toolAccess[alias])
  }
  return true
}

function isSidebarLinkDisabled(link) {
  if (!link || link.category === 'divider') return false
  if (isSourceSidebarLink(link)) return !isSourceLinkAvailable(link)
  if (link.category === 'tool') return !isToolLinkAvailable(link)
  if (link.category === 'custom') return !String(link.target || '').trim()
  return false
}

function sidebarLinkIcon(link) {
  if (link?.category === 'divider') return 'list'
  if (link?.icon && KNOWN_SIDEBAR_ICONS.has(link.icon)) return link.icon
  if (link?.category === 'tool') return 'applications-system'
  return 'folder'
}

function sidebarLinkLabel(link) {
  if (!link) return ''
  if (link.name) return link.name
  if (isSourceSidebarLink(link)) {
    return appState.sources?.[link.sourceName]?.name || link.sourceName || t('general.source')
  }
  if (link.category === 'tool') {
    const id = toolIdFromTarget(link.target)
    if (!id) return t('tools.title')
    const alias = id === 'materialIconPicker' ? 'iconPicker' : id
    return tools.value.find((tool) => tool.id === alias)?.name || t('general.tool')
  }
  if (link.category === 'divider') return t('general.divider')
  return link.target || t('sidebar.customLink')
}

function sidebarUsagePercent(link) {
  const info = appState.sources?.[link?.sourceName]
  const used = Number(info?.used) || 0
  const total = Number(info?.total) || 0
  if (total <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((used / total) * 100)))
}

function isSidebarLinkActive(link) {
  if (!link || link.category === 'divider') return false
  if (isSourceSidebarLink(link)) {
    return route.name === 'files' && appState.currentSource === link.sourceName
  }
  const target = String(link.target || '')
  if (link.category === 'tool') {
    if (route.name !== 'tools') return false
    const id = toolIdFromTarget(target)
    if (!id) return !activeTool.value
    return activeTool.value === id || (id === 'materialIconPicker' && activeTool.value === 'iconPicker')
  }
  if (/^https?:\/\//i.test(target)) return false
  const pathOnly = target.split(/[?#]/)[0]
  if (!pathOnly) return false
  return route.path === pathOnly || route.path.startsWith(`${pathOnly.replace(/\/$/, '')}/`)
}

function openSidebarLink(link) {
  if (!link || link.category === 'divider' || isSidebarLinkDisabled(link)) return
  if (isSourceSidebarLink(link)) {
    searchOpen.value = false
    query.value = ''
    router.push(filesRoute(link.sourceName, link.target || '/'))
    selectSidebar()
    return
  }
  if (link.category === 'tool') {
    const id = toolIdFromTarget(link.target)
    if (id) {
      const toolName = id === 'materialIconPicker' ? 'iconPicker' : id
      router.push({ name: 'tools', params: { toolName } })
    } else {
      router.push({ name: 'tools' })
    }
    selectSidebar()
    return
  }
  const target = String(link.target || '').trim()
  if (!target || target === '#') return
  if (/^https?:\/\//i.test(target)) {
    window.open(target, '_blank', 'noopener,noreferrer')
    selectSidebar()
    return
  }
  router.push(target.startsWith('/') ? target : `/${target}`)
  selectSidebar()
}

function goSidebarHome() {
  searchOpen.value = false
  query.value = ''
  const source = defaultSource()
  if (source) router.push(filesRoute(source, '/'))
  else router.push('/')
  selectSidebar()
}

function toggleSidebarMode() {
  sidebarMode.value = sidebarMode.value === 'navigation' ? 'links' : 'navigation'
}

const menuSections = computed(() => [
  [
    { label: t('ui.newFolderMenu'), action: 'new-folder', icon: 'folder-new', disabled: !filesStatus.value.canCreate },
    { label: t('prompts.newFile'), action: 'new-file', icon: 'document-new', disabled: !filesStatus.value.canModify },
    { label: t('ui.uploadFilesMenu'), action: 'upload', icon: 'document-send', disabled: !filesStatus.value.canCreate },
    { label: t('slideshow.start'), action: 'slideshow', icon: 'media-playback-start', disabled: !filesStatus.value.canSlideshow },
  ],
  [
    ...(installAvailable.value ? [{ label: t('pwa.install'), action: 'install-pwa', icon: 'folder-download' }] : []),
    { label: t('ui.preferences'), action: 'preferences', icon: 'preferences' },
    { label: t('ui.keyboardShortcuts'), action: 'shortcuts', icon: 'keyboard' },
    { label: t('ui.aboutApp', { name: globalVars.name || 'FileBrowser' }), action: 'about', icon: 'info' },
  ],
])

function selectSidebar() {
  if (window.innerWidth <= 700) sidebarVisible.value = false
}

function openFolder(sourceName) {
  if (!sourceName) return
  searchOpen.value = false
  query.value = ''
  router.push(filesRoute(sourceName, '/'))
  selectSidebar()
}

function openSettings(category = 'appearance') {
  const target = { name: 'settings', query: { category } }
  if (route.name === 'settings') router.replace(target)
  else router.push(target)
  selectSidebar()
}

function leaveSettings() {
  if (window.history.state?.back) router.back()
  else router.push(defaultSource() ? filesRoute(defaultSource(), '/') : { name: 'files' })
  selectSidebar()
}

function openTools() {
  router.push({ name: 'tools' })
  selectSidebar()
}

function openTool(id) {
  router.push({ name: 'tools', params: { toolName: id } })
}

function backFromTool() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'tools' })
}

function leavePreview() {
  if (filesViewRef.value?.goParent) filesViewRef.value.goParent()
  else router.push(filesRoute(appState.currentSource || defaultSource(), parentPath(appState.currentPath)))
}

async function logout() {
  const result = await logoutUser()
  searchOpen.value = false
  query.value = ''
  sidebarVisible.value = window.innerWidth > 700
  const logoutUrl = result?.logoutUrl
  const defaultLoginUrl = `${globalVars.baseURL}login`
  if (logoutUrl && logoutUrl !== defaultLoginUrl && !logoutUrl.endsWith(`${globalVars.baseURL}login`)) {
    window.location.href = logoutUrl
    return
  }
  router.replace({ name: 'login' })
  showToast({ title: t('ui.signedOut') })
}

function onFilesStatus(status) {
  filesStatus.value = status
}

function clearSearch() {
  query.value = ''
  searchOpen.value = false
  nextTick(() => searchButtonEl.value?.focus())
}

function openSearch() {
  if (route.name !== 'files') {
    if (defaultSource()) router.push(filesRoute(defaultSource(), '/'))
  }
  searchOpen.value = true
  nextTick(() => searchBarRef.value?.focus())
}

function closeSearch() {
  searchOpen.value = false
  query.value = ''
  nextTick(() => searchButtonEl.value?.focus())
}

function toggleSearch() {
  if (searchOpen.value) closeSearch()
  else openSearch()
}

function callFilesAction(name, ...args) {
  const view = filesViewRef.value
  if (view && typeof view[name] === 'function') {
    view[name](...args)
    return true
  }
  return false
}

function onMenuSelect(action) {
  switch (action) {
    case 'new-folder':
      if (!callFilesAction('newFolder')) {
        showToast({ title: t('ui.openFolderToCreate') })
      }
      break
    case 'new-file':
      if (!callFilesAction('newFile')) {
        showToast({ title: t('ui.openFolderToCreate') })
      }
      break
    case 'upload':
      if (!callFilesAction('upload')) {
        showToast({ title: t('ui.openFolderToUpload') })
      }
      break
    case 'slideshow':
      callFilesAction('openSlideshow')
      break
    case 'install-pwa':
      void promptInstall()
      break
    case 'preferences':
      openSettings('appearance')
      break
    case 'shortcuts':
      showShortcuts.value = true
      break
    case 'about':
      showAbout.value = true
      break
  }
}

function clearSelection() {
  callFilesAction('clearSelection')
}

function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

function onKeydown(event) {
  if (route.name === 'login') return
  if (document.querySelector('dialog[open]')) return
  const mod = event.ctrlKey || event.metaKey

  if (mod && (event.key === '?' || (event.key === '/' && event.shiftKey))) {
    event.preventDefault()
    showShortcuts.value = true
    return
  }
  if (mod && event.key.toLowerCase() === 'f') {
    event.preventDefault()
    if (section.value === 'files') toggleSearch()
    return
  }
  if (mod && event.key === ',') {
    event.preventDefault()
    openSettings('appearance')
    return
  }
  if (mod && event.key.toLowerCase() === 'b') {
    event.preventDefault()
    sidebarVisible.value = !sidebarVisible.value
    return
  }
  if (mod && ['F1', 'F2', 'F3'].includes(event.key) && section.value === 'files') {
    if (isTypingTarget(event.target)) return
    event.preventDefault()
    const family = event.key === 'F1' ? 'normal' : event.key === 'F2' ? 'icons' : 'list'
    callFilesAction('setViewModeFamily', family)
    return
  }
  if (event.key === 'F1' && !mod && !event.altKey) {
    event.preventDefault()
    if (!document.querySelector('dialog[open]')) showShortcuts.value = true
    return
  }
  if (event.key === 'F2' && !mod && !event.altKey && section.value === 'files') {
    if (isTypingTarget(event.target)) return
    event.preventDefault()
    callFilesAction('renameSelected')
    return
  }
  if (event.key === 'F4' && !mod && !event.altKey && section.value === 'files') {
    event.preventDefault()
    callFilesAction('reload')
    return
  }
  if (mod && event.shiftKey && event.key.toLowerCase() === 'n' && section.value === 'files') {
    if (isTypingTarget(event.target)) return
    event.preventDefault()
    if (!callFilesAction('newFile')) showToast({ title: t('ui.openFolderToCreate') })
    return
  }
  if (event.key === 'Delete' && !mod && !event.altKey && section.value === 'files') {
    if (isTypingTarget(event.target)) return
    if (filesStatus.value.selectedCount > 0) {
      event.preventDefault()
      callFilesAction('deleteSelected')
    }
    return
  }
  if (event.key === 'F10') {
    event.preventDefault()
    menuRef.value?.open()
    return
  }
  if (event.key === 'Escape' && searchOpen.value) {
    event.preventDefault()
    closeSearch()
    return
  }
  if (event.key === 'ArrowLeft' && event.altKey) {
    if (section.value === 'settings') {
      event.preventDefault()
      leaveSettings()
      return
    }
    if (section.value === 'preview') {
      event.preventDefault()
      leavePreview()
      return
    }
    if (window.history.state?.back) {
      event.preventDefault()
      router.back()
      return
    }
  }
  if (event.key === 'ArrowRight' && event.altKey && section.value === 'preview') {
    event.preventDefault()
    callFilesAction('stepFile', 1)
    return
  }
  if (mod || event.altKey) return
  if (menuRef.value?.isOpen()) return
  if (section.value !== 'files' || searchOpen.value) return
  if (isTypingTarget(event.target)) return
  if (event.key.length === 1 && event.key !== ' ' && event.key !== '/') {
    event.preventDefault()
    searchOpen.value = true
    query.value = event.key
    nextTick(() => searchBarRef.value?.focus())
  }
}

function onMainScroll(event) {
  headerScrolled.value = (event.target?.scrollTop || 0) > 1
}

watch(
  () => route.fullPath,
  () => {
    headerScrolled.value = false
    if (mainPaneEl.value) mainPaneEl.value.scrollTop = 0
    if (searchOpen.value) {
      searchOpen.value = false
      query.value = ''
    }
  },
)

let mobileQuery = null
function onViewportChange(event) {
  if (event.matches) sidebarVisible.value = false
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  mobileQuery = window.matchMedia('(max-width: 700px)')
  mobileQuery.addEventListener('change', onViewportChange)
})

onBeforeUnmount(() => {
  stopRealtime()
  window.removeEventListener('keydown', onKeydown)
  mobileQuery?.removeEventListener('change', onViewportChange)
})

const sourceCount = computed(() => sourceNames().length)

watch([locale, pageTitle], () => {
  if (route.name === 'publicShare') return
  const label = route.name === 'login' ? t('general.login') : pageTitle.value
  document.title = `${globalVars.name || 'FileBrowser'} - ${label}`
})
</script>

<template>
  <HalloweenLightning v-if="theme === 'halloween'" />
  <div v-if="route.name === 'login'" class="app-shell">
    <LoginView />
    <ToastOverlay />
  </div>

  <div v-else-if="route.name === 'publicShare'" class="app-shell public-share-app">
    <ToastOverlay />
    <PublicShareView />
  </div>

  <div v-else class="app-shell app-shell--split">
    <ToastOverlay />

    <Transition name="fade">
      <div
        v-if="sidebarVisible"
        class="sidebar-backdrop"
        aria-hidden="true"
        @click="sidebarVisible = false"
      />
    </Transition>

    <div class="sidebar-shell" :class="{ collapsed: !sidebarVisible }">
      <nav
        class="sidebar"
        :inert="!sidebarVisible"
        :aria-hidden="!sidebarVisible"
        :aria-label="t('ui.sidebar')"
      >
        <template v-if="section === 'settings'">
          <div class="sidebar-scroll-area">
            <template v-for="group in settingsSections" :key="group.title">
              <div class="sidebar-section-title">{{ group.title }}</div>
              <button
                v-for="item in group.items"
                :key="item.id"
                type="button"
                class="sidebar-item"
                :class="{ active: settingsCategory === item.id }"
                :aria-current="settingsCategory === item.id ? 'page' : undefined"
                @click="openSettings(item.id)"
              >
                <AppIcon :name="item.icon" />
                <span class="sidebar-item-label">{{ item.title }}</span>
              </button>
            </template>
          </div>
        </template>

        <template v-else>
          <div class="sidebar-scroll-area">
            <div class="sidebar-section-header">
              <SidebarAccountMenu
                compact
                :user-name="appState.user?.username || t('ui.account')"
                @account-settings="openSettings('account')"
                @logout="logout"
              />
              <div class="sidebar-section-actions">
                <button
                  type="button"
                  class="icon-button small sidebar-action-button"
                  :aria-label="t('sidebar.switchMode')"
                  :aria-pressed="sidebarMode === 'navigation'"
                  @click="toggleSidebarMode"
                >
                  <AppIcon :name="sidebarMode === 'navigation' ? 'folder' : 'view-list'" :size="14" />
                </button>
                <button
                  type="button"
                  class="icon-button small sidebar-action-button"
                  :aria-label="t('sidebar.customizeLinks')"
                  @click="showSidebarLinksDialog = true"
                >
                  <AppIcon name="document-edit" :size="14" />
                </button>
              </div>
            </div>

            <p v-if="sourceCount === 0" class="sidebar-empty-note">{{ t('ui.noSourcesAvailable') }}</p>

            <template v-if="sidebarMode === 'links'">
              <template v-for="(link, index) in sidebarLinks" :key="`${link.category || 'source'}:${link.sourceName || ''}:${link.target || ''}:${index}`">
                <div v-if="link.category === 'divider'" class="sidebar-divider-container">
                  <hr v-if="!link.name || String(link.name).toLowerCase() === 'divider'" class="sidebar-divider" />
                  <span v-else class="sidebar-divider-text">{{ link.name }}</span>
                </div>
                <button
                  v-else
                  type="button"
                  class="sidebar-item sidebar-link-item"
                  :class="{
                    active: isSidebarLinkActive(link),
                    disabled: isSidebarLinkDisabled(link),
                  }"
                  :aria-current="isSidebarLinkActive(link) ? 'page' : undefined"
                  :disabled="isSidebarLinkDisabled(link)"
                  @click="openSidebarLink(link)"
                >
                  <AppIcon :name="sidebarLinkIcon(link)" />
                  <span class="sidebar-link-content">
                    <span class="sidebar-item-label">{{ sidebarLinkLabel(link) }}</span>
                    <span
                      v-if="isHybridSidebarLink(link) && isSourceLinkAvailable(link)"
                      class="sidebar-usage-bar"
                      aria-hidden="true"
                    >
                      <span :style="{ width: `${sidebarUsagePercent(link)}%` }"></span>
                    </span>
                  </span>
                </button>
              </template>
            </template>

            <FileTree v-else @navigate="selectSidebar" />
          </div>


        </template>

      </nav>
    </div>

    <div class="main-column">
      <ToolbarView>
        <template #top>
          <HeaderBar :class="{ 'is-scrolled': headerScrolled }">
            <template #start>
              <template v-if="section === 'settings'">
                <button
                  type="button"
                  class="icon-button"
                  :aria-label="t('ui.backToFiles')"
                  @click="leaveSettings"
                >
                  <AppIcon name="go-previous" />
                </button>
                <button
                  v-if="!sidebarVisible"
                  type="button"
                  class="icon-button"
                  :aria-label="t('ui.showSettingsCategories')"
                  @click="sidebarVisible = true"
                >
                  <AppIcon name="sidebar-show" />
                </button>
              </template>
              <button
                v-else-if="section === 'preview'"
                type="button"
                class="icon-button"
                :aria-label="t('general.back')"
                @click="leavePreview"
              >
                <AppIcon name="go-previous" />
              </button>
              <button
                v-else
                type="button"
                class="icon-button sidebar-toggle-button"
                :aria-label="t('ui.toggleSidebar')"
                :aria-pressed="sidebarVisible"
                @click="sidebarVisible = !sidebarVisible"
              >
                <AppIcon name="sidebar-show" />
              </button>
              <button
                type="button"
                class="icon-button headerbar-home-button"
                :aria-label="t('general.home')"
                @click="goSidebarHome"
              >
                <AppIcon name="user-home" />
              </button>
            </template>

            <template #title>
              <SearchBar
                v-if="searchOpen && section === 'files'"
                ref="searchBarRef"
                :model-value="query"
                :filters="searchFilters"
                :filters-disabled="Boolean(appState.user?.disableSearchOptions)"
                @update:model-value="query = $event"
                @update:filters="updateSearchFilters"
                @close="closeSearch"
              />
              <span v-else class="window-title">{{ pageTitle }}</span>
            </template>

            <template #end>
              <button
                v-if="section === 'preview'"
                type="button"
                class="icon-button"
                :aria-label="t('general.details')"
                :aria-pressed="appState.previewDetailsOpen"
                @click="appState.previewDetailsOpen = !appState.previewDetailsOpen"
              >
                <AppIcon name="info" />
              </button>
              <button
                v-if="section === 'files'"
                ref="searchButtonEl"
                type="button"
                class="icon-button"
                :aria-label="t('general.search')"
                :aria-pressed="searchOpen"
                @click="toggleSearch"
              >
                <AppIcon name="system-search" />
              </button>

              <MenuButton ref="menuRef" :sections="menuSections" @select="onMenuSelect" />
            </template>
          </HeaderBar>
        </template>

        <main ref="mainPaneEl" class="main-pane" :class="{ 'main-pane--files': route.name === 'files' }" @scroll.passive="onMainScroll">
          <FilesView
            v-if="route.name === 'files'"
            ref="filesViewRef"
            :query="query"
            :filters="searchFilters"
            @status="onFilesStatus"
            @clear-search="clearSearch"
          />

          <ToolsView
            v-else-if="route.name === 'tools'"
            :tool-id="activeTool"
            @open-tool="openTool"
            @toast="showToast({ title: $event })"
          />

          <SettingsView
            v-else-if="route.name === 'settings'"
            :category="settingsCategory"
            :theme="theme"
            :accent="accent"
            @update:theme="theme = $event"
            @update:accent="accent = $event"
            @toast="showToast({ title: $event })"
            @logout="logout"
          />

        </main>

        <template #bottom>
          <div v-if="section === 'files'" class="action-bar">
            <template v-if="filesStatus.uploading">
              <span class="action-bar-info">
                {{ filesStatus.uploadActive ? t('ui.uploadingProgress', { progress: filesStatus.uploadProgress }) : t('general.paused') }}
              </span>
              <div class="action-bar-progress">
                <span :style="{ width: `${filesStatus.uploadProgress}%` }"></span>
              </div>
              <div class="action-bar-actions upload-action-bar-actions">
                <button
                  v-if="filesStatus.uploadActive"
                  type="button"
                  class="btn flat upload-bar-btn"
                  :aria-label="t('general.pause')"
                  @click="callFilesAction('pauseAllUploads')"
                >
                  {{ t('general.pause') }}
                </button>
                <button
                  v-else
                  type="button"
                  class="btn flat upload-bar-btn"
                  :aria-label="t('general.resume')"
                  @click="callFilesAction('resumeAllUploads')"
                >
                  {{ t('general.resume') }}
                </button>
                <button
                  type="button"
                  class="btn flat destructive upload-bar-btn"
                  :aria-label="t('general.cancel')"
                  @click="callFilesAction('cancelAllUploads')"
                >
                  {{ t('general.cancel') }}
                </button>
                <button
                  type="button"
                  class="icon-button small"
                  :aria-label="t('ui.uploadQueue')"
                  @click="callFilesAction('openUploadQueue')"
                >
                  <AppIcon name="tasks" :size="16" />
                </button>
              </div>
            </template>
            <template v-else-if="filesStatus.selectedCount > 0">
              <span class="action-bar-info">{{ t('ui.selectedCount', { count: filesStatus.selectedCount }) }}</span>
              <div class="action-bar-actions">
                <button type="button" class="btn flat" :aria-label="t('general.copy')" @click="callFilesAction('copySelected')">
                  <AppIcon name="edit-copy" />
                  <span class="hidden-mobile">{{ t('general.copy') }}</span>
                </button>
                <button type="button" class="btn flat" :aria-label="t('general.move')" @click="callFilesAction('moveSelected')">
                  <AppIcon name="go-jump" />
                  <span class="hidden-mobile">{{ t('general.move') }}</span>
                </button>
                <button v-if="filesStatus.canRename" type="button" class="btn flat" :aria-label="t('general.rename')" @click="callFilesAction('renameSelected')">
                  <AppIcon name="document-edit" />
                  <span class="hidden-mobile">{{ t('general.rename') }}</span>
                </button>
                <button type="button" class="btn flat" :aria-label="t('general.download')" @click="callFilesAction('downloadSelected')">
                  <AppIcon name="folder-download" />
                  <span class="hidden-mobile">{{ t('general.download') }}</span>
                </button>
                <button type="button" class="btn flat" :aria-label="t('general.share')" @click="callFilesAction('shareSelected')">
                  <AppIcon name="mail-send" />
                  <span class="hidden-mobile">{{ t('general.share') }}</span>
                </button>
                <button type="button" class="btn flat destructive" :aria-label="t('general.delete')" @click="callFilesAction('deleteSelected')">
                  <AppIcon name="edit-delete" />
                  <span class="hidden-mobile">{{ t('general.delete') }}</span>
                </button>
              </div>
            </template>
            <template v-else>
              <button
                v-if="filesStatus.uploadQueueCount > 0"
                type="button"
                class="icon-button small action-bar-queue-button"
                :aria-label="t('ui.uploadQueue')"
                @click="callFilesAction('openUploadQueue')"
              >
                <AppIcon name="tasks" />
              </button>
              <div class="action-bar-actions">
                <button
                  type="button"
                  class="icon-button small hidden-mobile"
                  :aria-label="t('prompts.newFile')"
                  :disabled="!filesStatus.canModify"
                  @click="callFilesAction('newFile')"
                >
                  <AppIcon name="document-new" />
                </button>
                <button
                  type="button"
                  class="icon-button small hidden-mobile"
                  :aria-label="t('general.newFolder')"
                  :disabled="!filesStatus.canCreate"
                  @click="callFilesAction('newFolder')"
                >
                  <AppIcon name="folder-new" />
                </button>
                <button
                  type="button"
                  class="icon-button small hidden-mobile"
                  :aria-label="t('ui.uploadFiles')"
                  :disabled="!filesStatus.canCreate"
                  @click="callFilesAction('upload')"
                >
                  <AppIcon name="document-send" />
                </button>
                <button
                  type="button"
                  class="icon-button small hidden-mobile"
                  :aria-label="t('ui.shareCurrentFolder')"
                  @click="callFilesAction('shareSelected')"
                >
                  <AppIcon name="mail-send" />
                </button>
              </div>
            </template>
          </div>
        </template>
      </ToolbarView>
    </div>

    <ShortcutsDialog v-model:open="showShortcuts" />
    <AboutDialog v-model:open="showAbout" />
    <SidebarLinksDialog v-model:open="showSidebarLinksDialog" />
  </div>
</template>
