<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import FileIcon from '../components/FileIcon.vue'
import HeaderBar from '../components/HeaderBar.vue'
import InputDialog from '../components/InputDialog.vue'
import StatusPage from '../components/StatusPage.vue'
import ToolbarView from '../components/ToolbarView.vue'
import PreviewView from './PreviewView.vue'
import * as publicShare from '../api/publicShare.js'
import { formatBytes, formatModified } from '../utils/format.js'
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
let fetchAbort = null

const title = computed(() => shareInfo.value?.title || hash.value || t('ui.sharedFiles'))
const sourceName = computed(() => shareInfo.value?.sourceName || shareInfo.value?.source || t('ui.shared'))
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
    if (err?.status === 401 || err?.status === 403) {
      wrongPassword.value = Boolean(password.value)
      passwordDialogOpen.value = true
      return
    }
    error.value = err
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
  if (currentItem.value) publicShare.triggerPublicDownload(hash.value, [currentItem.value.path])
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

onBeforeUnmount(() => fetchAbort?.abort())
</script>

<template>
  <div class="public-share-shell">
    <ToolbarView>
      <template #top>
        <HeaderBar>
          <template #start>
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

        <div v-else class="files-view-root">
          <div class="files-header">
            <div class="files-toolbar">
              <nav class="breadcrumbs" :aria-label="t('ui.folderPath')">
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
            </div>
            <div v-if="items.length" class="file-list-header" aria-hidden="true">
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
            <div v-else-if="items.length === 0" class="empty-pad">
              <StatusPage icon="folder" :title="t('ui.folderEmptyTitle')" />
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
                >
                  <span class="file-icon" :class="{ folder: item.isDir }">
                    <FileIcon :item="item" :size="item.isDir ? 26 : 22" />
                  </span>
                  <span class="row-text"><span class="row-title">{{ item.name }}</span></span>
                  <span class="file-meta">
                    <span class="size">{{ item.isDir ? t('general.folder') : formatBytes(item.size) }}</span>
                    <span class="modified">{{ formatModified(item.modified) }}</span>
                  </span>
                </div>
              </BoxedList>
            </div>
          </div>
        </div>
      </main>
    </ToolbarView>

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
  </div>
</template>
