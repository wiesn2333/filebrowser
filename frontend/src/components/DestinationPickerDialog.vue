<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import LoadingSpinner from './LoadingSpinner.vue'
import FileIcon from './FileIcon.vue'
import { fetchResource, joinPath } from '../api/client.js'
import { appState } from '../store/app.js'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  mode: { type: String, default: 'copy' },
  source: { type: String, default: '' },
  initialPath: { type: String, default: '/' },
  items: { type: Array, default: () => [] },
  pickerTitle: { type: String, default: '' },
  pickerConfirmLabel: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'submit'])
const { t } = useI18n()
const headingId = uid('destination-heading')
const dialogRef = ref(null)

const currentPath = ref('/')
const folders = ref([])
const loading = ref(false)
const error = ref('')
let requestSeq = 0
let controller = null

const isCopy = computed(() => props.mode === 'copy')
const title = computed(() => props.pickerTitle || (isCopy.value ? t('ui.copyToFolder') : t('ui.moveToFolder')))
const confirmLabel = computed(() => props.pickerConfirmLabel || (isCopy.value ? t('general.copy') : t('general.move')))
const sourceLabel = computed(() => appState.sources?.[props.source]?.name || props.source || '/')
const normalizedPath = computed(() => normalizePath(currentPath.value))
const breadcrumbs = computed(() => {
  const crumbs = [{ name: sourceLabel.value, path: '/' }]
  let acc = ''
  for (const part of normalizedPath.value.split('/').filter(Boolean)) {
    acc += `/${part}`
    crumbs.push({ name: part, path: acc })
  }
  return crumbs
})

function normalizePath(path) {
  let value = String(path || '/').replace(/\/+/g, '/')
  if (!value.startsWith('/')) value = `/${value}`
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

const blockedMessage = computed(() => {
  const dest = normalizedPath.value
  if (!isCopy.value) {
    const allSameParent = props.items.length > 0 && props.items.every((item) => normalizePath(itemParent(item)) === dest)
    if (allSameParent) return t('files.sameFolder')
  }
  for (const item of props.items) {
    if (!item?.isDir) continue
    const itemPath = normalizePath(item.path)
    if (item.source && props.source && item.source !== props.source) continue
    if (dest === itemPath || dest.startsWith(`${itemPath === '/' ? '' : itemPath}/`)) {
      return isCopy.value ? t('ui.copyToFolder') : t('ui.moveToFolder')
    }
  }
  return ''
})

function itemParent(item) {
  const path = normalizePath(item.path)
  const idx = path.lastIndexOf('/')
  return idx <= 0 ? '/' : path.slice(0, idx)
}

async function load(path) {
  const target = normalizePath(path)
  requestSeq += 1
  const seq = requestSeq
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  error.value = ''
  try {
    const resource = await fetchResource(props.source, target, { signal: controller.signal })
    if (seq !== requestSeq) return
    currentPath.value = normalizePath(resource.path || target)
    folders.value = (resource.items || [])
      .filter((item) => item.isDir)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
  } catch (err) {
    if (seq !== requestSeq || err?.name === 'AbortError') return
    error.value = err?.message || t('ui.resourceCouldNotLoad')
    folders.value = []
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function openFolder(folder) {
  if (loading.value) return
  load(joinPath(currentPath.value, folder.name))
}

function goUp() {
  if (normalizedPath.value === '/') return
  const parent = normalizedPath.value.slice(0, normalizedPath.value.lastIndexOf('/'))
  load(parent || '/')
}

function cancel() {
  emit('update:open', false)
}

function submit() {
  if (loading.value || blockedMessage.value) return
  emit('submit', normalizedPath.value)
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      currentPath.value = normalizePath(props.initialPath)
      folders.value = []
      error.value = ''
      dialogRef.value?.show()
      load(currentPath.value)
    } else {
      requestSeq += 1
      controller?.abort()
      controller = null
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  requestSeq += 1
  controller?.abort()
})
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" surface-class="destination-dialog-surface" @cancel="cancel">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="cancel">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ title }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="loading || Boolean(blockedMessage)" @click="submit">
          {{ confirmLabel }}
        </button>
      </template>
    </HeaderBar>

    <div class="destination-dialog-body">
      <div class="destination-nav">
        <button
          type="button"
          class="icon-button small"
          :aria-label="t('buttons.openParentFolder')"
          :disabled="normalizedPath === '/' || loading"
          @click="goUp"
        >
          <AppIcon name="go-previous" :size="16" />
        </button>
        <nav class="destination-breadcrumbs" :aria-label="t('ui.folderPath')">
          <template v-for="(crumb, index) in breadcrumbs" :key="crumb.path">
            <AppIcon v-if="index > 0" name="pan-end" :size="12" />
            <button
              type="button"
              class="destination-crumb"
              :class="{ active: index === breadcrumbs.length - 1 }"
              :aria-current="index === breadcrumbs.length - 1 ? 'page' : undefined"
              @click="load(crumb.path)"
            >
              {{ crumb.name }}
            </button>
          </template>
        </nav>
      </div>

      <div class="destination-list">
        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingFolder') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadFolder') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn pill suggested" @click="load(currentPath)">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="folders.length">
          <button
            v-for="folder in folders"
            :key="folder.path || folder.name"
            type="button"
            class="row destination-folder-row"
            @click="openFolder(folder)"
          >
            <span class="destination-folder-icon">
              <FileIcon :item="{ name: folder.name, path: folder.path, type: 'directory', isDir: true }" :size="22" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ folder.name }}</span>
            </span>
            <span class="row-suffix">
              <AppIcon name="pan-end" :size="14" />
            </span>
          </button>
        </BoxedList>

        <BoxedList v-else>
          <div class="row">
            <span class="row-text">
              <span class="row-subtitle">{{ t('ui.folderEmptyTitle') }}</span>
            </span>
          </div>
        </BoxedList>
      </div>

      <p v-if="blockedMessage" class="settings-error" role="alert">{{ blockedMessage }}</p>
      <p class="destination-current">
        <span class="destination-current-label">{{ t('prompts.destinationPath') }}</span>
        <span class="destination-current-path">{{ normalizedPath }}</span>
      </p>
    </div>
  </AdwDialog>
</template>
