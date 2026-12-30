<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import AlertDialog from './AlertDialog.vue'
import ContextMenu from './ContextMenu.vue'
import InputDialog from './InputDialog.vue'
import FileTreeNode from './FileTreeNode.vue'
import LoadingSpinner from './LoadingSpinner.vue'
import { deleteItems, fetchResource, renameItem, triggerDownload } from '../api/client.js'
import { showToast } from '../composables/useToasts.js'
import { appState, sourceNames } from '../store/app.js'
import { filesRoute } from '../router/index.js'

const emit = defineEmits(['navigate'])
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

const routeSegments = computed(() => {
  const raw = route.params.path
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  return list.map(safeDecode).filter((part, index, arr) => !(part === '' && index === arr.length - 1 && arr.length > 1))
})

const sources = computed(() =>
  Object.entries(appState.sources || {}).map(([name, info]) => ({
    name,
    label: info?.name || name,
  })),
)

const currentSource = computed(() => {
  if (route.name === 'files' && routeSegments.value[0]) return routeSegments.value[0]
  if (appState.currentSource && appState.sources?.[appState.currentSource]) return appState.currentSource
  return sourceNames()[0] || ''
})

const currentPath = computed(() => {
  if (route.name === 'files') {
    const rest = routeSegments.value.slice(1)
    return rest.length ? `/${rest.join('/')}` : '/'
  }
  return appState.currentPath || '/'
})

const activeSourceLabel = computed(
  () => sources.value.find((source) => source.name === currentSource.value)?.label || currentSource.value || t('general.sources'),
)

const rootNodes = ref([])
const loading = ref(false)
const error = ref('')
let rootController = null
let rootRequest = 0

function normalizePath(path) {
  let value = String(path || '/').replace(/\/+/g, '/')
  if (!value.startsWith('/')) value = `/${value}`
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function createNode(item) {
  return {
    name: item.name,
    path: normalizePath(item.path),
    type: item.type,
    isDir: Boolean(item.isDir),
    expanded: false,
    loaded: false,
    loading: false,
    error: '',
    children: [],
  }
}

async function loadRoot() {
  rootController?.abort()
  rootController = null
  const requestId = ++rootRequest
  const source = currentSource.value
  error.value = ''
  if (!source) {
    rootNodes.value = []
    loading.value = false
    return
  }
  const controller = new AbortController()
  rootController = controller
  loading.value = true
  try {
    const data = await fetchResource(source, '/', { signal: controller.signal })
    if (controller.signal.aborted || requestId !== rootRequest) return
    const items = data.items || []
    const showFiles = !appState.user?.hideFilesInTree
    rootNodes.value = items.filter((item) => showFiles || item.isDir).map(createNode)
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted || requestId !== rootRequest) return
    error.value = err?.message || t('ui.resourceCouldNotLoad')
    rootNodes.value = []
  } finally {
    if (requestId === rootRequest) {
      if (rootController === controller) rootController = null
      loading.value = false
    }
  }
}

function navigateToSource(name) {
  if (!name) return
  router.push(filesRoute(name, '/'))
  emit('navigate')
}

function goRoot() {
  if (!currentSource.value) return
  router.push(filesRoute(currentSource.value, '/'))
  emit('navigate')
}

const contextMenu = reactive({ open: false, x: 0, y: 0, node: null })
const renameState = reactive({ open: false, node: null, busy: false })
const deleteState = reactive({ open: false, node: null, busy: false })

function openNodeContext(node, event) {
  contextMenu.node = node
  contextMenu.x = event.clientX
  contextMenu.y = event.clientY
  contextMenu.open = true
}

function closeContextMenu() {
  contextMenu.open = false
  contextMenu.node = null
}

const contextSections = computed(() => {
  if (!contextMenu.node) return []
  return [[
    { action: 'open', label: t('ui.open'), icon: 'document-open' },
    { action: 'download', label: t('general.download'), icon: 'folder-download' },
  ], [
    { action: 'rename', label: t('general.rename'), icon: 'document-edit' },
    { action: 'delete', label: t('general.delete'), icon: 'trash', danger: true },
  ]]
})

function handleContextSelect(action) {
  const node = contextMenu.node
  closeContextMenu()
  if (!node) return
  if (action === 'open') {
    router.push(filesRoute(currentSource.value, node.path, !node.isDir))
    emit('navigate')
  } else if (action === 'download') {
    triggerDownload(currentSource.value, [node.path])
  } else if (action === 'rename') {
    renameState.node = node
    renameState.busy = false
    renameState.open = true
  } else if (action === 'delete') {
    deleteState.node = node
    deleteState.busy = false
    deleteState.open = true
  }
}

async function submitRename(value) {
  const node = renameState.node
  if (!node || renameState.busy) return
  const nextName = String(value || '').trim()
  if (!nextName || nextName.includes('/') || nextName.includes('\\')) {
    showToast({ title: t('prompts.renameMessageInvalid') })
    return
  }
  renameState.busy = true
  try {
    const result = await renameItem({ source: currentSource.value, path: node.path, name: node.name, isDir: node.isDir }, nextName)
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    showToast({ title: failed > 0 ? t('ui.renameFailed') : t('ui.renamed') })
    renameState.open = false
    renameState.node = null
    await loadRoot()
    emit('navigate')
  } catch (err) {
    showToast({ title: err?.message || t('ui.renameFailed') })
  } finally {
    renameState.busy = false
  }
}

async function confirmDeleteNode() {
  const node = deleteState.node
  if (!node || deleteState.busy) return
  deleteState.busy = true
  try {
    const result = await deleteItems([{ source: currentSource.value, path: node.path }])
    const failed = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failed > 0) showToast({ title: t('ui.itemsCouldNotBeDeleted', { count: failed }) })
    else showToast({ title: t('ui.deletedItem', { name: node.name }) })
    deleteState.open = false
    deleteState.node = null
    await loadRoot()
    emit('navigate')
  } catch (err) {
    showToast({ title: err?.message || t('ui.deleteFailed') })
  } finally {
    deleteState.busy = false
  }
}

watch(() => [currentSource.value, appState.sourcesLoaded, sourceNames().length], loadRoot, { immediate: true })

onBeforeUnmount(() => {
  rootRequest += 1
  rootController?.abort()
  rootController = null
})
</script>

<template>
  <div class="file-tree">
    <p v-if="!sources.length" class="sidebar-empty-note">{{ t('ui.noSourcesAvailable') }}</p>
    <template v-else>
      <div v-if="sources.length > 1" class="tree-sources" role="group" :aria-label="t('general.sources')">
        <button
          v-for="source in sources"
          :key="source.name"
          type="button"
          class="tree-source-button"
          :class="{ active: source.name === currentSource }"
          @click="navigateToSource(source.name)"
        >
          <AppIcon name="folder" :size="14" />
          <span class="tree-node-label">{{ source.label }}</span>
        </button>
      </div>

      <div class="tree-root-header">
        <button
          type="button"
          class="tree-root-button"
          :class="{ active: currentPath === '/' }"
          @click="goRoot"
        >
          <AppIcon name="folder" :size="15" />
          <span class="tree-node-label">{{ activeSourceLabel }}</span>
        </button>
      </div>

      <div v-if="loading" class="tree-status">
        <LoadingSpinner size="small" />
      </div>
      <div v-else-if="error" class="tree-status tree-error" role="alert">
        <span class="tree-error-text">{{ error }}</span>
        <button type="button" class="btn flat" @click="loadRoot">{{ t('general.retry') }}</button>
      </div>
      <div v-else-if="!rootNodes.length" class="sidebar-empty-note">{{ t('files.lonely') }}</div>
      <div v-else class="tree-list" role="tree">
        <FileTreeNode
          v-for="node in rootNodes"
          :key="node.path"
          :node="node"
          :source="currentSource"
          :current-path="currentPath"
          :depth="0"
          @navigate="emit('navigate')"
          @context="openNodeContext"
        />
      </div>
    </template>

    <ContextMenu
      :open="contextMenu.open"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :sections="contextSections"
      @close="closeContextMenu"
      @select="handleContextSelect"
    />
    <InputDialog
      v-model:open="renameState.open"
      :title="t('general.rename')"
      :label="t('ui.newName')"
      :placeholder="renameState.node?.name || ''"
      :initial-value="renameState.node?.name || ''"
      :confirm-label="t('general.rename')"
      :busy="renameState.busy"
      @submit="submitRename"
    />
    <AlertDialog
      v-model:open="deleteState.open"
      :heading="t('ui.deleteItemTitle', { name: deleteState.node?.name || '' })"
      :body="t('ui.deleteCannotUndo')"
      :confirm-label="t('general.delete')"
      :cancel-label="t('general.cancel')"
      destructive
      @confirm="confirmDeleteNode"
    />
  </div>
</template>
