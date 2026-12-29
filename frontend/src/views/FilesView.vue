<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import AlertDialog from '../components/AlertDialog.vue'
import BoxedList from '../components/BoxedList.vue'
import FileIcon from '../components/FileIcon.vue'
import InputDialog from '../components/InputDialog.vue'
import ShareDialog from '../components/ShareDialog.vue'
import SortMenu from '../components/SortMenu.vue'
import StatusPage from '../components/StatusPage.vue'
import PreviewView from './PreviewView.vue'
import * as api from '../api/client.js'
import { appState, sourceNames } from '../store/app.js'
import { globalVars } from '../config.js'
import { filesRoute } from '../router/index.js'
import { showToast } from '../composables/useToasts.js'
import { formatBytes, formatModified } from '../utils/format.js'

const props = defineProps({
  query: { type: String, default: '' },
})

const emit = defineEmits(['status', 'clear-search'])

const route = useRoute()
const router = useRouter()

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
const sourceDisplayName = computed(() => appState.sources?.[currentSource.value]?.name || currentSource.value || 'Files')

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
const viewMode = ref('list')
const sortKey = ref('name')
const sortAsc = ref(true)

const searchTerm = ref('')
const searchResults = ref([])
const searchLoading = ref(false)
const searchError = ref('')

const uploading = ref(false)
const uploadProgress = ref(0)
const uploadInputEl = ref(null)

const inputState = reactive({
  open: false,
  mode: '',
  title: '',
  label: '',
  placeholder: '',
  initialValue: '',
  confirmLabel: 'OK',
  destructive: false,
  busy: false,
})
const deleteDialogOpen = ref(false)
const sharing = ref(false)
const shareDialogOpen = ref(false)
const shareTargets = ref([])

let fetchAbort = null
let searchAbort = null
let searchTimer = null

function selectedPaths() {
  return new Set(selected.value.map((item) => `${item.source}\u0000${item.path}`))
}
function isSelected(item) {
  return selectedPaths().has(`${item.source}\u0000${item.path}`)
}

function compareItems(a, b) {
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

async function load() {
  if (!currentSource.value) {
    loading.value = false
    error.value = { message: 'No sources are available for this account.' }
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

function scheduleSearch(term) {
  clearTimeout(searchTimer)
  searchAbort?.abort()
  searchAbort = null
  searchError.value = ''
  const query = term.trim()
  searchTerm.value = query
  if (!query) {
    searchResults.value = []
    searchLoading.value = false
    return
  }
  const minLength = Number(globalVars.minSearchLength || 1)
  if (query.length < minLength) {
    searchResults.value = []
    searchLoading.value = false
    searchError.value = `Type at least ${minLength} characters to search.`
    return
  }
  searchLoading.value = true
  searchTimer = setTimeout(async () => {
    const controller = new AbortController()
    searchAbort = controller
    try {
      const results = await api.searchResources(query, [currentSource.value], controller.signal)
      if (controller.signal.aborted) return
      searchResults.value = results
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return
      searchError.value = err?.message || 'Search failed'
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
watch(() => props.query, scheduleSearch, { immediate: true })
watch(displayItems, () => {
  const keys = new Set(displayItems.value.map((item) => `${item.source}\u0000${item.path}`))
  selected.value = selected.value.filter((item) => keys.has(`${item.source}\u0000${item.path}`))
})

watch(
  [displayItems, selected, directory, currentItem, previewSiblings, searchLoading, searchError, uploading, uploadProgress],
  () => {
    const selectedCount = selected.value.length
    if (currentItem.value) {
      emit('status', {
        isFile: true,
        selectedCount: 0,
        hasPrev: previewSiblings.value.length > 1,
        hasNext: previewSiblings.value.length > 1,
        previewIndex: previewIndex.value,
        previewTotal: previewSiblings.value.length,
        uploading: uploading.value,
        uploadProgress: uploadProgress.value,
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
      uploading: uploading.value,
      uploadProgress: uploadProgress.value,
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
    confirmLabel: 'OK',
    destructive: false,
    ...config,
  })
}

async function handleInputSubmit(value) {
  if (!value || inputState.busy) return
  inputState.busy = true
  try {
    if (inputState.mode === 'new-folder') {
      await api.createFolder(currentSource.value, currentPath.value, value)
      showToast({ title: `Folder “${value}” created` })
    } else if (inputState.mode === 'rename' && selected.value.length === 1) {
      const result = await api.renameItem(selected.value[0], value)
      const failed = Array.isArray(result?.failed) ? result.failed.length : 0
      showToast({ title: failed > 0 ? 'Rename failed' : 'Renamed' })
    } else if (inputState.mode === 'copy' || inputState.mode === 'move') {
      const dest = value.startsWith('/') ? value : `/${value}`
      const result = await api.moveCopyItems({ items: selected.value, action: inputState.mode, destDir: dest })
      const failed = Array.isArray(result?.failed) ? result.failed.length : 0
      if (failed > 0) {
        showToast({ title: `${failed} item(s) could not be ${inputState.mode === 'copy' ? 'copied' : 'moved'}` })
      } else {
        showToast({ title: inputState.mode === 'copy' ? 'Copied' : 'Moved' })
      }
    }
    inputState.open = false
    await load()
  } catch (err) {
    showToast({ title: err?.message || 'Operation failed' })
  } finally {
    inputState.busy = false
  }
}

function newFolder() {
  openInput('new-folder', { title: 'New Folder', label: 'Folder Name', placeholder: 'Untitled Folder', confirmLabel: 'Create' })
}

function renameSelected() {
  if (selected.value.length !== 1) return
  openInput('rename', {
    title: 'Rename',
    label: 'New Name',
    initialValue: selected.value[0].name,
    confirmLabel: 'Rename',
  })
}

function copySelected() {
  if (!selected.value.length) return
  openInput('copy', {
    title: 'Copy to Folder',
    label: 'Destination Folder',
    initialValue: currentPath.value,
    confirmLabel: 'Copy',
  })
}

function moveSelected() {
  if (!selected.value.length) return
  openInput('move', {
    title: 'Move to Folder',
    label: 'Destination Folder',
    initialValue: currentPath.value,
    confirmLabel: 'Move',
  })
}

function deleteSelected() {
  if (selected.value.length) deleteDialogOpen.value = true
}

async function confirmDelete() {
  const targets = [...selected.value]
  try {
    const result = await api.deleteItems(targets)
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failed > 0) {
      showToast({ title: `${failed} item(s) could not be deleted` })
    } else {
      showToast({ title: targets.length === 1 ? `“${targets[0].name}” deleted` : `${targets.length} items deleted` })
    }
    selected.value = []
    await load()
  } catch (err) {
    showToast({ title: err?.message || 'Delete failed' })
  }
}

function upload() {
  uploadInputEl.value?.click()
}

async function uploadFiles(fileList) {
  const files = Array.from(fileList || [])
  if (!files.length) return
  uploading.value = true
  uploadProgress.value = 0
  let uploaded = 0
  try {
    for (const file of files) {
      await api.uploadFile(currentSource.value, currentPath.value, file, (percent) => {
        uploadProgress.value = Math.round(((uploaded + percent / 100) / files.length) * 100)
      })
      uploaded += 1
    }
    showToast({ title: files.length === 1 ? `Uploaded “${files[0].name}”` : `Uploaded ${files.length} files` })
    if (currentItem.value) router.push(filesRoute(currentSource.value, currentPath.value))
    else await load()
  } catch (err) {
    showToast({ title: err?.message || 'Upload failed' })
  } finally {
    uploading.value = false
    uploadProgress.value = 0
  }
}

async function handleUploadChange(event) {
  await uploadFiles(event.target.files)
  event.target.value = ''
}

async function handleDrop(event) {
  await uploadFiles(event.dataTransfer?.files)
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
        title: links.length === 1 ? 'Share link copied to clipboard' : `${links.length} share links created`,
      })
    } else {
      showToast({ title: 'Share created' })
    }
  } catch (err) {
    showToast({ title: err?.message || 'Could not create share' })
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
  newFolder,
  upload,
  copySelected,
  moveSelected,
  renameSelected,
  deleteSelected,
  downloadSelected,
  shareSelected,
  clearSelection,
  stepFile,
  goParent,
  reload: load,
})

onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  fetchAbort?.abort()
  searchAbort?.abort()
})
</script>

<template>
  <div class="files-view-root">
    <input ref="uploadInputEl" type="file" multiple style="display: none" @change="handleUploadChange" />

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
          <nav class="breadcrumbs" aria-label="Folder Path">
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

          <div class="toolbar-actions">
            <SortMenu
              :sort-key="sortKey"
              :sort-asc="sortAsc"
              :view-mode="viewMode"
              @sort="setSortFromMenu"
                  @update:view-mode="viewMode = $event"
            />
          </div>
        </div>

        <div v-if="viewMode === 'list' && displayItems.length" class="file-list-header" aria-hidden="true">
          <button type="button" class="sort-col col-name" :class="{ active: sortKey === 'name' }" @click="setSort('name')">
            <span>Name</span>
            <AppIcon v-if="sortKey === 'name'" :name="sortAsc ? 'pan-down' : 'pan-up'" :size="12" />
          </button>
          <span class="file-meta file-meta-header">
            <button type="button" class="sort-col size" :class="{ active: sortKey === 'size' }" @click="setSort('size')">
              <span>Size</span>
              <AppIcon v-if="sortKey === 'size'" :name="sortAsc ? 'pan-down' : 'pan-up'" :size="12" />
            </button>
            <button type="button" class="sort-col modified" :class="{ active: sortKey === 'modified' }" @click="setSort('modified')">
              <span>Modified</span>
              <AppIcon v-if="sortKey === 'modified'" :name="sortAsc ? 'pan-down' : 'pan-up'" :size="12" />
            </button>
          </span>
        </div>
      </div>

      <div class="file-scroll" @dragover.prevent @drop.prevent="handleDrop">
        <div v-if="loading" class="empty-pad">
          <p class="preview-caption">Loading folder…</p>
        </div>

        <div v-else-if="error" class="empty-pad">
          <StatusPage
            icon="dialog-error"
            title="Could Not Load Folder"
            :description="error?.message || 'The resource could not be loaded.'"
          >
            <button type="button" class="btn pill suggested" @click="retry">Retry</button>
          </StatusPage>
        </div>

        <div v-else-if="searchTerm && searchLoading" class="empty-pad">
          <p class="preview-caption">Searching…</p>
        </div>

        <div v-else-if="searchTerm && searchError" class="empty-pad">
          <StatusPage :icon="searchTerm.length < Number(globalVars.minSearchLength || 1) ? 'system-search' : 'dialog-error'" :title="searchTerm.length < Number(globalVars.minSearchLength || 1) ? 'Search' : 'Search Failed'" :description="searchError">
            <button type="button" class="btn pill" @click="$emit('clear-search')">Clear Search</button>
          </StatusPage>
        </div>

        <div v-else-if="searchTerm && displayItems.length === 0" class="empty-pad">
          <StatusPage icon="system-search" title="No Results" description="Try a different search term.">
            <button type="button" class="btn pill" @click="$emit('clear-search')">Clear Search</button>
          </StatusPage>
        </div>

        <div v-else-if="!searchTerm && displayItems.length === 0" class="empty-pad">
          <StatusPage icon="folder" title="This Folder Is Empty" description="Use the New Folder button to add something here.">
            <button type="button" class="btn pill suggested" @click="newFolder">
              <AppIcon name="folder-new" />
              New Folder…
            </button>
          </StatusPage>
        </div>

        <div v-else-if="viewMode === 'list'" class="file-list" role="list" aria-label="Files">
          <BoxedList>
            <div
              v-for="item in displayItems"
              :key="`${item.source}/${item.path}`"
              class="file-row"
              :class="{ selected: isSelected(item) }"
              role="listitem"
              tabindex="0"
              :aria-label="item.name"
              @click="activate(item)"
              @keydown.enter.prevent="activate(item)"
              @keydown.space.prevent="toggleSelect(item, $event)"
              @contextmenu.prevent="toggleSelect(item, $event)"
            >
              <button
                v-if="!searchTerm"
                type="button"
                class="file-select"
                role="checkbox"
                :aria-checked="isSelected(item)"
                :aria-label="isSelected(item) ? `Deselect ${item.name}` : `Select ${item.name}`"
                @click="toggleSelect(item, $event)"
              >
                <AppIcon v-if="isSelected(item)" name="check" :size="13" />
              </button>
              <span class="file-icon" :class="{ folder: item.isDir }">
                <FileIcon :item="item" :size="item.isDir ? 26 : 22" />
              </span>
              <span class="row-text">
                <span class="row-title">{{ item.name }}</span>
                <span v-if="searchTerm && item.source" class="row-subtitle">{{ item.source }}{{ item.path }}</span>
              </span>
              <span class="file-meta">
                <span class="size">{{ item.isDir ? 'Folder' : formatBytes(item.size) }}</span>
                <span class="modified">{{ formatModified(item.modified) }}</span>
              </span>
            </div>
          </BoxedList>
        </div>

        <div v-else class="file-grid" role="list" aria-label="Files">
          <div
            v-for="item in displayItems"
            :key="`${item.source}/${item.path}`"
            class="file-card"
            :class="{ selected: isSelected(item) }"
            role="listitem"
            tabindex="0"
            :aria-label="item.name"
            @click="activate(item)"
            @keydown.enter.prevent="activate(item)"
            @keydown.space.prevent="toggleSelect(item, $event)"
          >
            <span class="file-icon" :class="{ folder: item.isDir }">
              <FileIcon :item="item" :size="item.isDir ? 48 : 38" />
            </span>
            <span class="file-card-name">{{ item.name }}</span>
            <span class="file-card-meta">{{ item.isDir ? 'Folder' : formatBytes(item.size) }}</span>
          </div>
        </div>
      </div>
    </template>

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
      :heading="selected.length === 1 ? `Delete “${selected[0].name}”?` : `Delete ${selected.length} Items?`"
      body="This action cannot be undone."
      confirm-label="Delete"
      cancel-label="Cancel"
      destructive
      @confirm="confirmDelete"
    />

    <ShareDialog
      v-model:open="shareDialogOpen"
      :item-name="shareTargets.length === 1 ? shareTargets[0].name : `${shareTargets.length} items`"
      :busy="sharing"
      @submit="submitShare"
    />
  </div>
</template>
