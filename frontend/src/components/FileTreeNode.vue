<script setup>
import { computed, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppIcon from './AppIcon.vue'
import FileIcon from './FileIcon.vue'
import LoadingSpinner from './LoadingSpinner.vue'
import { fetchResource } from '../api/client.js'
import { filesRoute } from '../router/index.js'
import { appState } from '../store/app.js'

defineOptions({ name: 'FileTreeNode' })

const props = defineProps({
  node: { type: Object, required: true },
  source: { type: String, required: true },
  currentPath: { type: String, default: '/' },
  depth: { type: Number, default: 0 },
})

const emit = defineEmits(['navigate', 'context'])
const { t } = useI18n()
const router = useRouter()

let controller = null
let loadRequest = 0

const isActive = computed(() => {
  const nodePath = normalizePath(props.node.path)
  const activePath = normalizePath(props.currentPath)
  if (props.node.isDir) return nodePath === activePath
  return props.node.path === activePath
})

function normalizePath(path) {
  let value = String(path || '/').replace(/\/+/g, '/')
  if (!value.startsWith('/')) value = `/${value}`
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function createChildNode(item) {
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

async function loadChildren() {
  if (!props.node.isDir || !props.source) return
  controller?.abort()
  const abortController = new AbortController()
  controller = abortController
  const requestId = ++loadRequest
  props.node.loading = true
  props.node.error = ''
  try {
    const data = await fetchResource(props.source, props.node.path, { signal: abortController.signal })
    if (abortController.signal.aborted || requestId !== loadRequest) return
    const showFiles = !appState.user?.hideFilesInTree
    props.node.children = (data.items || []).filter((item) => showFiles || item.isDir).map(createChildNode)
    props.node.loaded = true
  } catch (err) {
    if (err?.name === 'AbortError' || abortController.signal.aborted || requestId !== loadRequest) return
    props.node.error = err?.message || t('ui.resourceCouldNotLoad')
  } finally {
    if (requestId === loadRequest) {
      props.node.loading = false
      if (controller === abortController) controller = null
    }
  }
}

async function toggleExpand() {
  if (!props.node.isDir) return
  if (!props.node.expanded) {
    props.node.expanded = true
    if (!props.node.loaded && !props.node.loading) await loadChildren()
  } else {
    props.node.expanded = false
  }
}

function retryLoad() {
  loadChildren()
}

function openNode(event) {
  event?.stopPropagation?.()
  if (!props.source) return
  const path = normalizePath(props.node.path)
  router.push(filesRoute(props.source, path, !props.node.isDir))
  emit('navigate')
}

onBeforeUnmount(() => {
  loadRequest += 1
  controller?.abort()
  controller = null
})
</script>

<template>
  <div class="tree-node" role="treeitem" :aria-expanded="node.isDir ? Boolean(node.expanded) : undefined">
    <div
      class="tree-node-row"
      :class="{ active: isActive }"
      :style="{ paddingInlineStart: `${depth * 14 + 4}px` }"
      @contextmenu.prevent.stop="emit('context', node, $event)"
    >
      <button
        v-if="node.isDir"
        type="button"
        class="tree-expand-button"
        :aria-label="node.name"
        :aria-expanded="Boolean(node.expanded)"
        @click.stop="toggleExpand"
      >
        <AppIcon :name="node.expanded ? 'pan-down' : 'pan-end'" :size="12" />
      </button>
      <span v-else class="tree-expand-spacer" aria-hidden="true" />
      <button
        type="button"
        class="tree-node-button"
        @click.stop="openNode"
      >
        <span v-if="node.isDir" class="tree-node-icon is-folder">
          <AppIcon name="folder" :size="15" />
        </span>
        <span v-else class="tree-node-icon">
          <FileIcon :item="node" :size="15" />
        </span>
        <span class="tree-node-label">{{ node.name }}</span>
      </button>
    </div>

    <div v-if="node.isDir && node.expanded" class="tree-children" role="group">
      <div v-if="node.loading" class="tree-status">
        <LoadingSpinner size="small" />
      </div>
      <div v-else-if="node.error" class="tree-status tree-error" role="alert">
        <span class="tree-error-text">{{ node.error }}</span>
        <button type="button" class="btn flat" @click="retryLoad">{{ t('general.retry') }}</button>
      </div>
      <template v-else-if="node.children.length">
        <FileTreeNode
          v-for="child in node.children"
          :key="child.path"
          :node="child"
          :source="source"
          :current-path="currentPath"
          :depth="depth + 1"
          @navigate="emit('navigate')"
          @context="(child, event) => emit('context', child, $event)"
        />
      </template>
    </div>
  </div>
</template>
