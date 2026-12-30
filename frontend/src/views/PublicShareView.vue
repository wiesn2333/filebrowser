<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import AlertDialog from '../components/AlertDialog.vue'
import BoxedList from '../components/BoxedList.vue'
import ContextMenu from '../components/ContextMenu.vue'
import FileIcon from '../components/FileIcon.vue'
import HeaderBar from '../components/HeaderBar.vue'
import InputDialog from '../components/InputDialog.vue'
import StatusPage from '../components/StatusPage.vue'
import ToolbarView from '../components/ToolbarView.vue'
import UploadConflictDialog from '../components/UploadConflictDialog.vue'
import SidebarLinksDialog from '../components/SidebarLinksDialog.vue'
import PreviewView from './PreviewView.vue'
import * as publicShare from '../api/publicShare.js'
import { resolveSidebarIcon } from '../utils/sidebarIcons.js'
import { formatBytes, formatModified, isImageItem } from '../utils/format.js'
import { showToast } from '../composables/useToasts.js'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const hash = computed(() => String(route.params.hash || ''))
const path = computed(() => {
  const raw = route.params.path
  const segs = (Array.isArray(raw) ? raw : raw ? [raw] : []).map((v) => String(v || '')).filter(Boolean)
  return segs.length ? `/${segs.join('/')}` : '/'
})

const shareInfo = ref(null)
const loading = ref(false)
const error = ref(null)
const directory = ref(null)
const items = ref([])
const currentItem = ref(null)
const previewSiblings = ref([])
const password = ref('')
const passwordDialogOpen = ref(false)
const passwordBusy = ref(false)
const wrongPassword = ref(false)
const sidebarVisible = ref(window.innerWidth > 700)
const shareInfoDialogOpen = ref(false)
const shareSidebarEditOpen = ref(false)
let fetchAbort = null

const uploadInputEl = ref(null)
const uploading = ref(false)
const uploadPercent = ref(0)
const uploadName = ref('')
const dragOver = ref(false)
const conflictState = reactive({ open: false, fileNames: [] })
let conflictResolver = null

const inputState = reactive({
  open: false,
  mode: '',
  title: '',
  label: '',
  placeholder: '',
  initialValue: '',
  confirmLabel: t('general.ok'),
  busy: false,
})
const deleteState = reactive({ open: false, item: null })

const contextMenu = reactive({ open: false, x: 0, y: 0, item: null })

const title = computed(() => shareInfo.value?.title || hash.value || t('ui.sharedFiles'))
const isUploadShare = computed(() => shareInfo.value?.shareType === 'upload')
const canCreate = computed(() => Boolean(shareInfo.value?.allowCreate))
const canModify = computed(() => Boolean(shareInfo.value?.allowModify))
const canDelete = computed(() => Boolean(shareInfo.value?.allowDelete))
const canReplace = computed(() => Boolean(shareInfo.value?.allowReplacements))
const disableDownload = computed(() => Boolean(shareInfo.value?.disableDownload))
const quickDownload = computed(() => Boolean(shareInfo.value?.quickDownload))
const sidebarLinks = computed(() => (Array.isArray(shareInfo.value?.sidebarLinks) ? shareInfo.value.sidebarLinks : []))
const showSidebar = computed(() => !shareInfo.value?.disableSidebar && sidebarLinks.value.length > 0)
const breadcrumbs = computed(() => {
  const crumbs = [{ name: title.value, path: '/' }]
  let acc = ''
  for (const part of path.value.split('/').filter(Boolean)) {
    acc += `/${part}`
    crumbs.push({ name: part, path: acc })
  }
  return crumbs
})
const previewIndex = computed(() => {
  if (!currentItem.value) return 0
  return Math.max(0, previewSiblings.value.findIndex((item) => item.path === currentItem.value.path))
})

function shareRoute(targetPath = '/', file = false) {
  const segs = [hash.value, ...String(targetPath || '/').split('/').filter(Boolean)]
  return { name: 'publicShare', params: { hash: segs[0], path: segs.slice(1) } }
}

function goToCrumb(crumb) {
  router.push(shareRoute(crumb.path))
}

async function load() {
  fetchAbort?.abort()
  const controller = new AbortController()
  fetchAbort = controller
  loading.value = true
  error.value = null
  try {
    if (!shareInfo.value) {
      shareInfo.value = await publicShare.fetchPublicShareInfo(hash.value, password.value || undefined, controller.signal)
    }
    try {
      const data = await publicShare.fetchPublicResource({
        hash: hash.value,
        path: path.value,
        password: password.value,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (data.type === 'directory') {
        directory.value = data
        items.value = data.items || []
        currentItem.value = null
        previewSiblings.value = []
        document.title = `${shareInfo.value?.title || t('ui.sharedFiles')} - ${data.name || title.value}`
      } else {
        directory.value = null
        items.value = []
        currentItem.value = data
        document.title = `${shareInfo.value?.title || t('ui.sharedFiles')} - ${data.name}`
        try {
          const parent = await publicShare.fetchPublicResource({
            hash: hash.value,
            path: parentDir(path.value),
            password: password.value,
            signal: controller.signal,
          })
          if (parent.type === 'directory') previewSiblings.value = (parent.items || []).filter((i) => !i.isDir)
        } catch {
          // ignore sibling lookup failure
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return
      if (isUploadShare.value && err?.status === 404) {
        directory.value = null
        items.value = []
        currentItem.value = null
        previewSiblings.value = []
        document.title = title.value
      } else if (err?.status === 401 || err?.status === 403) {
        wrongPassword.value = Boolean(password.value)
        passwordDialogOpen.value = true
      } else {
        error.value = err
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) return
    if (err?.status === 401 || err?.status === 403) {
      wrongPassword.value = Boolean(password.value)
      passwordDialogOpen.value = true
    } else {
      error.value = err
    }
  } finally {
    if (fetchAbort === controller) {
      fetchAbort = null
      loading.value = false
    }
  }
}

function parentDir(p) {
  const normalized = String(p || '/').replace(/\/+$/, '')
  if (!normalized || normalized === '/') return '/'
  const idx = normalized.lastIndexOf('/')
  return idx <= 0 ? '/' : normalized.slice(0, idx)
}

function submitPassword(value) {
  if (!value) return
  passwordBusy.value = true
  password.value = value
  try {
    localStorage.setItem(`sharepass:${hash.value}`, value)
  } catch { /* ignore */ }
  passwordDialogOpen.value = false
  passwordBusy.value = false
  wrongPassword.value = false
  load()
}

function activate(item) {
  if (isUploadShare.value) return
  router.push(shareRoute(item.path, !item.isDir))
}

function stepFile(delta) {
  if (!previewSiblings.value.length) return
  const next = (previewIndex.value + delta + previewSiblings.value.length) % previewSiblings.value.length
  router.push(shareRoute(previewSiblings.value[next].path, true))
}

function goParent() {
  router.push(shareRoute(parentDir(path.value)))
}

function downloadCurrent() {
  if (disableDownload.value) return
  if (currentItem.value) publicShare.triggerPublicDownload(hash.value, [currentItem.value.path])
}

function downloadItem(item) {
  if (!item || disableDownload.value) return
  publicShare.triggerPublicDownload(hash.value, [item.path])
}

// ---- Item actions -------------------------------------------------------

function openItemContextMenu(item, event) {
  if (!canModify.value && !canDelete.value && disableDownload.value) return
  contextMenu.item = item
  contextMenu.x = event.clientX
  contextMenu.y = event.clientY
  contextMenu.open = true
}

const contextSections = computed(() => {
  const item = contextMenu.item
  if (!item) return []
  const main = [{ action: 'open', label: t('ui.open'), icon: 'document-open' }]
  if (!disableDownload.value) main.push({ action: 'download', label: t('general.download'), icon: 'folder-download' })
  const edit = []
  if (canModify.value) edit.push({ action: 'rename', label: t('ui.renameMenu'), icon: 'document-edit' })
  if (canDelete.value) edit.push({ action: 'delete', label: t('general.delete'), icon: 'trash', danger: true })
  return edit.length ? [main, edit] : [main]
})

function closeContextMenu() {
  contextMenu.open = false
  contextMenu.item = null
}

function handleContextSelect(action) {
  const item = contextMenu.item
  closeContextMenu()
  if (!item) return
  if (action === 'open') activate(item)
  else if (action === 'download') downloadItem(item)
  else if (action === 'rename') openRename(item)
  else if (action === 'delete') openDelete(item)
}

let renameTarget = null

function onShareLinksSaved(links) {
  if (shareInfo.value) shareInfo.value = { ...shareInfo.value, sidebarLinks: links }
}

function sidebarLinkLabel(link) {
  if (link?.category === 'custom' && link.name === 'sourceLocation') return t('buttons.goToSource')
  if (link?.name) return link.name
  if (link?.category === 'shareInfo') return t('share.shareInfo')
  if (link?.category === 'download') return t('general.download')
  if (link?.category === 'divider') return t('general.divider')
  return link?.target || ''
}

function sidebarLinkIcon(link) {
  if (link?.category === 'download') return resolveSidebarIcon(link.icon, 'folder-download')
  if (link?.category === 'shareInfo') return resolveSidebarIcon(link.icon, 'info')
  if (link?.category === 'custom' && link.name === 'sourceLocation') return resolveSidebarIcon(link.icon, 'folder')
  return resolveSidebarIcon(link?.icon, 'folder')
}

function activateSidebarLink(link) {
  if (!link || link.category === 'divider') return
  if (link.category === 'download') {
    if (!disableDownload.value) publicShare.triggerPublicDownload(hash.value, ['/'])
  } else if (link.category === 'shareInfo') {
    shareInfoDialogOpen.value = true
  } else {
    const target = String(link.target || '').trim()
    if (!target || target === '#') return
    if (/^https?:\/\//i.test(target)) window.open(target, '_blank', 'noopener,noreferrer')
    else router.push(target.startsWith('/') ? target : `/${target}`)
  }
  if (window.innerWidth <= 700) sidebarVisible.value = false
}

function openNewFolder() {
  renameTarget = null
  inputState.mode = 'new-folder'
  inputState.title = t('general.newFolder')
  inputState.label = ''
  inputState.placeholder = t('general.newFolder')
  inputState.initialValue = ''
  inputState.confirmLabel = t('general.create')
  inputState.busy = false
  inputState.open = true
}

function openRename(item) {
  renameTarget = item
  inputState.mode = 'rename'
  inputState.title = t('general.rename')
  inputState.label = t('ui.newName')
  inputState.placeholder = item.name
  inputState.initialValue = item.name
  inputState.confirmLabel = t('general.rename')
  inputState.busy = false
  inputState.open = true
}

function openDelete(item) {
  deleteState.item = item
  deleteState.open = true
}

async function submitDialog(value) {
  if (!value || inputState.busy) return
  inputState.busy = true
  try {
    if (value.includes('/') || value.includes('\\')) throw new Error(t('prompts.renameMessageInvalid'))
    if (inputState.mode === 'new-folder') {
      await publicShare.createPublicFolder({ hash: hash.value, parent: path.value, name: value, password: password.value })
      showToast({ title: t('ui.folderCreated', { name: value }) })
    } else if (inputState.mode === 'rename' && renameTarget) {
      await publicShare.renamePublicItem({ hash: hash.value, item: renameTarget, newName: value, password: password.value })
      showToast({ title: t('ui.renamed') })
    } else {
      return
    }
    inputState.open = false
    renameTarget = null
    await load()
  } catch (err) {
    showToast({ title: err?.message || (inputState.mode === 'rename' ? t('ui.renameFailed') : t('prompts.operationFailed')) })
  } finally {
    inputState.busy = false
  }
}

async function confirmDelete() {
  const item = deleteState.item
  deleteState.open = false
  deleteState.item = null
  if (!item) return
  try {
    const result = await publicShare.deletePublicItems({ hash: hash.value, items: [item], password: password.value })
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failed > 0) showToast({ title: t('ui.deleteFailed') })
    else showToast({ title: t('ui.deletedItem', { name: item.name }) })
    await load()
  } catch (err) {
    showToast({ title: err?.message || t('ui.deleteFailed') })
  }
}

// ---- Upload -------------------------------------------------------------

function triggerUpload() {
  uploadInputEl.value?.click()
}

function handleUploadInput(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  void uploadFiles(files)
}

function requestConflictChoice(fileName) {
  return new Promise((resolve) => {
    conflictState.fileNames = [fileName]
    conflictState.open = true
    conflictResolver = (choice) => {
      conflictResolver = null
      resolve(choice)
    }
  })
}

function resolveConflict(choice) {
  conflictState.open = false
  const resolver = conflictResolver
  conflictResolver = null
  if (resolver) resolver(choice)
}

function numberedName(name, n) {
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  return `${stem}_${String(n).padStart(2, '0')}${ext}`
}

async function uploadFiles(fileList) {
  const files = Array.from(fileList || []).filter((file) => file && typeof file.name === 'string')
  if (!files.length || !canCreate.value) return
  uploading.value = true
  uploadPercent.value = 0
  let succeeded = 0
  let failed = 0
  try {
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i]
      uploadName.value = file.name
      const uploadOne = async (name, overwrite) => {
        uploadPercent.value = Math.round((i / files.length) * 100)
        await publicShare.uploadPublicFile({
          hash: hash.value,
          dir: path.value,
          file,
          name,
          password: password.value,
          overwrite,
          onProgress: (fraction) => {
            const base = (i / files.length) * 100
            uploadPercent.value = Math.round(base + (Math.min(1, Math.max(0, fraction || 0)) * 100) / files.length)
          },
        })
      }
      try {
        await uploadOne(file.name, false)
        succeeded += 1
      } catch (err) {
        if (err?.status === 409) {
          const choice = await requestConflictChoice(file.name)
          if (choice === 'replace' && canReplace.value) {
            try { await uploadOne(file.name, true); succeeded += 1 } catch { failed += 1 }
          } else if (choice === 'keep-both') {
            const existing = new Set((items.value || []).map((entry) => entry.name))
            let nextName = file.name
            for (let n = 1; n < 1000; n += 1) {
              const candidate = numberedName(file.name, n)
              if (!existing.has(candidate)) { nextName = candidate; break }
            }
            try { await uploadOne(nextName, false); succeeded += 1 } catch { failed += 1 }
          } else {
            // skip/cancel
          }
        } else if (err?.name !== 'AbortError') {
          failed += 1
          showToast({ title: err?.message || t('notifications.uploadFailedTitle') })
        }
      }
    }
    if (succeeded > 0) {
      if (isUploadShare.value) showToast({ title: succeeded === 1 ? t('ui.uploadedItem', { name: files[0].name }) : t('ui.uploadedFiles', { count: succeeded }) })
      else showToast({ title: succeeded === 1 ? t('ui.uploadedItem', { name: files[files.length - 1].name }) : t('ui.uploadedFiles', { count: succeeded }) })
    } else if (failed > 0) {
      showToast({ title: t('notifications.uploadFailedTitle') })
    }
    await load()
  } finally {
    uploading.value = false
    uploadPercent.value = 0
    uploadName.value = ''
  }
}

function handleDrop(event) {
  event.preventDefault()
  dragOver.value = false
  void uploadFiles(event.dataTransfer?.files)
}

function onDragOver(event) {
  if (!canCreate.value) return
  event.preventDefault()
  dragOver.value = true
}

function onDragLeave(event) {
  if (event.currentTarget?.contains?.(event.relatedTarget)) return
  dragOver.value = false
}

watch(
  () => [hash.value, path.value],
  () => {
    if (!shareInfo.value) {
      try {
        password.value = localStorage.getItem(`sharepass:${hash.value}`) || ''
      } catch { /* ignore */ }
    }
    load()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  fetchAbort?.abort()
  if (conflictResolver) conflictResolver('cancel')
})
</script>

<template>
  <div class="public-share-shell">
    <input ref="uploadInputEl" type="file" multiple style="display: none" @change="handleUploadInput" spellcheck="false" />
    <aside v-if="showSidebar" class="sidebar public-share-sidebar" :class="{ collapsed: !sidebarVisible }" :inert="!sidebarVisible">
      <div class="sidebar-section-header">
        <div class="sidebar-section-title">{{ title }}</div>
        <button
          v-if="shareInfo?.canEditShare"
          type="button"
          class="icon-button small sidebar-action-button"
          :aria-label="t('sidebar.customizeLinks')"
          @click="shareSidebarEditOpen = true"
        >
          <AppIcon name="document-edit" :size="14" />
        </button>
      </div>
      <div class="sidebar-scroll-area">
        <template v-for="(link, index) in sidebarLinks" :key="`${link.category || 'custom'}:${link.name || ''}:${link.target || ''}:${index}`">
          <div v-if="link.category === 'divider'" class="sidebar-divider-container">
            <hr v-if="!link.name || String(link.name).toLowerCase() === 'divider'" class="sidebar-divider" />
            <span v-else class="sidebar-divider-text">{{ link.name }}</span>
          </div>
          <button
            v-else
            type="button"
            class="sidebar-item sidebar-link-item"
            :disabled="link.category === 'download' && disableDownload"
            @click="activateSidebarLink(link)"
          >
            <AppIcon :name="sidebarLinkIcon(link)" />
            <span class="sidebar-link-content">
              <span class="sidebar-item-label">{{ sidebarLinkLabel(link) }}</span>
            </span>
          </button>
        </template>
      </div>
    </aside>

    <div class="main-column">
    <ToolbarView>
      <template #top>
        <HeaderBar>
          <template #start>
            <button
              v-if="showSidebar"
              type="button"
              class="icon-button"
              :aria-label="t('ui.toggleSidebar')"
              :aria-pressed="sidebarVisible"
              @click="sidebarVisible = !sidebarVisible"
            >
              <AppIcon name="sidebar-show" />
            </button>
            <button
              v-if="currentItem || path !== '/'"
              type="button"
              class="icon-button"
              :aria-label="t('general.back')"
              @click="currentItem ? goParent() : goToCrumb(breadcrumbs[breadcrumbs.length - 2] || breadcrumbs[0])"
            >
              <AppIcon name="go-previous" />
            </button>
          </template>
          <template #title>
            <span class="window-title">{{ currentItem?.name || title }}</span>
          </template>
          <template #end>
            <template v-if="currentItem">
              <button
                type="button"
                class="icon-button"
                :aria-label="t('ui.previousFile')"
                :disabled="previewSiblings.length < 2"
                @click="stepFile(-1)"
              >
                <AppIcon name="go-previous" />
              </button>
              <button
                type="button"
                class="icon-button"
                :aria-label="t('ui.nextFile')"
                :disabled="previewSiblings.length < 2"
                @click="stepFile(1)"
              >
                <AppIcon name="go-next" />
              </button>
            </template>
          </template>
        </HeaderBar>
      </template>

      <main class="main-pane main-pane--files">
        <PreviewView
          v-if="currentItem"
          :item="currentItem"
          :index="previewIndex"
          :total="previewSiblings.length"
          :public-hash="hash"
          :public-password="password"
          @prev="stepFile(-1)"
          @next="stepFile(1)"
          @back="goParent"
          @download="downloadCurrent"
        />

        <div
          v-else
          class="files-view-root public-share-files"
          :class="{ 'drag-over': dragOver }"
          @dragover="onDragOver"
          @dragleave="onDragLeave"
          @drop="handleDrop"
        >
          <div class="files-header">
            <div class="files-toolbar">
              <nav v-if="!isUploadShare" class="breadcrumbs" :aria-label="t('ui.folderPath')">
                <template v-for="(crumb, index) in breadcrumbs" :key="crumb.path">
                  <span v-if="index > 0" class="crumb-sep"><AppIcon name="pan-end" :size="12" /></span>
                  <button
                    type="button"
                    class="crumb"
                    :aria-current="index === breadcrumbs.length - 1 ? 'page' : undefined"
                    @click="goToCrumb(crumb)"
                  >
                    <AppIcon v-if="index === 0" name="folder" :size="14" />
                    <span>{{ crumb.name }}</span>
                  </button>
                </template>
              </nav>
              <span v-else class="public-share-upload-title">{{ title }}</span>
              <div v-if="canCreate || canModify || canDelete" class="toolbar-actions public-share-actions">
                <span v-if="uploading" class="public-share-upload-progress">
                  {{ t('ui.uploadingProgress', { progress: uploadPercent }) }}
                </span>
                <button
                  v-if="canCreate"
                  type="button"
                  class="icon-button small"
                  :aria-label="t('ui.uploadFiles')"
                  :disabled="uploading"
                  @click="triggerUpload"
                >
                  <AppIcon name="document-send" :size="16" />
                </button>
                <button
                  v-if="canCreate && !isUploadShare"
                  type="button"
                  class="icon-button small"
                  :aria-label="t('general.newFolder')"
                  :disabled="uploading"
                  @click="openNewFolder"
                >
                  <AppIcon name="folder-new" :size="16" />
                </button>
              </div>
            </div>
            <div v-if="!isUploadShare && items.length" class="file-list-header" aria-hidden="true">
              <span class="sort-col col-name" style="padding-inline-start: 12px">{{ t('general.name') }}</span>
              <span class="file-meta file-meta-header">
                <span class="sort-col size">{{ t('general.size') }}</span>
                <span class="sort-col modified">{{ t('ui.modified') }}</span>
              </span>
            </div>
          </div>

          <div class="file-scroll">
            <div v-if="loading" class="empty-pad">
              <p class="preview-caption">{{ t('ui.loadingSharedFiles') }}</p>
            </div>
            <div v-else-if="error" class="empty-pad">
              <StatusPage
                icon="dialog-error"
                :title="error.status === 404 ? t('ui.shareNotFoundTitle') : t('ui.couldNotLoadShare')"
                :description="error?.message || t('ui.shareLoadFailed')"
              >
                <button type="button" class="btn pill suggested" @click="load">{{ t('general.retry') }}</button>
              </StatusPage>
            </div>
            <div v-else-if="isUploadShare" class="public-share-upload-zone" :class="{ active: dragOver }">
              <div class="public-share-upload-card">
                <span class="public-share-upload-icon"><AppIcon name="document-send" :size="48" /></span>
                <h2>{{ title }}</h2>
                <p v-if="shareInfo?.description">{{ shareInfo.description }}</p>
                <p class="preview-caption">{{ t('prompts.dragAndDrop') }}</p>
                <button type="button" class="btn pill suggested" :disabled="uploading || !canCreate" @click="triggerUpload">
                  <AppIcon name="document-send" :size="16" />
                  <span>{{ uploading ? t('ui.uploadingProgress', { progress: uploadPercent }) : t('ui.uploadFiles') }}</span>
                </button>
              </div>
            </div>
            <div v-else-if="items.length === 0" class="empty-pad">
              <StatusPage icon="folder" :title="t('ui.folderEmptyTitle')">
                <button v-if="canCreate" type="button" class="btn pill suggested" @click="triggerUpload">
                  {{ t('ui.uploadFiles') }}
                </button>
              </StatusPage>
            </div>
            <div v-else class="file-list" role="list" :aria-label="t('ui.sharedFiles')">
              <BoxedList>
                <div
                  v-for="item in items"
                  :key="item.path"
                  class="file-row"
                  role="listitem"
                  tabindex="0"
                  :aria-label="item.name"
                  @click="activate(item)"
                  @keydown.enter.prevent="activate(item)"
                  @contextmenu.prevent="openItemContextMenu(item, $event)"
                >
                  <span class="file-icon" :class="{ folder: item.isDir }">
                    <FileIcon :item="item" :size="item.isDir ? 26 : 22" />
                  </span>
                  <span class="row-text"><span class="row-title">{{ item.name }}</span></span>
                  <span class="file-meta">
                    <span class="size">{{ item.isDir ? t('general.folder') : formatBytes(item.size) }}</span>
                    <span class="modified">{{ formatModified(item.modified) }}</span>
                  </span>
                  <button
                    v-if="quickDownload && !item.isDir && !disableDownload"
                    type="button"
                    class="icon-button quick-download-button"
                    :aria-label="t('general.download')"
                    @click.stop="downloadItem(item)"
                  >
                    <AppIcon name="folder-download" :size="16" />
                  </button>
                  <button
                    v-if="canModify || canDelete || !disableDownload"
                    type="button"
                    class="icon-button context-menu-button"
                    :aria-label="t('ui.moreActions')"
                    @click.stop="openItemContextMenu(item, $event)"
                  >
                    <AppIcon name="view-more-horizontal" :size="16" />
                  </button>
                </div>
              </BoxedList>
            </div>
          </div>
        </div>
      </main>
    </ToolbarView>
    </div>

    <SidebarLinksDialog
      v-model:open="shareSidebarEditOpen"
      mode="share"
      :share="shareInfo"
      :share-hash="hash"
      @saved="onShareLinksSaved"
    />

    <AlertDialog
      v-model:open="shareInfoDialogOpen"
      :heading="t('share.shareInfo')"
      :body="[shareInfo?.title || title, shareInfo?.description, shareInfo?.shareURL].filter(Boolean).join('\n')"
      :confirm-label="t('general.close')"
      hide-cancel
    />

    <InputDialog
      v-model:open="passwordDialogOpen"
      :title="t('ui.passwordRequired')"
      :label="t('ui.sharePassword')"
      input-type="password"
      :confirm-label="t('ui.unlock')"
      :busy="passwordBusy"
      :initial-value="password"
      @submit="submitPassword"
    />

    <InputDialog
      v-model:open="inputState.open"
      :title="inputState.title"
      :label="inputState.label"
      :placeholder="inputState.placeholder"
      :initial-value="inputState.initialValue"
      :confirm-label="inputState.confirmLabel"
      :busy="inputState.busy"
      @submit="submitDialog"
    />

    <AlertDialog
      v-model:open="deleteState.open"
      :heading="t('ui.deleteItemTitle', { name: deleteState.item?.name || '' })"
      :body="t('ui.deleteCannotUndo')"
      :confirm-label="t('general.delete')"
      :cancel-label="t('general.cancel')"
      destructive
      @confirm="confirmDelete"
    />

    <UploadConflictDialog
      v-model:open="conflictState.open"
      :file-names="conflictState.fileNames"
      :can-replace="canReplace"
      @resolve="resolveConflict"
    />

    <ContextMenu
      :open="contextMenu.open"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :sections="contextSections"
      @close="closeContextMenu"
      @select="handleContextSelect"
    />
  </div>
</template>
