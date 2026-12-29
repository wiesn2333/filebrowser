<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AboutDialog from './components/AboutDialog.vue'
import AppIcon from './components/AppIcon.vue'
import HeaderBar from './components/HeaderBar.vue'
import MenuButton from './components/MenuButton.vue'
import SearchBar from './components/SearchBar.vue'
import SidebarAccountMenu from './components/SidebarAccountMenu.vue'
import ShortcutsDialog from './components/ShortcutsDialog.vue'
import ToastOverlay from './components/ToastOverlay.vue'
import ToolbarView from './components/ToolbarView.vue'
import FilesView from './views/FilesView.vue'
import LoginView from './views/LoginView.vue'
import SettingsView from './views/SettingsView.vue'
import { parentPath } from './api/client.js'
import { appState, defaultSource, logoutUser, sourceNames } from './store/app.js'
import { globalVars } from './config.js'
import { filesRoute } from './router/index.js'
import { useTheme } from './composables/useTheme.js'
import { showToast } from './composables/useToasts.js'

const route = useRoute()
const router = useRouter()
const { theme, accent } = useTheme()

const sidebarVisible = ref(window.innerWidth > 700)
const searchButtonEl = ref(null)
const searchBarRef = ref(null)
const searchOpen = ref(false)
const query = ref('')
const showAbout = ref(false)
const showShortcuts = ref(false)
const menuRef = ref(null)
const filesViewRef = ref(null)

const filesStatus = ref({
  isFile: false,
  folderCount: 0,
  fileCount: 0,
  selectedCount: 0,
  canRename: false,
  uploading: false,
  uploadProgress: 0,
  hasPrev: false,
  hasNext: false,
})

const settingsCategories = [
  { id: 'appearance', title: 'Appearance', icon: 'appearance', section: 'Personal' },
  { id: 'account', title: 'Account', icon: 'avatar-default', section: 'Account' },
]

const section = computed(() => {
  if (route.name === 'settings') return 'settings'
  if (route.name === 'files') return appState.currentIsFile ? 'preview' : 'files'
  return 'files'
})

const settingsCategory = computed(() => {
  const value = String(route.query.category || 'appearance')
  return settingsCategories.some((item) => item.id === value) ? value : 'appearance'
})

const pageTitle = computed(() => {
  if (section.value === 'settings') {
    return settingsCategories.find((item) => item.id === settingsCategory.value)?.title || 'Settings'
  }
  if (section.value === 'files' || section.value === 'preview') {
    return appState.currentTitle || 'Files'
  }
  return globalVars.name || 'FileBrowser'
})

const settingsSections = computed(() => {
  const groups = []
  for (const item of settingsCategories) {
    let group = groups.find((entry) => entry.title === item.section)
    if (!group) {
      group = { title: item.section, items: [] }
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
})

const filesSidebarLinks = computed(() =>
  Object.entries(appState.sources || {}).map(([name, info]) => ({
    name,
    label: info?.name || name,
    icon: 'folder',
  })),
)

const menuSections = [
  [
    { label: 'New Folder…', action: 'new-folder', icon: 'folder-new' },
    { label: 'Upload Files…', action: 'upload', icon: 'document-send' },
  ],
  [
    { label: 'Preferences', action: 'preferences', icon: 'preferences' },
    { label: 'Keyboard Shortcuts', action: 'shortcuts', icon: 'keyboard' },
    { label: `About ${globalVars.name || 'FileBrowser'}`, action: 'about', icon: 'info' },
  ],
]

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
  showToast({ title: 'Signed out' })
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
        showToast({ title: 'Open a folder to create a new folder' })
      }
      break
    case 'upload':
      if (!callFilesAction('upload')) {
        showToast({ title: 'Open a folder to upload files' })
      }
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

watch(
  () => route.fullPath,
  () => {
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
  window.removeEventListener('keydown', onKeydown)
  mobileQuery?.removeEventListener('change', onViewportChange)
})

const sourceCount = computed(() => sourceNames().length)
</script>

<template>
  <div v-if="route.name === 'login'" class="app-shell">
    <LoginView />
    <ToastOverlay />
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
        aria-label="Sidebar"
      >
        <template v-if="section === 'settings'">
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
        </template>

        <template v-else>
          <div class="sidebar-section-title">Places</div>
          <p v-if="sourceCount === 0" class="sidebar-empty-note">No sources available</p>
          <button
            v-for="link in filesSidebarLinks"
            :key="link.name"
            type="button"
            class="sidebar-item"
            :class="{ active: route.name === 'files' && appState.currentSource === link.name }"
            :aria-current="route.name === 'files' && appState.currentSource === link.name ? 'page' : undefined"
            @click="openFolder(link.name)"
          >
            <AppIcon :name="link.icon" />
            <span class="sidebar-item-label">{{ link.label }}</span>
          </button>

          <div class="sidebar-section-title">Application</div>
          <button
            type="button"
            class="sidebar-item"
            @click="openSettings('appearance')"
          >
            <AppIcon name="preferences-system" />
            <span class="sidebar-item-label">Settings</span>
          </button>
        </template>

        <div class="sidebar-spacer" />

        <div v-if="section !== 'settings'" class="sidebar-user">
          <SidebarAccountMenu
            :user-name="appState.user?.username || 'Account'"
            @account-settings="openSettings('account')"
            @logout="logout"
          />
        </div>
      </nav>
    </div>

    <div class="main-column">
      <ToolbarView>
        <template #top>
          <HeaderBar>
            <template #start>
              <template v-if="section === 'settings'">
                <button
                  type="button"
                  class="icon-button"
                  aria-label="Back to Files"
                  data-tooltip="Back to Files"
                  @click="leaveSettings"
                >
                  <AppIcon name="go-previous" />
                </button>
                <button
                  v-if="!sidebarVisible"
                  type="button"
                  class="icon-button"
                  aria-label="Show Settings Categories"
                  data-tooltip="Show Settings Categories"
                  @click="sidebarVisible = true"
                >
                  <AppIcon name="sidebar-show" />
                </button>
              </template>
              <button
                v-else-if="section === 'preview'"
                type="button"
                class="icon-button"
                aria-label="Back"
                data-tooltip="Back"
                @click="leavePreview"
              >
                <AppIcon name="go-previous" />
              </button>
              <button
                v-else
                type="button"
                class="icon-button sidebar-toggle-button"
                aria-label="Toggle Sidebar"
                data-tooltip="Toggle Sidebar"
                :aria-pressed="sidebarVisible"
                @click="sidebarVisible = !sidebarVisible"
              >
                <AppIcon name="sidebar-show" />
              </button>
            </template>

            <template #title>
              <SearchBar
                v-if="searchOpen && section === 'files'"
                ref="searchBarRef"
                :model-value="query"
                @update:model-value="query = $event"
                @close="closeSearch"
              />
              <span v-else class="window-title">{{ pageTitle }}</span>
            </template>

            <template #end>
              <template v-if="section === 'preview'">
                <button
                  type="button"
                  class="icon-button"
                  aria-label="Previous File"
                  data-tooltip="Previous File"
                  :disabled="!filesStatus.hasPrev"
                  @click="callFilesAction('stepFile', -1)"
                >
                  <AppIcon name="go-previous" />
                </button>
                <button
                  type="button"
                  class="icon-button"
                  aria-label="Next File"
                  data-tooltip="Next File"
                  :disabled="!filesStatus.hasNext"
                  @click="callFilesAction('stepFile', 1)"
                >
                  <AppIcon name="go-next" />
                </button>
              </template>
              <button
                v-else-if="section === 'files'"
                ref="searchButtonEl"
                type="button"
                class="icon-button"
                aria-label="Search"
                data-tooltip="Search"
                :aria-pressed="searchOpen"
                @click="toggleSearch"
              >
                <AppIcon name="system-search" />
              </button>

              <MenuButton ref="menuRef" :sections="menuSections" @select="onMenuSelect" />
            </template>
          </HeaderBar>
        </template>

        <main class="main-pane" :class="{ 'main-pane--files': route.name === 'files' }">
          <FilesView
            v-if="route.name === 'files'"
            ref="filesViewRef"
            :query="query"
            @status="onFilesStatus"
            @clear-search="clearSearch"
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
              <span class="action-bar-info">Uploading… {{ filesStatus.uploadProgress }}%</span>
              <div class="action-bar-progress">
                <span :style="{ width: `${filesStatus.uploadProgress}%` }"></span>
              </div>
            </template>
            <template v-else-if="filesStatus.selectedCount > 0">
              <span class="action-bar-info">{{ filesStatus.selectedCount }} selected</span>
              <div class="action-bar-actions">
                <button type="button" class="btn flat" aria-label="Copy" data-tooltip="Copy" @click="callFilesAction('copySelected')">
                  <AppIcon name="document-new" />
                  <span class="hidden-mobile">Copy</span>
                </button>
                <button type="button" class="btn flat" aria-label="Move" data-tooltip="Move" @click="callFilesAction('moveSelected')">
                  <AppIcon name="go-next" />
                  <span class="hidden-mobile">Move</span>
                </button>
                <button v-if="filesStatus.canRename" type="button" class="btn flat" aria-label="Rename" data-tooltip="Rename" @click="callFilesAction('renameSelected')">
                  <AppIcon name="document-save" />
                  <span class="hidden-mobile">Rename</span>
                </button>
                <button type="button" class="btn flat" aria-label="Download" data-tooltip="Download" @click="callFilesAction('downloadSelected')">
                  <AppIcon name="document-save" />
                  <span class="hidden-mobile">Download</span>
                </button>
                <button type="button" class="btn flat destructive" aria-label="Delete" data-tooltip="Delete" @click="callFilesAction('deleteSelected')">
                  <AppIcon name="edit-delete" />
                  <span class="hidden-mobile">Delete</span>
                </button>
              </div>
            </template>
            <template v-else>
              <span class="action-bar-info">
                {{ filesStatus.folderCount }} folders · {{ filesStatus.fileCount }} files
              </span>
              <div class="action-bar-actions">
                <button
                  type="button"
                  class="icon-button small hidden-mobile"
                  aria-label="New Folder"
                  data-tooltip="New Folder"
                  @click="callFilesAction('newFolder')"
                >
                  <AppIcon name="folder-new" />
                </button>
                <button
                  type="button"
                  class="icon-button small hidden-mobile"
                  aria-label="Upload Files"
                  data-tooltip="Upload Files"
                  @click="callFilesAction('upload')"
                >
                  <AppIcon name="document-send" />
                </button>
              </div>
            </template>
          </div>
        </template>
      </ToolbarView>
    </div>

    <ShortcutsDialog v-model:open="showShortcuts" />
    <AboutDialog v-model:open="showAbout" />
  </div>
</template>
