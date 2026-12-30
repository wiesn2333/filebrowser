<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import AdwDropdown from '../../components/AdwDropdown.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import ShareEditDialog from './ShareEditDialog.vue'
import ShareDefaultsDialog from './ShareDefaultsDialog.vue'
import { appState, loadSources } from '../../store/app.js'
import { shareUrl } from '../../api/client.js'
import { deleteShare, listShares } from '../../api/admin.js'
import { copyText, formatExpiry } from './helpers.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const shares = ref([])
const loading = ref(false)
const error = ref('')
const search = ref('')
const typeFilter = ref('all')
const editOpen = ref(false)
const editingShare = ref(null)
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const shareDefaultsOpen = ref(false)

const isAdmin = computed(() => Boolean(appState.user?.permissions?.admin))
const shareTypeFilterOptions = computed(() => [
  { value: 'all', label: t('ui.allTypes') },
  { value: 'normal', label: t('general.normal') },
  { value: 'upload', label: t('share.uploadShare') },
])

const sources = computed(() =>
  Object.entries(appState.sources || {}).map(([name, info]) => ({
    name,
    label: info?.name || name,
  })),
)

const filteredShares = computed(() => {
  const query = search.value.trim().toLowerCase()
  return shares.value.filter((share) => {
    if (typeFilter.value !== 'all' && (share.shareType || 'normal') !== typeFilter.value) {
      return false
    }
    if (!query) return true
    return [share.title, share.description, share.path, share.hash, share.username]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query))
  })
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await listShares()
    shares.value = Array.isArray(data) ? data : []
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadShares')
    emit('toast', error.value)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingShare.value = null
  editOpen.value = true
}

function openEdit(share) {
  editingShare.value = share
  editOpen.value = true
}

function linkFor(share) {
  return share.shareURL || shareUrl(share.hash)
}

async function copyLink(share) {
  const ok = await copyText(linkFor(share))
  emit('toast', ok ? t('ui.shareLinkCopied') : t('ui.couldNotCopyShareLink'))
}

function openDelete(share) {
  deleteTarget.value = share
  deleteOpen.value = true
}

async function confirmDelete() {
  deleteOpen.value = false
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  try {
    await deleteShare(target.hash)
    emit('toast', t('settings.shareDeleted'))
    await load()
  } catch (err) {
    emit('toast', err?.message || t('share.deleteFailed'))
  }
}

function shareSubtitle(share) {
  const parts = [share.path || '/']
  if (share.username) parts.push(t('ui.shareByUser', { username: share.username }))
  parts.push(share.shareType === 'upload' ? t('share.uploadShare') : t('general.normal'))
  parts.push(formatExpiry(share.expire))
  if (share.downloadsLimit > 0) {
    parts.push(t('ui.shareDownloadsLimit', { downloads: share.downloads || 0, limit: share.downloadsLimit }))
  } else {
    parts.push(t('ui.shareDownloads', { downloads: share.downloads || 0 }))
  }
  return parts.join(' · ')
}

onMounted(async () => {
  if (!Object.keys(appState.sources || {}).length) await loadSources()
  await load()
})
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: t('ui.shares') })"
  >
    <div class="prefs-clamp">
      <section v-if="isAdmin" class="prefs-group" aria-labelledby="share-admin-title">
        <div class="prefs-group-header">
          <h2 id="share-admin-title" class="heading prefs-group-title">{{ t('ui.administration') }}</h2>
        </div>
        <BoxedList>
          <button type="button" class="row action-row" @click="shareDefaultsOpen = true">
            <span class="file-icon">
              <AppIcon name="preferences" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('share.shareDefaults') }}</span>
              <span class="row-subtitle">{{ t('share.shareDefaultsDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="shares-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="shares-title" class="heading prefs-group-title">{{ t('ui.shares') }}</h2>
            <p class="prefs-group-desc">{{ t('ui.sharesDescription') }}</p>
          </div>
          <button type="button" class="btn suggested" @click="openCreate">
            <AppIcon name="add" :size="14" />
            <span>{{ t('ui.newShare') }}</span>
          </button>
        </div>

        <BoxedList>
          <div class="row settings-filter-row">
            <input
              v-model="search"
              class="entry"
              type="search"
              :placeholder="t('ui.filterSharesPlaceholder')"
              :aria-label="t('ui.filterShares')" spellcheck="false" />
            <AdwDropdown
              v-model="typeFilter"
              class="settings-type-filter"
              :options="shareTypeFilterOptions"
              :aria-label="t('ui.filterByShareType')"
            />
          </div>
        </BoxedList>

        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingShares') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadShares') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="!filteredShares.length">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ shares.length ? t('ui.noMatchingShares') : t('ui.noShares') }}</span>
              <span class="row-subtitle">
                {{ shares.length ? t('ui.noMatchingSharesDescription') : t('ui.noSharesDescription') }}
              </span>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-for="share in filteredShares" :key="share.hash" class="row">
            <span class="file-icon">
              <AppIcon name="folder" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">
                {{ share.title || share.path || share.hash }}
                <span v-if="share.hasPassword" class="settings-badge">{{ t('general.password') }}</span>
                <span v-if="share.disabled" class="settings-badge settings-badge-deny">{{ t('general.disabled') }}</span>
                <span v-if="!share.pathExists" class="settings-badge settings-badge-deny">{{ t('ui.missingPath') }}</span>
              </span>
              <span class="row-subtitle">{{ shareSubtitle(share) }}</span>
              <span class="row-subtitle settings-mono">{{ share.hash }}</span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="copyLink(share)">{{ t('ui.copyLink') }}</button>
              <button type="button" class="btn flat settings-btn-compact" @click="openEdit(share)">{{ t('general.edit') }}</button>
              <button type="button" class="btn flat destructive settings-btn-compact" @click="openDelete(share)">{{ t('general.delete') }}</button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>

    <ShareEditDialog
      v-model:open="editOpen"
      :share="editingShare"
      :sources="sources"
      @saved="load"
      @toast="emit('toast', $event)"
    />

    <ShareDefaultsDialog
      v-model:open="shareDefaultsOpen"
      @toast="emit('toast', $event)"
    />

    <AlertDialog
      :open="deleteOpen"
      :heading="t('ui.deleteShare')"
      :body="deleteTarget ? t('prompts.deleteMessageShare', { path: deleteTarget.path || deleteTarget.hash }) : ''"
      :confirm-label="t('general.delete')"
      destructive
      @update:open="deleteOpen = $event"
      @confirm="confirmDelete"
    />
  </div>
</template>
