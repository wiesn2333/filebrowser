<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import AlertDialog from '../components/AlertDialog.vue'
import BoxedList from '../components/BoxedList.vue'
import ContextMenu from '../components/ContextMenu.vue'
import FileIcon from '../components/FileIcon.vue'
import InputDialog from '../components/InputDialog.vue'
import DestinationPickerDialog from '../components/DestinationPickerDialog.vue'
import ShareDialog from '../components/ShareDialog.vue'
import SortMenu from '../components/SortMenu.vue'
import StatusPage from '../components/StatusPage.vue'
import UploadConflictDialog from '../components/UploadConflictDialog.vue'
import UploadQueueDialog from '../components/UploadQueueDialog.vue'
import PreviewView from './PreviewView.vue'
import * as api from '../api/client.js'
import { request } from '../api/client.js'
import { appState, sourceNames } from '../store/app.js'
import { globalVars } from '../config.js'
import { filesRoute } from '../router/index.js'
import { showToast } from '../composables/useToasts.js'
import { formatBytes, formatModified, isImageItem } from '../utils/format.js'

const props = defineProps({
  query: { type: String, default: '' },
  filters: { type: Object, default: () => ({}) },
})

const emit = defineEmits(['status', 'clear-search'])

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

function safeDecode(value) {
  if (!value) return ''
  if (!String(value).includes('%')) return String(value)
  try {
    return decodeURIComponent(value)
  } catch {
    return String(value)
  }
}

const segments = computed(() => {
  const raw = route.params.path
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  return list.map(safeDecode).filter((part, index, arr) => !(part === '' && index === arr.length - 1 && arr.length > 1))
})

const currentSource = computed(() => segments.value[0] || appState.currentSource || sourceNames()[0] || '')
const currentPath = computed(() => {
  const rest = segments.value.slice(1)
  return rest.length ? `/${rest.join('/')}` : '/'
})
const sourceDisplayName = computed(() => appState.sources?.[currentSource.value]?.name || currentSource.value || t('general.files'))

const currentScopePermissions = computed(() => {
  const source = currentSource.value
  const scopes = Array.isArray(appState.user?.scopes) ? appState.user.scopes : []
  const entry = scopes.find((scope) => scope?.name === source || scope?.source === source)
  const perms = entry?.permissions || appState.user?.sourcePermissions?.[source] || null
  return perms && typeof perms === 'object' ? perms : null
})
function permissionFlag(name) {
  const perms = currentScopePermissions.value
  if (!perms) return true
  if (typeof perms[name] === 'boolean') return perms[name]
  return true
}
const canCreate = computed(() => permissionFlag('create'))
const canModify = computed(() => permissionFlag('modify'))
const singleClickOpen = computed(() => Boolean(appState.user?.singleClick))
const quickDownloadEnabled = computed(() => Boolean(appState.user?.quickDownload))
const showCopyPathEnabled = computed(() => Boolean(appState.user?.showCopyPath))
const showTypeColumn = computed(() => Boolean(appState.user?.showTypeColumn))
const showCreationDateColumn = computed(() => Boolean(appState.user?.showCreationDateColumn))

const breadcrumbs = computed(() => {
  const crumbs = [{ name: sourceDisplayName.value, path: '/' }]
  let accumulated = ''
  for (const part of segments.value.slice(1)) {
    accumulated += `/${part}`
    crumbs.push({ name: part, path: accumulated })
  }
  return crumbs
})

const loading = ref(false)
const error = ref(null)
const directory = ref(null)
const items = ref([])
const currentItem = ref(null)
const previewSiblings = ref([])
const selected = ref([])
function normalizeViewMode(value) {
  const mode = String(value || '').toLowerCase()
  if (['normal', 'grid', 'icons', 'gallery'].includes(mode)) return 'normal'
  return 'list'
}

function normalizeGallerySize(value) {
  const n = Number(value)
  if (Number.isFinite(n) && n >= 1 && n <= 9) return Math.round(n)
  return 5
}

const viewMode = ref(normalizeViewMode(appState.user?.viewMode))
const gallerySize = ref(normalizeGallerySize(appState.user?.gallerySize))
const gridTileSize = computed(() => 92 + (gallerySize.value - 1) * 16)
const gridIconBase = computed(() => 32 + (gallerySize.value - 1) * 6)
const listIconBase = computed(() => 20 + (gallerySize.value - 1) * 3)
const listIconBox = computed(() => 30 + (gallerySize.value - 1) * 3)
const sortKey = ref('name')
const sortAsc = ref(true)

const searchTerm = ref('')
const searchResults = ref([])
const searchLoading = ref(false)
const searchError = ref('')

const uploadInputEl = ref(null)
const uploadQueue = ref([])
const uploadQueueOpen = ref(false)
const uploadConflictState = reactive({ open: false, fileNames: [] })
let uploadConflictResolver = null
let uploadConflictPromptActive = false
const uploadConflictPromptQueue = []
const activeUploadCount = ref(0)
let uploadsPaused = false
let uploadDisposed = false
let uploadIdSeq = 0
let uploadStats = { total: 0, completed: 0, failed: 0, cancelled: 0, lastName: '', source: '', dir: '' }
const UPLOAD_DEFAULT_CHUNK_MB = 4
const UPLOAD_MAX_CHUNK_MB = 512

const uploading = computed(() => (
  activeUploadCount.value > 0 ||
  uploadQueue.value.some((item) => ['pending', 'uploading', 'paused'].includes(item.status))
))
const uploadActive = computed(() => (
  activeUploadCount.value > 0 ||
  uploadQueue.value.some((item) => ['pending', 'uploading'].includes(item.status))
))
const uploadPaused = computed(() => (
  uploadQueue.value.some((item) => item.status === 'paused') && !uploadActive.value
))
const uploadProgress = computed(() => {
  const items = uploadQueue.value
  if (!items.length) return 0
  let totalBytes = 0
  let doneBytes = 0
  let zeroTotal = 0
  let zeroDone = 0
  for (const item of items) {
    const size = Number(item.size) || 0
    const completed = item.status === 'completed'
    if (size > 0) {
      totalBytes += size
      if (completed) doneBytes += size
      else doneBytes += Math.min(size, Math.max(0, Number(item.progress) || 0) * size / 100)
    } else {
      zeroTotal += 1
      if (completed) zeroDone += 1
    }
  }
  const ratio = totalBytes > 0 ? doneBytes / totalBytes : (zeroTotal > 0 ? zeroDone / zeroTotal : 0)
  return Math.round(Math.min(100, Math.max(0, ratio * 100)) * 10) / 10
})

const inputState = reactive({
  open: false,
  mode: '',
  title: '',
  label: '',
  placeholder: '',
  initialValue: '',
  confirmLabel: t('general.ok'),
  destructive: false,
  busy: false,
})
const deleteDialogOpen = ref(false)
const sharing = ref(false)
const shareDialogOpen = ref(false)
const shareTargets = ref([])
const destinationState = reactive({ open: false, mode: 'copy' })

const contextMenu = reactive({ open: false, x: 0, y: 0, sections: [] })
const contextTarget = ref(null)
const contextMenuTrigger = ref(null)
const draggedItems = ref([])
const dragOverKey = ref('')
const ARCHIVE_RE = /\.(zip|tar\.gz|tgz|tar|7z|rar)$/i
const INTERNAL_DRAG_MIME = 'application/x-filebrowser-internal-drag'

let fetchAbort = null
let searchAbort = null
let searchTimer = null
let longPressTimer = null
let longPressStart = null
let suppressClick = false
let suppressClickTimer = null

function selectedPaths() {
  return new Set(selected.value.map((item) => `${item.source}\u0000${item.path}`))
}
function isSelected(item) {
  return selectedPaths().has(`${item.source}\u0000${item.path}`)
}

function compareItems(a, b) {
  const ap = Boolean(a.pinned)
  const bp = Boolean(b.pinned)
  if (ap !== bp) return ap ? -1 : 1
  if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
  let result = 0
  if (sortKey.value === 'name') result = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  else if (sortKey.value === 'size') result = (a.size || 0) - (b.size || 0)
  else if (sortKey.value === 'kind') result = String(a.type).localeCompare(String(b.type))
  else {
    const ta = a.modified ? new Date(a.modified).getTime() : 0
    const tb = b.modified ? new Date(b.modified).getTime() : 0
    result = (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb)
  }
  return sortAsc.value ? result : -result
}

const displayItems = computed(() => {
  const source = searchTerm.value ? searchResults.value : items.value
  return [...source].sort(compareItems)
})

const previewIndex = computed(() => {
  if (!currentItem.value) return 0
  return Math.max(0, previewSiblings.value.findIndex((item) => item.path === currentItem.value.path))
})

function setViewMode(mode) {
  const next = normalizeViewMode(mode)
  viewMode.value = next
  if (appState.user) appState.user.viewMode = next
  const username = appState.user?.username
  if (!username) return
  request('users', {
    method: 'PATCH',
    params: { username },
    body: { which: ['viewMode'], data: { viewMode: next } },
  })
    .then(() => {})
    .catch((err) => {
      showToast({ title: err?.message || t('ui.failedToUpdateSettings') })
    })
}

function setGallerySize(value) {
  const next = normalizeGallerySize(value)
  gallerySize.value = next
  if (appState.user) appState.user.gallerySize = next
  const username = appState.user?.username
  if (!username) return
  request('users', {
    method: 'PATCH',
    params: { username },
    body: { which: ['gallerySize'], data: { gallerySize: next } },
  }).catch((err) => {
    showToast({ title: err?.message || t('ui.failedToUpdateSettings') })
  })
}

function setViewModeFamily(family) {
  setViewMode(family === 'list' ? 'list' : 'normal')
}

function gridIconSize(item) {
  return gridIconBase.value + (item?.isDir ? 4 : 0)
}

function listIconSize(item) {
  return listIconBase.value + (item?.isDir ? 2 : 0)
}

function showGalleryThumb(item) {
  if (viewMode.value !== 'normal' || item.isDir || !isImageItem(item)) return false
  return appState.user?.preview?.image !== false
}

function itemThumbUrl(item) {
  const source = item.source || currentSource.value
  return api.getItemViewUrl({ ...item, source })
}

function setSortFromMenu({ key, asc }) {
  sortKey.value = key
  sortAsc.value = asc
}

function setSort(key) {
  if (sortKey.value === key) sortAsc.value = !sortAsc.value
  else {
    sortKey.value = key
    sortAsc.value = true
  }
}

function toggleSelect(item, event) {
  event?.stopPropagation?.()
  const key = `${item.source}\u0000${item.path}`
  if (selectedPaths().has(key)) {
    selected.value = selected.value.filter((entry) => `${entry.source}\u0000${entry.path}` !== key)
  } else {
    selected.value = [...selected.value, item]
  }
}

function activate(item) {
  const source = item.source || currentSource.value
  const path = item.path.startsWith('/') ? item.path : `/${item.path}`
  if (searchTerm.value) emit('clear-search')
  router.push(filesRoute(source, path, !item.isDir))
}

function goToCrumb(crumb) {
  router.push(filesRoute(currentSource.value, crumb.path))
}

// ---- Context menu -------------------------------------------------------

function isArchiveItem(item) {
  if (!item || item.isDir) return false
  return ARCHIVE_RE.test(String(item.name || api.baseName(item.path) || '').toLowerCase())
}

function itemKey(item) {
  return `${item.source || currentSource.value}\u0000${item.path}`
}

function normalizeDirPath(path) {
  let value = String(path || '/').replace(/\/+/g, '/')
  if (!value.startsWith('/')) value = `/${value}`
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function openContextMenu(x, y, sections, target = null, trigger = null) {
  contextTarget.value = target
  contextMenuTrigger.value = trigger
  contextMenu.sections = sections
  contextMenu.x = x
  contextMenu.y = y
  contextMenu.open = true
}

function closeContextMenu() {
  contextMenu.open = false
  contextTarget.value = null
  contextMenuTrigger.value = null
}

function blankContextSections() {
  return [[
    { action: 'new-file', label: t('prompts.newFile'), icon: 'document-new', disabled: !canModify.value },
    { action: 'new-folder', label: t('ui.newFolderMenu'), icon: 'folder-new', disabled: !canCreate.value },
    { action: 'upload', label: t('ui.uploadFilesMenu'), icon: 'document-new', disabled: !canCreate.value },
  ]]
}

function itemContextSections(item) {
  const targets = selected.value.length ? selected.value : [item]
  const single = targets.length === 1
  const allPinned = targets.every((entry) => Boolean(entry.pinned))
  const singleArchive = single && isArchiveItem(targets[0])
  const firstGroup = [
    { action: 'open', label: t('ui.open'), icon: 'document-open', disabled: !single },
    { action: 'download', label: t('general.download'), icon: 'folder-download' },
    { action: 'new-file', label: t('prompts.newFile'), icon: 'document-new', disabled: !canModify.value },
  ]
  if (showCopyPathEnabled.value) {
    firstGroup.push({ action: 'copy-path', label: t('buttons.copyPath'), icon: 'edit-copy', disabled: !single })
  }
  return [
    firstGroup,
    [
      { action: 'copy', label: t('ui.copyToFolderMenu'), icon: 'edit-copy' },
      { action: 'move', label: t('ui.moveToFolderMenu'), icon: 'go-jump' },
      { action: 'rename', label: t('ui.renameMenu'), icon: 'document-edit', disabled: !single },
      { action: 'share', label: t('general.share'), icon: 'document-send' },
    ],
    [
      { action: 'pin', label: allPinned ? t('buttons.unpinItem') : t('buttons.pinItem'), icon: allPinned ? 'star-filled' : 'star' },
      { action: 'archive', label: t('ui.archiveMenu'), icon: 'document-save' },
      { action: 'unarchive', label: t('ui.unarchive'), icon: 'folder', disabled: !singleArchive },
    ],
    [
      { action: 'delete', label: t('general.delete'), icon: 'edit-delete', danger: true },
    ],
  ]
}

function openBlankContextMenu(x, y) {
  openContextMenu(x, y, blankContextSections(), null)
}

function openItemContextMenu(item, event) {
  if (!isSelected(item)) selected.value = [item]
  openContextMenu(event.clientX, event.clientY, itemContextSections(item), item)
}

function openItemMenuFromButton(item, event) {
  const trigger = event.currentTarget
  if (contextMenu.open && contextMenuTrigger.value === trigger) {
    closeContextMenu()
    return
  }
  if (!isSelected(item)) selected.value = [item]
  const rect = trigger.getBoundingClientRect()
  openContextMenu(rect.left, rect.bottom + 4, itemContextSections(item), item, trigger)
}

function handleScrollContextMenu(event) {
  const target = event.target
  if (target instanceof Element && target.closest('.file-row, .file-card, .file-list-header, .files-toolbar, button, a, input, .pinned-group-header')) {
    return
  }
  event.preventDefault()
  openBlankContextMenu(event.clientX, event.clientY)
}

function handleContextSelect(action) {
  switch (action) {
    case 'open':
      if (selected.value.length === 1) activate(selected.value[0])
      else if (contextTarget.value) activate(contextTarget.value)
      break
    case 'download':
      downloadSelected()
      break
    case 'copy-path': {
      const target = selected.value[0] || contextTarget.value
      if (target) {
        const text = target.path || ''
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast({ title: t('buttons.copySuccess') })).catch(() => {})
        }
      }
      break
    }
    case 'copy':
      copySelected()
      break
    case 'move':
      moveSelected()
      break
    case 'rename':
      renameSelected()
      break
    case 'share':
      shareSelected()
      break
    case 'pin':
      togglePinSelected()
      break
    case 'archive':
      archiveSelected()
      break
    case 'unarchive':
      unarchiveSelected()
      break
    case 'delete':
      deleteSelected()
      break
    case 'new-file':
      newFile()
      break
    case 'new-folder':
      newFolder()
      break
    case 'upload':
      upload()
      break
  }
}

// ---- Long press (touch) -------------------------------------------------

function cancelLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer)
    longPressTimer = null
  }
  longPressStart = null
}

function armLongPress(event, trigger, allowMouse = false) {
  if (event.pointerType === 'mouse' && !allowMouse) return
  if (event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return
  cancelLongPress()
  suppressClick = false
  longPressStart = { x: event.clientX, y: event.clientY }
  const x = event.clientX
  const y = event.clientY
  longPressTimer = setTimeout(() => {
    longPressTimer = null
    suppressClick = true
    clearTimeout(suppressClickTimer)
    suppressClickTimer = setTimeout(() => {
      suppressClick = false
    }, 1200)
    trigger(x, y)
  }, 550)
}

function startItemLongPress(item, event) {
  const allowMouse = viewMode.value !== 'list' && viewMode.value !== 'compact'
  armLongPress(event, (x, y) => {
    if (!isSelected(item)) selected.value = [item]
    openContextMenu(x, y, itemContextSections(item), item)
  }, allowMouse)
}

function startBlankLongPress(event) {
  const target = event.target
  if (target instanceof Element && target.closest('.file-row, .file-card, .file-list-header, .files-toolbar, button, a, input, .pinned-group-header')) {
    return
  }
  armLongPress(event, (x, y) => openBlankContextMenu(x, y))
}

function moveLongPress(event) {
  if (!longPressStart) return
  if (Math.abs(event.clientX - longPressStart.x) > 10 || Math.abs(event.clientY - longPressStart.y) > 10) {
    cancelLongPress()
  }
}

function onItemClick(item, event) {
  if (suppressClick) {
    clearTimeout(suppressClickTimer)
    suppressClick = false
    event?.preventDefault?.()
    return
  }
  if (event?.detail > 1) return
  if (singleClickOpen.value) {
    activate(item)
    return
  }
  const key = itemKey(item)
  if (selected.value.length !== 1 || itemKey(selected.value[0]) !== key) {
    selected.value = [item]
  }
}

function onItemDblClick(item, event) {
  if (singleClickOpen.value) return
  event?.preventDefault?.()
  activate(item)
}

// ---- Pin / Unpin --------------------------------------------------------

async function setPinned(targets, pinned) {
  if (!targets.length) return
  try {
    for (const item of targets) {
      const source = item.source || currentSource.value
      const dir = api.parentPath(item.path)
      const name = item.name || api.baseName(item.path)
      await request('users/pinned-items', {
        method: 'PATCH',
        params: { action: pinned ? 'add' : 'remove' },
        body: { source, path: dir, name },
      })
    }
    if (targets.length === 1) {
      showToast({ title: pinned ? t('ui.pinnedItem', { name: targets[0].name }) : t('ui.unpinnedItem', { name: targets[0].name }) })
    } else {
      showToast({ title: pinned ? t('ui.itemsPinned', { count: targets.length }) : t('ui.itemsUnpinned', { count: targets.length }) })
    }
  } catch (err) {
    showToast({ title: err?.message || (pinned ? t('ui.couldNotPin') : t('ui.couldNotUnpin')) })
  } finally {
    await load()
  }
}

function togglePinSelected() {
  const targets = [...selected.value]
  if (!targets.length) return
  const shouldPin = !targets.every((item) => Boolean(item.pinned))
  setPinned(targets, shouldPin)
}

function pinSelected() {
  togglePinSelected()
}

// ---- Archive / Unarchive ------------------------------------------------

function archiveSelected() {
  if (!selected.value.length) return
  openInput('archive', {
    title: t('prompts.archive'),
    label: t('ui.archiveDestinationLabel'),
    placeholder: api.joinPath(currentPath.value, 'archive.zip'),
    initialValue: api.joinPath(currentPath.value, 'archive.zip'),
    confirmLabel: t('ui.archiveLabel'),
  })
}

function unarchiveSelected() {
  if (selected.value.length !== 1) return
  const item = selected.value[0]
  if (!isArchiveItem(item)) return
  openInput('unarchive', {
    title: t('prompts.unarchive'),
    label: t('ui.destinationFolder'),
    placeholder: currentPath.value,
    initialValue: currentPath.value,
    confirmLabel: t('ui.extract'),
  })
}

// ---- Internal drag & drop ----------------------------------------------

function hasInternalDrag(event) {
  const types = event.dataTransfer?.types
  if (!types) return false
  return Array.from(types).includes(INTERNAL_DRAG_MIME)
}

function readDraggedPayload(event) {
  try {
    const raw = event.dataTransfer?.getData(INTERNAL_DRAG_MIME)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    const list = Array.isArray(parsed) ? parsed : parsed?.items
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function onItemDragStart(item, event) {
  const targets = isSelected(item) ? [...selected.value] : [item]
  draggedItems.value = targets
  dragOverKey.value = ''
  const payload = {
    items: targets.map((entry) => ({
      source: entry.source || currentSource.value,
      path: entry.path,
      name: entry.name,
      isDir: Boolean(entry.isDir),
      type: entry.type,
    })),
  }
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(INTERNAL_DRAG_MIME, JSON.stringify(payload))
  event.dataTransfer.setData('text/plain', targets.map((entry) => entry.name).join(', '))
}

function clearDragState() {
  draggedItems.value = []
  dragOverKey.value = ''
}

function onItemDragEnd() {
  clearDragState()
}

function canDropInto(destPath) {
  if (!draggedItems.value.length) return false
  const dest = normalizeDirPath(destPath)
  let hasValidTarget = false
  for (const item of draggedItems.value) {
    const src = normalizeDirPath(item.path)
    if (src === dest) return false
    if (item.isDir && dest.startsWith(src === '/' ? '/' : `${src}/`)) return false
    if (api.parentPath(src) !== dest) hasValidTarget = true
  }
  return hasValidTarget
}

function onFolderDragOver(item, event) {
  if (!item.isDir || !hasInternalDrag(event) || !canDropInto(item.path)) return
  event.preventDefault()
  event.stopPropagation()
  event.dataTransfer.dropEffect = 'move'
  dragOverKey.value = `item:${itemKey(item)}`
}

function onFolderDragLeave(item, event) {
  const key = `item:${itemKey(item)}`
  if (dragOverKey.value !== key) return
  if (event.currentTarget?.contains?.(event.relatedTarget)) return
  dragOverKey.value = ''
}

async function performInternalMove(destPath) {
  const dest = normalizeDirPath(destPath)
  const targets = [...draggedItems.value]
  if (!targets.length || !canDropInto(dest)) return
  try {
    const result = await api.moveCopyItems({ items: targets, action: 'move', destDir: dest })
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failed > 0) {
      showToast({ title: t('ui.itemsCouldNotBeMoved', { count: failed }) })
    } else {
      showToast({ title: targets.length === 1 ? t('ui.movedItem', { name: targets[0].name }) : t('ui.itemsMoved', { count: targets.length }) })
    }
    await load()
  } catch (err) {
    showToast({ title: err?.message || t('ui.moveFailed') })
  }
}

async function onFolderDrop(item, event) {
  if (!item.isDir || !hasInternalDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  const payload = readDraggedPayload(event)
  if (!draggedItems.value.length && payload.length) draggedItems.value = payload
  const dest = item.path
  dragOverKey.value = ''
  try {
    await performInternalMove(dest)
  } finally {
    clearDragState()
  }
}

function onCrumbDragOver(crumb, event) {
  if (!hasInternalDrag(event) || !canDropInto(crumb.path)) return
  event.preventDefault()
  event.stopPropagation()
  event.dataTransfer.dropEffect = 'move'
  dragOverKey.value = `crumb:${crumb.path}`
}

function onCrumbDragLeave(crumb, event) {
  const key = `crumb:${crumb.path}`
  if (dragOverKey.value !== key) return
  if (event.currentTarget?.contains?.(event.relatedTarget)) return
  dragOverKey.value = ''
}

async function onCrumbDrop(crumb, event) {
  if (!hasInternalDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  const payload = readDraggedPayload(event)
  if (!draggedItems.value.length && payload.length) draggedItems.value = payload
  dragOverKey.value = ''
  try {
    await performInternalMove(crumb.path)
  } finally {
    clearDragState()
  }
}

async function load() {
  if (!currentSource.value) {
    loading.value = false
    error.value = { message: t('ui.noSourcesForAccount') }
    return
  }
  fetchAbort?.abort()
  const controller = new AbortController()
  fetchAbort = controller
  loading.value = true
  error.value = null
  selected.value = []
  try {
    const data = await api.fetchResource(currentSource.value, currentPath.value, { signal: controller.signal })
    if (controller.signal.aborted) return
    if (data.type === 'directory') {
      currentItem.value = null
      previewSiblings.value = []
      directory.value = data
      items.value = data.items || []
      appState.currentSource = currentSource.value
      const title = currentPath.value === '/' ? sourceDisplayName.value : (data.name || sourceDisplayName.value)
      appState.currentPath = currentPath.value
      appState.currentTitle = title
      appState.currentIsFile = false
      appState.currentItem = null
      document.title = `${globalVars.name} - ${title}`
    } else {
      directory.value = null
      items.value = []
      currentItem.value = data
      appState.currentSource = currentSource.value
      appState.currentPath = currentPath.value
      appState.currentTitle = data.name
      appState.currentIsFile = true
      appState.currentItem = data
      document.title = `${globalVars.name} - ${data.name}`
      try {
        const parent = await api.fetchResource(currentSource.value, api.parentPath(currentPath.value), { signal: controller.signal })
        if (parent.type === 'directory') {
          previewSiblings.value = (parent.items || []).filter((entry) => !entry.isDir)
        }
      } catch {
        // keep previous sibling list stable while switching files
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) return
    if (err?.status === 401) {
      router.replace({ name: 'login', query: { redirect: route.fullPath } })
      return
    }
    error.value = err
    currentItem.value = null
    directory.value = null
    items.value = []
    previewSiblings.value = []
    appState.currentTitle = api.baseName(currentPath.value) || sourceDisplayName.value
    appState.currentIsFile = false
    appState.currentItem = null
    document.title = `${globalVars.name} - ${appState.currentTitle}`
  } finally {
    if (fetchAbort === controller) {
      fetchAbort = null
      loading.value = false
    }
  }
}

function dateToUtcUnixSeconds(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
  if (!match) return undefined
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (!Number.isFinite(ms)) return undefined
  return Math.floor(ms / 1000)
}

function buildSearchRequest(term) {
  const filters = props.filters || {}
  const tokens = []
  if (filters.caseExact) tokens.push('case:exact')
  const entryType = filters.entryType && filters.entryType !== 'all' ? filters.entryType : ''
  if (entryType) tokens.push(entryType)
  let fileType = filters.fileType && filters.fileType !== 'all' ? `type:${filters.fileType}` : ''
  if (fileType) {
    if (fileType === entryType) {
      fileType = ''
    } else if (entryType === 'type:folder' && filters.fileType !== 'folder') {
      fileType = ''
    } else if (filters.fileType === 'folder') {
      // File-type folder takes precedence over an older entry-type selection.
      const idx = tokens.indexOf(entryType)
      if (idx !== -1) tokens.splice(idx, 1)
    }
    if (fileType) tokens.push(fileType)
  }
  const larger = Number(filters.largerThan)
  if (Number.isFinite(larger) && larger > 0) tokens.push(`type:largerThan=${larger}`)
  const smaller = Number(filters.smallerThan)
  if (Number.isFinite(smaller) && smaller > 0) tokens.push(`type:smallerThan=${smaller}`)
  const query = tokens.length ? `${tokens.join(' ')} ${term}` : term
  const options = {}
  const olderThan = dateToUtcUnixSeconds(filters.olderThanDate)
  if (olderThan !== undefined) options.olderThan = olderThan
  const newerThan = dateToUtcUnixSeconds(filters.newerThanDate)
  if (newerThan !== undefined) options.newerThan = newerThan
  if (filters.useWildcard) options.useWildcard = true
  return { query, options }
}

function scheduleSearch(term) {
  clearTimeout(searchTimer)
  searchAbort?.abort()
  searchAbort = null
  searchError.value = ''
  const rawQuery = String(term ?? '').trim()
  searchTerm.value = rawQuery
  if (!rawQuery) {
    searchResults.value = []
    searchLoading.value = false
    return
  }
  const minLength = Number(globalVars.minSearchLength || 1)
  if (rawQuery.length < minLength) {
    searchResults.value = []
    searchLoading.value = false
    searchError.value = t('ui.typeMinChars', { min: minLength })
    return
  }
  searchLoading.value = true
  searchTimer = setTimeout(async () => {
    const controller = new AbortController()
    searchAbort = controller
    try {
      const { query, options } = buildSearchRequest(rawQuery)
      const results = await api.searchResources(query, [currentSource.value], { ...options, signal: controller.signal })
      if (controller.signal.aborted) return
      searchResults.value = results
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return
      searchError.value = err?.message || t('ui.searchFailed')
      searchResults.value = []
    } finally {
      if (searchAbort === controller) {
        searchAbort = null
        searchLoading.value = false
      }
    }
  }, 250)
}

watch([currentSource, currentPath], load, { immediate: true })
watch(
  () => appState.user?.viewMode,
  (value) => {
    if (value === undefined || value === null) return
    const next = normalizeViewMode(value)
    if (next !== viewMode.value) viewMode.value = next
  },
)
watch(
  () => appState.user?.gallerySize,
  (value) => {
    if (value === undefined || value === null) return
    const next = normalizeGallerySize(value)
    if (next !== gallerySize.value) gallerySize.value = next
  },
)
watch(
  () => [props.query, props.filters],
  ([term]) => scheduleSearch(term),
  { immediate: true, deep: true },
)
watch(displayItems, () => {
  const keys = new Set(displayItems.value.map((item) => `${item.source}\u0000${item.path}`))
  selected.value = selected.value.filter((item) => keys.has(`${item.source}\u0000${item.path}`))
})

watch(
  [
    displayItems,
    selected,
    directory,
    currentItem,
    previewSiblings,
    searchLoading,
    searchError,
    uploading,
    uploadProgress,
    uploadActive,
    uploadPaused,
    uploadQueue,
    canCreate,
    canModify,
  ],
  () => {
    const selectedCount = selected.value.length
    const uploadStatus = {
      uploading: uploading.value,
      uploadActive: uploadActive.value,
      uploadPaused: uploadPaused.value,
      uploadProgress: uploadProgress.value,
      uploadQueueCount: uploadQueue.value.length,
    }
    if (currentItem.value) {
      emit('status', {
        isFile: true,
        selectedCount: 0,
        hasPrev: previewSiblings.value.length > 1,
        hasNext: previewSiblings.value.length > 1,
        previewIndex: previewIndex.value,
        previewTotal: previewSiblings.value.length,
        ...uploadStatus,
        canCreate: canCreate.value,
        canModify: canModify.value,
      })
      return
    }
    const folders = items.value.filter((item) => item.isDir).length
    emit('status', {
      isFile: false,
      folderCount: folders,
      fileCount: items.value.length - folders,
      resultCount: searchTerm.value ? searchResults.value.length : null,
      selectedCount,
      canRename: selectedCount === 1,
      ...uploadStatus,
      canCreate: canCreate.value,
      canModify: canModify.value,
    })
  },
  { immediate: true, deep: true },
)

function openInput(mode, config) {
  Object.assign(inputState, {
    open: true,
    mode,
    busy: false,
    title: '',
    label: '',
    placeholder: '',
    initialValue: '',
    confirmLabel: t('general.ok'),
    destructive: false,
    ...config,
  })
}

async function handleInputSubmit(value) {
  if (!value || inputState.busy) return
  inputState.busy = true
  try {
    if (inputState.mode === 'new-file') {
      const name = String(value || '').trim()
      if (!name || name.includes('/') || name.includes('\\')) {
        throw new Error(t('prompts.renameMessageInvalid'))
      }
      const existing = (directory.value?.items || items.value || []).some((item) => item.name === name)
      if (existing) {
        throw new Error(t('prompts.renameMessageConflict', { filename: name }))
      }
      await api.createFile(currentSource.value, currentPath.value, name, '')
      showToast({ title: t('prompts.newFileSuccess') })
    } else if (inputState.mode === 'new-folder') {
      await api.createFolder(currentSource.value, currentPath.value, value)
      showToast({ title: t('ui.folderCreated', { name: value }) })
    } else if (inputState.mode === 'rename' && selected.value.length === 1) {
      const result = await api.renameItem(selected.value[0], value)
      const failed = Array.isArray(result?.failed) ? result.failed.length : 0
      showToast({ title: failed > 0 ? t('ui.renameFailed') : t('ui.renamed') })
    } else if (inputState.mode === 'copy' || inputState.mode === 'move') {
      const dest = value.startsWith('/') ? value : `/${value}`
      const result = await api.moveCopyItems({ items: selected.value, action: inputState.mode, destDir: dest })
      const failed = Array.isArray(result?.failed) ? result.failed.length : 0
      if (failed > 0) {
        const key = inputState.mode === 'copy' ? 'ui.itemsCouldNotBeCopied' : 'ui.itemsCouldNotBeMoved'
        showToast({ title: t(key, { count: failed }) })
      } else {
        showToast({ title: inputState.mode === 'copy' ? t('ui.copied') : t('ui.moved') })
      }
    } else if (inputState.mode === 'archive') {
      const targets = [...selected.value]
      if (!targets.length) throw new Error(t('ui.noItemsSelected'))
      let destination = value.startsWith('/') ? value : api.joinPath(currentPath.value, value)
      destination = destination.replace(/\/+/g, '/')
      if (destination.length > 1) destination = destination.replace(/\/+$/, '')
      if (!destination || destination === '/') throw new Error(t('ui.enterArchiveFileName'))
      if (!/\.(zip|tar\.gz|tgz)$/i.test(destination)) destination += '.zip'
      const format = /\.(tar\.gz|tgz)$/i.test(destination) ? 'tar.gz' : 'zip'
      await request('resources/archive', {
        method: 'POST',
        body: {
          fromSource: targets[0].source || currentSource.value,
          paths: targets.map((item) => item.path),
          destination,
          format,
          deleteAfter: Boolean(appState.user?.deleteAfterArchive),
        },
      })
      showToast({ title: t('ui.archiveCreated', { name: api.baseName(destination) }) })
    } else if (inputState.mode === 'unarchive') {
      const target = selected.value.length === 1 ? selected.value[0] : null
      if (!target || !isArchiveItem(target)) throw new Error(t('ui.selectSingleArchive'))
      const destination = normalizeDirPath(value)
      await request('resources/unarchive', {
        method: 'POST',
        body: {
          fromSource: target.source || currentSource.value,
          path: target.path,
          destination,
        },
      })
      showToast({ title: t('ui.extractedItem', { name: target.name }) })
    }
    inputState.open = false
    await load()
  } catch (err) {
    showToast({ title: err?.message || t('prompts.operationFailed') })
  } finally {
    inputState.busy = false
  }
}

function newFolder() {
  openInput('new-folder', { title: t('general.newFolder'), label: '', placeholder: t('general.newFolder'), confirmLabel: t('general.create') })
}

function newFile() {
  if (!canModify.value) {
    showToast({ title: t('general.readOnly') })
    return
  }
  openInput('new-file', {
    title: t('prompts.newFile'),
    label: '',
    placeholder: t('ui.newFileNamePlaceholder'),
    confirmLabel: t('general.create'),
  })
}

function renameSelected() {
  if (selected.value.length !== 1) return
  openInput('rename', {
    title: t('general.rename'),
    label: t('ui.newName'),
    initialValue: selected.value[0].name,
    confirmLabel: t('general.rename'),
  })
}

function copySelected() {
  if (!selected.value.length) return
  destinationState.mode = 'copy'
  destinationState.open = true
}

function moveSelected() {
  if (!selected.value.length) return
  destinationState.mode = 'move'
  destinationState.open = true
}

async function submitDestination(destDir) {
  const targets = [...selected.value]
  const action = destinationState.mode
  if (!targets.length) {
    destinationState.open = false
    return
  }
  try {
    const result = await api.moveCopyItems({ items: targets, action, destDir })
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failed > 0) {
      const key = action === 'copy' ? 'ui.itemsCouldNotBeCopied' : 'ui.itemsCouldNotBeMoved'
      showToast({ title: t(key, { count: failed }) })
    } else {
      showToast({ title: action === 'copy' ? t('ui.copied') : t('ui.moved') })
    }
    destinationState.open = false
    if (action === 'move') selected.value = []
    await load()
  } catch (err) {
    showToast({ title: err?.message || t('prompts.operationFailed') })
  }
}

function deleteSelected() {
  if (!selected.value.length) return
  if (selected.value.length === 1 && appState.user?.deleteWithoutConfirming) {
    void confirmDelete()
    return
  }
  deleteDialogOpen.value = true
}

async function confirmDelete() {
  const targets = [...selected.value]
  try {
    const result = await api.deleteItems(targets)
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failed > 0) {
      showToast({ title: t('ui.itemsCouldNotBeDeleted', { count: failed }) })
    } else {
      showToast({ title: targets.length === 1 ? t('ui.deletedItem', { name: targets[0].name }) : t('ui.itemsDeleted', { count: targets.length }) })
    }
    selected.value = []
    await load()
  } catch (err) {
    showToast({ title: err?.message || t('ui.deleteFailed') })
  }
}

function upload() {
  uploadInputEl.value?.click()
}

function getUploadChunkSizeBytes() {
  const raw = Number(appState.user?.fileLoading?.uploadChunkSizeMb)
  const mb = Number.isFinite(raw) && raw > 0 && raw <= UPLOAD_MAX_CHUNK_MB ? raw : UPLOAD_DEFAULT_CHUNK_MB
  return Math.max(64 * 1024, Math.floor(mb * 1024 * 1024))
}

function getMaxConcurrentUploads() {
  const raw = Number(appState.user?.fileLoading?.maxConcurrentUpload)
  if (!Number.isFinite(raw) || raw <= 0) return 3
  return Math.min(10, Math.max(1, Math.floor(raw)))
}

function uploadMtimeHeaders(file) {
  if (!appState.user?.fileLoading?.preserveModTime) return {}
  const ms = Number(file?.lastModified)
  if (!Number.isFinite(ms) || ms <= 0) return {}
  return { 'X-File-Mtime': String(Math.floor(ms / 1000)) }
}

function numberedName(name, n) {
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  return `${stem}_${String(n).padStart(2, '0')}${ext}`
}

function uniqueUploadName(name, reserved) {
  if (!reserved.has(name)) return name
  for (let n = 1; n < 10000; n += 1) {
    const candidate = numberedName(name, n)
    if (!reserved.has(candidate)) return candidate
  }
  return `${name}_${Date.now()}`
}

function drainUploadConflictQueue() {
  if (uploadConflictPromptActive || !uploadConflictPromptQueue.length) return
  const current = uploadConflictPromptQueue.shift()
  uploadConflictPromptActive = true
  uploadConflictState.fileNames = current.names
  uploadConflictState.open = true
  uploadConflictResolver = (choice) => {
    uploadConflictPromptActive = false
    uploadConflictResolver = null
    current.resolve(choice)
    drainUploadConflictQueue()
  }
}

function requestUploadConflictChoice(names) {
  if (uploadDisposed) return Promise.resolve('cancel')
  return new Promise((resolve) => {
    uploadConflictPromptQueue.push({ names, resolve })
    drainUploadConflictQueue()
  })
}

function resolveUploadConflict(choice) {
  uploadConflictState.open = false
  const resolver = uploadConflictResolver
  uploadConflictResolver = null
  if (resolver) resolver(choice)
}

function isUploadQueueActive() {
  return activeUploadCount.value > 0 || uploadQueue.value.some((item) => ['pending', 'uploading', 'paused'].includes(item.status))
}

function hasRunningUploads() {
  return activeUploadCount.value > 0 || uploadQueue.value.some((item) => ['pending', 'uploading'].includes(item.status))
}

function resetUploadStats(source = '', dir = '') {
  uploadStats = { total: 0, completed: 0, failed: 0, cancelled: 0, lastName: '', source, dir }
}

function enqueueUploadEntries(source, dir, entries) {
  if (uploadDisposed || !entries.length) return
  if (!isUploadQueueActive()) resetUploadStats(source, dir)
  for (const entry of entries) {
    const name = entry.name || entry.file.name
    const item = {
      id: ++uploadIdSeq,
      sessionId: api.newUploadSessionId(),
      file: entry.file,
      name,
      originalName: entry.file.name,
      source,
      dir,
      path: api.joinPath(dir, name),
      size: Number(entry.file.size) || 0,
      mime: entry.file.type || '',
      progress: 0,
      uploadedBytes: 0,
      status: 'pending',
      overwrite: Boolean(entry.overwrite),
      chunkOffset: 0,
      error: '',
      activeRequest: null,
      running: false,
    }
    uploadQueue.value.push(item)
    uploadStats.total += 1
    uploadStats.source = source
    uploadStats.dir = dir
  }
  uploadsPaused = false
  processUploadQueue()
}

async function uploadFiles(fileList) {
  const files = Array.from(fileList || []).filter((file) => file && typeof file.name === 'string')
  if (!files.length || uploadDisposed) return
  if (!currentSource.value) {
    showToast({ title: t('ui.noSourcesForAccount') })
    return
  }
  if (!canCreate.value) {
    showToast({ title: t('general.readOnly') })
    return
  }
  const source = currentSource.value
  const dir = currentPath.value
  const existing = new Set()
  if (directory.value?.source === source && normalizeDirPath(directory.value.path || '/') === normalizeDirPath(dir)) {
    for (const item of items.value || []) existing.add(item.name)
  } else {
    for (const item of items.value || []) existing.add(item.name)
  }
  for (const item of uploadQueue.value) {
    if (item.source === source && item.dir === dir && ['pending', 'uploading', 'paused', 'conflict'].includes(item.status)) {
      existing.add(item.name)
    }
  }

  const conflicting = files.filter((file) => existing.has(file.name))
  let entries = files.map((file) => ({ file, name: file.name, overwrite: false }))

  if (conflicting.length) {
    const choice = await requestUploadConflictChoice(conflicting.map((file) => file.name))
    if (choice === 'cancel') return
    if (choice === 'replace') {
      const overwriteNames = new Set(conflicting.map((file) => file.name))
      entries = entries.map((entry) => ({ ...entry, overwrite: overwriteNames.has(entry.name) }))
    } else if (choice === 'keep-both') {
      const reserved = new Set(existing)
      let renamed = 0
      entries = entries.map((entry) => {
        if (!reserved.has(entry.name)) {
          reserved.add(entry.name)
          return entry
        }
        const nextName = uniqueUploadName(entry.name, reserved)
        reserved.add(nextName)
        renamed += 1
        return { ...entry, name: nextName, overwrite: false, renamedFrom: entry.name }
      })
      if (renamed > 0) showToast({ title: t('prompts.uploadRenamed', { count: renamed }) })
    } else if (choice === 'skip') {
      entries = entries.filter((entry) => !existing.has(entry.name))
      showToast({ title: t('prompts.uploadSkipped', { count: conflicting.length }) })
    }
  }

  if (uploadDisposed) return
  if (entries.length) enqueueUploadEntries(source, dir, entries)
}

function processUploadQueue() {
  if (uploadDisposed || uploadsPaused) return
  const max = getMaxConcurrentUploads()
  while (activeUploadCount.value < max && !uploadsPaused && !uploadDisposed) {
    const next = uploadQueue.value.find((item) => item.status === 'pending' && !item.running)
    if (!next) break
    startUploadItem(next)
  }
  if (!hasRunningUploads() && !uploadQueue.value.some((item) => item.status === 'paused' || item.status === 'conflict')) {
    void maybeHandleUploadsIdle()
  }
}

function startUploadItem(item) {
  if (!item || item.status !== 'pending' || item.running || uploadDisposed) return
  activeUploadCount.value += 1
  item.running = true
  item.status = 'uploading'
  item.error = ''
  void runUploadItem(item).finally(() => {
    item.running = false
    activeUploadCount.value = Math.max(0, activeUploadCount.value - 1)
    item.activeRequest = null
    processUploadQueue()
  })
}

async function uploadSingleItem(item) {
  const headers = {
    'X-File-Upload-Session': item.sessionId,
    'X-File-Total-Size': String(item.size),
    ...uploadMtimeHeaders(item.file),
  }
  const requestPromise = api.uploadResource(item.source, item.path, item.file, {
    overwrite: item.overwrite,
    headers,
    onProgress: (fraction) => {
      if (item.status !== 'uploading') return
      const safe = Math.min(1, Math.max(0, Number(fraction) || 0))
      item.progress = Math.round(safe * 1000) / 10
      item.uploadedBytes = item.size * safe
    },
  })
  item.activeRequest = requestPromise
  try {
    await requestPromise
  } finally {
    if (item.activeRequest === requestPromise) item.activeRequest = null
  }
}

async function uploadChunkedItem(item, chunkSize) {
  let offset = Number(item.chunkOffset) || 0
  while (offset < item.size && item.status === 'uploading') {
    if (uploadsPaused) {
      item.status = 'paused'
      break
    }
    const end = Math.min(offset + chunkSize, item.size)
    const chunk = item.file.slice(offset, end)
    const headers = {
      'X-File-Upload-Session': item.sessionId,
      'X-File-Chunk-Offset': String(offset),
      'X-File-Total-Size': String(item.size),
      ...uploadMtimeHeaders(item.file),
    }
    const requestPromise = api.uploadResource(item.source, item.path, chunk, {
      overwrite: item.overwrite,
      headers,
      onProgress: (fraction) => {
        if (item.status !== 'uploading') return
        const safe = Math.min(1, Math.max(0, Number(fraction) || 0))
        const total = offset + chunk.size * safe
        item.progress = item.size > 0 ? (total / item.size) * 100 : 100
        item.uploadedBytes = total
      },
    })
    item.activeRequest = requestPromise
    try {
      await requestPromise
    } finally {
      if (item.activeRequest === requestPromise) item.activeRequest = null
    }
    offset = end
    item.chunkOffset = offset
    item.uploadedBytes = offset
    item.progress = item.size > 0 ? Math.round((offset / item.size) * 1000) / 10 : 100
    if (item.status !== 'uploading') break
  }
}

async function handleUploadConflict(item) {
  item.status = 'conflict'
  item.error = ''
  const choice = await requestUploadConflictChoice([item.name])
  if (choice === 'replace') {
    item.overwrite = true
    item.status = 'pending'
  } else if (choice === 'keep-both') {
    const reserved = new Set((items.value || []).map((entry) => entry.name))
    for (const other of uploadQueue.value) {
      if (other !== item && other.source === item.source && other.dir === item.dir && ['pending', 'uploading', 'paused', 'conflict'].includes(other.status)) {
        reserved.add(other.name)
      }
    }
    const nextName = uniqueUploadName(item.originalName || item.name, reserved)
    item.name = nextName
    item.path = api.joinPath(item.dir, nextName)
    item.sessionId = api.newUploadSessionId()
    item.chunkOffset = 0
    item.progress = 0
    item.uploadedBytes = 0
    item.overwrite = false
    item.status = 'pending'
    showToast({ title: t('prompts.uploadRenamed', { count: 1 }) })
  } else if (choice === 'skip') {
    item.status = 'cancelled'
    showToast({ title: t('prompts.uploadSkipped', { count: 1 }) })
  } else {
    item.status = 'cancelled'
  }
}

async function runUploadItem(item) {
  try {
    const chunkSize = getUploadChunkSizeBytes()
    if (item.size === 0 || item.size <= chunkSize) {
      await uploadSingleItem(item)
    } else {
      await uploadChunkedItem(item, chunkSize)
    }
    if (item.status === 'uploading') {
      item.status = 'completed'
      item.progress = 100
      item.uploadedBytes = item.size
      uploadStats.completed += 1
      uploadStats.lastName = item.name
      uploadStats.source = item.source
      uploadStats.dir = item.dir
    }
  } catch (err) {
    if (item.status === 'paused' || item.status === 'cancelled' || err?.name === 'AbortError') return
    if (err?.status === 409) {
      await handleUploadConflict(item)
      return
    }
    item.status = 'error'
    item.error = err?.message || t('notifications.uploadFailedTitle')
    item.progress = item.size > 0 && item.chunkOffset > 0 ? Math.round((item.chunkOffset / item.size) * 1000) / 10 : 0
    item.uploadedBytes = item.chunkOffset || 0
    uploadStats.failed += 1
    showToast({ title: item.error || t('notifications.uploadFailedTitle') })
  }
}

async function maybeHandleUploadsIdle() {
  if (uploadDisposed) return
  if (hasRunningUploads() || uploadQueue.value.some((item) => item.status === 'paused' || item.status === 'conflict')) return
  if (!uploadStats.total) return
  const stats = { ...uploadStats }
  resetUploadStats()
  if (stats.completed > 0) {
    if (stats.failed > 0) {
      showToast({ title: t('prompts.partialSuccess', { succeeded: stats.completed, failed: stats.failed }) })
    } else if (stats.total === 1) {
      showToast({ title: t('ui.uploadedItem', { name: stats.lastName }) })
    } else {
      showToast({ title: t('ui.uploadedFiles', { count: stats.completed }) })
    }
    if (currentSource.value === stats.source && currentPath.value === stats.dir && !uploadDisposed) {
      if (currentItem.value) router.push(filesRoute(currentSource.value, currentPath.value))
      else await load()
    }
  }
}

async function pauseUpload(item) {
  if (!item) return
  if (item.status === 'pending') {
    item.status = 'paused'
    item.error = ''
    return
  }
  if (item.status !== 'uploading') return
  const activeRequest = item.activeRequest
  item.status = 'paused'
  item.error = ''
  const chunked = item.size > getUploadChunkSizeBytes()
  if (chunked) {
    try {
      await api.signalUploadPause(item.source, item.path)
    } catch (err) {
      console.warn('upload pause signal failed', err)
    }
  }
  activeRequest?.abort?.()
  item.progress = item.size > 0 && item.chunkOffset > 0 ? Math.round((item.chunkOffset / item.size) * 1000) / 10 : 0
  item.uploadedBytes = item.chunkOffset || 0
}

async function pauseAllUploads() {
  uploadsPaused = true
  const jobs = []
  for (const item of uploadQueue.value) {
    if (item.status === 'uploading') jobs.push(pauseUpload(item))
    else if (item.status === 'pending') {
      item.status = 'paused'
      item.error = ''
    }
  }
  await Promise.all(jobs)
}

function resumeUploadById(id) {
  const item = uploadQueue.value.find((entry) => entry.id === id)
  if (!item || item.status !== 'paused') return
  uploadsPaused = false
  item.status = 'pending'
  item.error = ''
  if (!item.chunkOffset) item.progress = 0
  processUploadQueue()
}

function resumeAllUploads() {
  uploadsPaused = false
  for (const item of uploadQueue.value) {
    if (item.status === 'paused') {
      item.status = 'pending'
      item.error = ''
      if (!item.chunkOffset) item.progress = 0
    }
  }
  processUploadQueue()
}

function cancelUploadItem(item) {
  if (!item || uploadDisposed) return
  if (['pending', 'uploading', 'paused', 'conflict'].includes(item.status)) {
    const shouldAbort = item.status === 'uploading' || item.running
    item.status = 'cancelled'
    item.error = ''
    if (shouldAbort) item.activeRequest?.abort?.()
    item.progress = item.size > 0 && item.chunkOffset > 0 ? Math.round((item.chunkOffset / item.size) * 1000) / 10 : 0
    item.uploadedBytes = item.chunkOffset || 0
    uploadStats.cancelled += 1
  }
}

function pauseUploadById(id) {
  const item = uploadQueue.value.find((entry) => entry.id === id)
  if (item) void pauseUpload(item)
}

function cancelUploadById(id) {
  const item = uploadQueue.value.find((entry) => entry.id === id)
  if (item) cancelUploadItem(item)
}

async function cancelAllUploads() {
  uploadsPaused = false
  while (uploadConflictPromptQueue.length) uploadConflictPromptQueue.shift().resolve('cancel')
  if (uploadConflictResolver) {
    uploadConflictState.open = false
    const resolver = uploadConflictResolver
    uploadConflictResolver = null
    uploadConflictPromptActive = false
    resolver('cancel')
  }
  for (const item of [...uploadQueue.value]) cancelUploadItem(item)
}

function retryUploadById(id) {
  const item = uploadQueue.value.find((entry) => entry.id === id)
  if (!item || !['error', 'cancelled', 'conflict'].includes(item.status)) return
  item.error = ''
  item.status = 'pending'
  if (!hasRunningUploads() && !uploadQueue.value.some((other) => other.id !== id && ['pending', 'uploading', 'paused'].includes(other.status))) {
    resetUploadStats(item.source, item.dir)
  }
  uploadStats.total += 1
  const chunkSize = getUploadChunkSizeBytes()
  const chunked = item.size > chunkSize
  if (!chunked || !item.chunkOffset || item.chunkOffset >= item.size) {
    if (!chunked || item.chunkOffset >= item.size) item.chunkOffset = 0
    item.progress = 0
    item.uploadedBytes = 0
  } else {
    item.progress = Math.round((item.chunkOffset / item.size) * 1000) / 10
    item.uploadedBytes = item.chunkOffset
  }
  processUploadQueue()
}

function clearCompletedUploads() {
  uploadQueue.value = uploadQueue.value.filter((item) => !['completed', 'error', 'cancelled'].includes(item.status))
  if (!uploadQueue.value.length && activeUploadCount.value === 0) resetUploadStats()
}

function removeUploadById(id) {
  const item = uploadQueue.value.find((entry) => entry.id === id)
  if (item && ['pending', 'uploading', 'paused', 'conflict'].includes(item.status)) cancelUploadItem(item)
  uploadQueue.value = uploadQueue.value.filter((entry) => entry.id !== id)
  if (!uploadQueue.value.length && activeUploadCount.value === 0) resetUploadStats()
}

function openUploadQueue() {
  uploadQueueOpen.value = true
}

function handleUploadChange(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  void uploadFiles(files)
}

function handleDrop(event) {
  if (hasInternalDrag(event)) return
  void uploadFiles(Array.from(event.dataTransfer?.files || []))
}

function downloadItem(item) {
  if (!item) return
  api.triggerDownload(item.source || currentSource.value, [item.path])
}

function downloadSelected() {
  if (selected.value.length) api.triggerDownload(currentSource.value, selected.value.map((item) => item.path))
  else if (currentItem.value) downloadItem(currentItem.value)
}

function clearSelection() {
  selected.value = []
}

function shareSelected() {
  if (selected.value.length) {
    shareTargets.value = selected.value.map((item) => ({ source: item.source || currentSource.value, path: item.path, name: item.name }))
  } else if (directory.value) {
    shareTargets.value = [{ source: currentSource.value, path: currentPath.value, name: sourceDisplayName.value }]
  } else if (currentItem.value) {
    shareTargets.value = [{ source: currentSource.value, path: currentItem.value.path, name: currentItem.value.name }]
  }
  if (shareTargets.value.length) shareDialogOpen.value = true
}

async function submitShare(options) {
  sharing.value = true
  const links = []
  try {
    for (const target of shareTargets.value) {
      const result = await api.createShare({
        source: target.source,
        path: target.path,
        title: options.title || target.name,
        ...options,
      })
      let hash = result?.hash || result?.Hash
      if (!hash) {
        const shares = await api.listShares()
        const list = Array.isArray(shares) ? shares : (shares?.shares || shares?.items || [])
        const match = list.find((share) => share.path === target.path || share.path === target.path.replace(/\/$/, ''))
        hash = match?.hash
      }
      if (hash) links.push(api.shareUrl(hash))
    }
    shareDialogOpen.value = false
    if (links.length) {
      try {
        await navigator.clipboard.writeText(links[0])
      } catch {
        // clipboard may be unavailable
      }
      showToast({
        title: links.length === 1 ? t('ui.shareLinkCopied') : t('ui.shareLinksCreated', { count: links.length }),
      })
    } else {
      showToast({ title: t('ui.shareCreated') })
    }
  } catch (err) {
    showToast({ title: err?.message || t('ui.couldNotCreateShare') })
  } finally {
    sharing.value = false
  }
}

function stepFile(delta) {
  if (!previewSiblings.value.length) return
  const next = (previewIndex.value + delta + previewSiblings.value.length) % previewSiblings.value.length
  const target = previewSiblings.value[next]
  router.push(filesRoute(target.source || currentSource.value, target.path, true))
}

function goParent() {
  router.push(filesRoute(currentSource.value, api.parentPath(currentPath.value)))
}

function retry() {
  load()
}

defineExpose({
  newFile,
  newFolder,
  upload,
  openUploadQueue,
  pauseAllUploads,
  resumeAllUploads,
  cancelAllUploads,
  copySelected,
  moveSelected,
  renameSelected,
  deleteSelected,
  downloadSelected,
  shareSelected,
  archiveSelected,
  unarchiveSelected,
  pinSelected,
  togglePinSelected,
  clearSelection,
  stepFile,
  goParent,
  reload: load,
  setViewModeFamily,
  setViewMode,
})

onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  clearTimeout(longPressTimer)
  clearTimeout(suppressClickTimer)
  fetchAbort?.abort()
  searchAbort?.abort()
  void cancelAllUploads()
  uploadDisposed = true
  while (uploadConflictPromptQueue.length) uploadConflictPromptQueue.shift().resolve('cancel')
})
</script>

<template>
  <div class="files-view-root">
    <input ref="uploadInputEl" type="file" multiple style="display: none" @change="handleUploadChange" spellcheck="false" />

    <template v-if="currentItem">
      <PreviewView
        :item="currentItem"
        :index="previewIndex"
        :total="previewSiblings.length"
        @prev="stepFile(-1)"
        @next="stepFile(1)"
        @back="goParent"
        @download="downloadItem(currentItem)"
        @info="shareSelected()"
      />
    </template>

    <template v-else>
      <div class="files-header" :class="{ 'is-scrolled': false }">
        <div class="files-toolbar">
          <nav class="breadcrumbs" :aria-label="t('ui.folderPath')">
            <template v-for="(crumb, index) in breadcrumbs" :key="crumb.path">
              <span v-if="index > 0" class="crumb-sep"><AppIcon name="pan-end" :size="12" /></span>
              <button
                type="button"
                class="crumb"
                :class="{ 'drop-target': dragOverKey === `crumb:${crumb.path}` }"
                :aria-current="index === breadcrumbs.length - 1 ? 'page' : undefined"
                @click="goToCrumb(crumb)"
                @dragover="onCrumbDragOver(crumb, $event)"
                @dragleave="onCrumbDragLeave(crumb, $event)"
                @drop="onCrumbDrop(crumb, $event)"
              >
                <AppIcon v-if="index === 0" name="folder" :size="14" />
                <span>{{ crumb.name }}</span>
              </button>
            </template>
          </nav>

          <div class="toolbar-actions">
            <SortMenu
              :sort-key="sortKey"
              :sort-asc="sortAsc"
              :view-mode="viewMode"
              :gallery-size="gallerySize"
              @sort="setSortFromMenu"
              @update:view-mode="setViewMode"
              @update:gallery-size="setGallerySize"
            />
          </div>
        </div>

        <div v-if="(viewMode === 'list' || viewMode === 'compact') && displayItems.length" class="file-list-header" :class="{ 'has-quick-download': quickDownloadEnabled }" aria-hidden="true">
          <button type="button" class="sort-col col-name" :class="{ active: sortKey === 'name' }" @click="setSort('name')">
            <span>{{ t('general.name') }}</span>
            <AppIcon v-if="sortKey === 'name'" :name="sortAsc ? 'pan-down' : 'pan-up'" :size="12" />
          </button>
          <span class="file-meta file-meta-header">
            <button type="button" class="sort-col size" :class="{ active: sortKey === 'size' }" @click="setSort('size')">
              <span>{{ t('general.size') }}</span>
              <AppIcon v-if="sortKey === 'size'" :name="sortAsc ? 'pan-down' : 'pan-up'" :size="12" />
            </button>
            <button v-if="viewMode !== 'compact'" type="button" class="sort-col modified" :class="{ active: sortKey === 'modified' }" @click="setSort('modified')">
              <span>{{ t('ui.modified') }}</span>
              <AppIcon v-if="sortKey === 'modified'" :name="sortAsc ? 'pan-down' : 'pan-up'" :size="12" />
            </button>
            <span v-if="showTypeColumn" class="file-meta-col type">{{ t('general.type') }}</span>
            <span v-if="showCreationDateColumn" class="file-meta-col created">{{ t('profileSettings.created') }}</span>
          </span>
        </div>
      </div>

      <div
        class="file-scroll"
        @dragover.prevent
        @drop.prevent="handleDrop"
        @contextmenu="handleScrollContextMenu"
        @pointerdown="startBlankLongPress"
        @pointerup="cancelLongPress"
        @pointercancel="cancelLongPress"
        @pointermove="moveLongPress"
      >
        <div v-if="loading" class="empty-pad">
          <p class="preview-caption">{{ t('ui.loadingFolder') }}</p>
        </div>

        <div v-else-if="error" class="empty-pad">
          <StatusPage
            icon="dialog-error"
            :title="t('ui.couldNotLoadFolder')"
            :description="error?.message || t('ui.resourceCouldNotLoad')"
          >
            <button type="button" class="btn pill suggested" @click="retry">{{ t('general.retry') }}</button>
          </StatusPage>
        </div>

        <div v-else-if="searchTerm && searchLoading" class="empty-pad">
          <p class="preview-caption">{{ t('ui.searching') }}</p>
        </div>

        <div v-else-if="searchTerm && searchError" class="empty-pad">
          <StatusPage :icon="searchTerm.length < Number(globalVars.minSearchLength || 1) ? 'system-search' : 'dialog-error'" :title="searchTerm.length < Number(globalVars.minSearchLength || 1) ? t('general.search') : t('ui.searchFailedTitle')" :description="searchError">
            <button type="button" class="btn pill" @click="$emit('clear-search')">{{ t('ui.clearSearch') }}</button>
          </StatusPage>
        </div>

        <div v-else-if="searchTerm && displayItems.length === 0" class="empty-pad">
          <StatusPage icon="system-search" :title="t('ui.noResults')" :description="t('ui.tryDifferentSearchTerm')">
            <button type="button" class="btn pill" @click="$emit('clear-search')">{{ t('ui.clearSearch') }}</button>
          </StatusPage>
        </div>

        <div v-else-if="!searchTerm && displayItems.length === 0" class="empty-pad">
          <StatusPage icon="folder" :title="t('ui.folderEmptyTitle')" :description="t('ui.folderEmptyDescription')">
            <button type="button" class="btn pill suggested" @click="newFolder">
              <AppIcon name="folder-new" />
              {{ t('ui.newFolderMenu') }}
            </button>
          </StatusPage>
        </div>

        <div v-else-if="viewMode === 'list'" class="file-list" :style="{ '--list-icon-box': `${listIconBox}px` }" :role="'list'" :aria-label="t('general.files')">
          <BoxedList>
            <template v-for="(item, index) in displayItems" :key="`${item.source}/${item.path}`">
              <div
                v-if="!searchTerm && item.pinned && (index === 0 || !displayItems[index - 1].pinned)"
                class="pinned-group-header"
                role="presentation"
              >
                <AppIcon name="star-filled" :size="12" />
                <span>{{ t('general.pinned') }}</span>
              </div>
              <div
                class="file-row"
                :class="{ selected: isSelected(item), 'drop-target': dragOverKey === `item:${itemKey(item)}` }"
                role="listitem"
                tabindex="0"
                draggable="true"
                :aria-label="item.name"
                @click="onItemClick(item, $event)"
                @dblclick="onItemDblClick(item, $event)"
                @keydown.enter.prevent="activate(item)"
                @keydown.space.prevent="toggleSelect(item, $event)"
                @contextmenu.prevent="openItemContextMenu(item, $event)"
                @dragstart="onItemDragStart(item, $event)"
                @dragend="onItemDragEnd"
                @dragover="onFolderDragOver(item, $event)"
                @dragleave="onFolderDragLeave(item, $event)"
                @drop="onFolderDrop(item, $event)"
                @pointerdown.stop="startItemLongPress(item, $event)"
                @pointerup="cancelLongPress"
                @pointercancel="cancelLongPress"
                @pointermove="moveLongPress"
              >
                <button
                  v-if="!searchTerm"
                  type="button"
                  class="file-select"
                  role="checkbox"
                  :aria-checked="isSelected(item)"
                  :aria-label="isSelected(item) ? t('ui.deselectItem', { name: item.name }) : t('ui.selectItem', { name: item.name })"
                  @click="toggleSelect(item, $event)"
                >
                  <AppIcon v-if="isSelected(item)" name="check" :size="13" />
                </button>
                <span class="file-icon" :class="{ folder: item.isDir }">
                  <FileIcon :item="item" :size="listIconSize(item)" />
                </span>
                <span class="row-text">
                  <span class="row-title">
                    <span v-if="item.pinned" class="pinned-badge" :aria-label="t('general.pinned')">
                      <AppIcon name="star-filled" :size="13" />
                    </span>{{ item.name }}
                  </span>
                  <span v-if="searchTerm && item.source" class="row-subtitle">{{ item.source }}{{ item.path }}</span>
                </span>
                <span class="file-meta">
                  <span class="size">{{ item.isDir ? t('general.folder') : formatBytes(item.size) }}</span>
                  <span v-if="viewMode !== 'compact'" class="modified">{{ formatModified(item.modified) }}</span>
                  <span v-if="showTypeColumn" class="file-meta-col type">{{ item.isDir ? t('general.folder') : (item.type || '—') }}</span>
                  <span v-if="showCreationDateColumn" class="file-meta-col created">{{ formatModified(item.created) }}</span>
                </span>
                <button
                  v-if="quickDownloadEnabled"
                  type="button"
                  class="icon-button quick-download-button"
                  :class="{ 'is-placeholder': item.isDir }"
                  :aria-label="t('general.download')"
                  :disabled="item.isDir"
                  draggable="false"
                  @click.stop="downloadItem(item)"
                  @pointerdown.stop
                >
                  <AppIcon name="folder-download" :size="16" />
                </button>
                <button
                  type="button"
                  class="icon-button context-menu-button"
                  :aria-label="t('ui.moreActions')"
                  draggable="false"
                  @click.stop="openItemMenuFromButton(item, $event)"
                  @pointerdown.stop
                >
                  <AppIcon name="open-menu" :size="16" />
                </button>
              </div>
            </template>
          </BoxedList>
        </div>

        <div v-else class="file-grid normal" :style="{ '--file-tile-size': `${gridTileSize}px` }" :role="'list'" :aria-label="t('general.files')">
          <template v-for="(item, index) in displayItems" :key="`${item.source}/${item.path}`">
            <div
              v-if="!searchTerm && item.pinned && (index === 0 || !displayItems[index - 1].pinned)"
              class="pinned-group-header grid-pinned-header"
              role="presentation"
            >
              <AppIcon name="star-filled" :size="12" />
              <span>{{ t('general.pinned') }}</span>
            </div>
            <div
              class="file-card"
              :class="{ selected: isSelected(item), 'drop-target': dragOverKey === `item:${itemKey(item)}` }"
              role="listitem"
              tabindex="0"
              draggable="true"
              :aria-label="item.name"
              @click="onItemClick(item, $event)"
              @dblclick="onItemDblClick(item, $event)"
              @keydown.enter.prevent="activate(item)"
              @keydown.space.prevent="toggleSelect(item, $event)"
              @contextmenu.prevent="openItemContextMenu(item, $event)"
              @dragstart="onItemDragStart(item, $event)"
              @dragend="onItemDragEnd"
              @dragover="onFolderDragOver(item, $event)"
              @dragleave="onFolderDragLeave(item, $event)"
              @drop="onFolderDrop(item, $event)"
              @pointerdown.stop="startItemLongPress(item, $event)"
              @pointerup="cancelLongPress"
              @pointercancel="cancelLongPress"
              @pointermove="moveLongPress"
            >
              <button
                v-if="quickDownloadEnabled && !item.isDir"
                type="button"
                class="icon-button quick-download-button card-quick-download"
                :aria-label="t('general.download')"
                draggable="false"
                @click.stop="downloadItem(item)"
                @pointerdown.stop
              >
                <AppIcon name="folder-download" :size="16" />
              </button>
              <span v-if="item.pinned" class="pinned-badge card-pinned" :aria-label="t('general.pinned')">
                <AppIcon name="star-filled" :size="14" />
              </span>
              <button
                type="button"
                class="icon-button context-menu-button card-context-button"
                :aria-label="t('ui.moreActions')"
                draggable="false"
                @click.stop="openItemMenuFromButton(item, $event)"
                @pointerdown.stop
              >
                <AppIcon name="open-menu" :size="16" />
              </button>
              <span v-if="showGalleryThumb(item)" class="file-card-thumb-wrap">
                <img class="file-card-thumb" :src="itemThumbUrl(item)" alt="" loading="lazy" draggable="false" />
              </span>
              <span v-else class="file-icon" :class="{ folder: item.isDir }">
                <FileIcon :item="item" :size="gridIconSize(item)" />
              </span>
              <span class="file-card-name">{{ item.name }}</span>
              <span v-if="viewMode !== 'icons'" class="file-card-meta">{{ item.isDir ? t('general.folder') : formatBytes(item.size) }}</span>
            </div>
          </template>
        </div>
      </div>
    </template>

    <DestinationPickerDialog
      v-model:open="destinationState.open"
      :mode="destinationState.mode"
      :source="currentSource"
      :initial-path="currentPath"
      :items="selected"
      @submit="submitDestination"
    />

    <InputDialog
      v-model:open="inputState.open"
      :title="inputState.title"
      :label="inputState.label"
      :placeholder="inputState.placeholder"
      :initial-value="inputState.initialValue"
      :confirm-label="inputState.confirmLabel"
      :destructive="inputState.destructive"
      :busy="inputState.busy"
      @submit="handleInputSubmit"
    />

    <AlertDialog
      v-model:open="deleteDialogOpen"
      :heading="selected.length === 1 ? t('ui.deleteItemTitle', { name: selected[0].name }) : t('ui.deleteItemsTitle', { count: selected.length })"
      :body="t('ui.deleteCannotUndo')"
      :confirm-label="t('general.delete')"
      :cancel-label="t('general.cancel')"
      destructive
      @confirm="confirmDelete"
    />

    <ShareDialog
      v-model:open="shareDialogOpen"
      :item-name="shareTargets.length === 1 ? shareTargets[0].name : t('ui.itemsLabel', { count: shareTargets.length })"
      :busy="sharing"
      @submit="submitShare"
    />

    <UploadQueueDialog
      v-model:open="uploadQueueOpen"
      :items="uploadQueue"
      @pause="pauseUploadById"
      @resume="resumeUploadById"
      @cancel="cancelUploadById"
      @retry="retryUploadById"
      @remove="removeUploadById"
      @pause-all="pauseAllUploads"
      @resume-all="resumeAllUploads"
      @clear-completed="clearCompletedUploads"
    />

    <UploadConflictDialog
      v-model:open="uploadConflictState.open"
      :file-names="uploadConflictState.fileNames"
      :can-replace="canModify"
      @resolve="resolveUploadConflict"
    />

    <ContextMenu
      :open="contextMenu.open"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :sections="contextMenu.sections"
      @close="closeContextMenu"
      @select="handleContextSelect"
    />
  </div>
</template>
