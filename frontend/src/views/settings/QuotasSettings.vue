<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import AppIcon from '../../components/AppIcon.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { appState, loadSources } from '../../store/app.js'
import {
  createFolderQuota,
  deleteFolderQuota,
  listFolderQuotas,
  updateFolderQuota,
} from '../../api/admin.js'
import { formatBytes } from '../../utils/format.js'
import { uid } from '../../utils/id.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const selectedSource = ref('')
const quotas = ref([])
const loading = ref(false)
const error = ref('')
const dialogOpen = ref(false)
const dialogRef = ref(null)
const headingId = uid('quota-edit-heading')
const editing = ref(null)
const saving = ref(false)
const formError = ref('')
const deleteOpen = ref(false)
const deleteTarget = ref(null)
let sourceSelectionReady = false

const form = reactive({
  path: '/',
  username: '',
  limitMB: 1024,
  meter: 'index_scope',
})

const sources = computed(() => Object.keys(appState.sources || {}))
const sourceOptions = computed(() =>
  sources.value.map((name) => ({
    value: name,
    label: appState.sources?.[name]?.name || name,
  })),
)
const isEdit = computed(() => Boolean(editing.value))

const quotaRows = computed(() =>
  (Array.isArray(quotas.value) ? quotas.value : []).map((q, index) => ({
    raw: q,
    key: q.id || `${q.source || selectedSource.value}:${q.path || '/'}:${q.username || ''}:${index}`,
    path: q.path || '/',
    username: q.username || '',
    limitBytes: Number(q.limitBytes) || 0,
    usedBytes: Number(q.usedBytes) || 0,
    reservedBytes: Number(q.reservedBytes) || 0,
    meter: q.meter || q.configuredMeter || q.effectiveMeter || 'index_scope',
    measurementStatus: q.measurementStatus || '',
  })),
)

const meterOptions = computed(() => {
  const options = [
    { value: 'index_scope', label: t('quotas.meterIndexScope') },
    { value: 'accounted', label: t('quotas.meterAccounted') },
  ]
  if (form.meter && !options.some((option) => option.value === form.meter)) {
    options.push({ value: form.meter, label: meterLabel(form.meter) })
  }
  return options
})

const deleteBody = computed(() => {
  const target = deleteTarget.value
  if (!target) return ''
  return t('ui.deleteQuotaBody', {
    path: target.path || '/',
    user: target.username || t('general.allUsers'),
  })
})

function meterLabel(meter) {
  if (meter === 'accounted') return t('quotas.meterAccounted')
  if (meter === 'index_scope' || meter === 'index_size') return t('quotas.meterIndexScope')
  return meter || t('quotas.meterIndexScope')
}

function rowUserLabel(row) {
  return row.username || t('general.allUsers')
}

function rowStatus(row) {
  if (row.limitBytes > 0 && row.usedBytes + row.reservedBytes > row.limitBytes) {
    return { label: t('ui.quotaStatusExceeded'), className: 'settings-badge-deny' }
  }
  if (row.measurementStatus === 'accounted_fallback') {
    return { label: t('ui.quotaStatusFallback'), className: '' }
  }
  return { label: t('ui.quotaStatusOk'), className: 'settings-badge-allow' }
}

function rowLimitLabel(row) {
  return row.limitBytes > 0 ? formatBytes(row.limitBytes) : t('ui.quotaUnlimited')
}

function rowSubtitle(row) {
  const usage = t('ui.quotaUsageSummary', {
    used: formatBytes(row.usedBytes),
    reserved: formatBytes(row.reservedBytes),
    limit: rowLimitLabel(row),
  })
  return [rowUserLabel(row), meterLabel(row.meter), usage].join(' · ')
}

async function loadQuotas() {
  if (!selectedSource.value) {
    quotas.value = []
    return
  }
  loading.value = true
  error.value = ''
  try {
    const data = await listFolderQuotas(selectedSource.value)
    quotas.value = Array.isArray(data) ? data : []
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadQuotas')
    emit('toast', error.value)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  if (!selectedSource.value) return
  editing.value = null
  form.path = '/'
  form.username = ''
  form.limitMB = 1024
  form.meter = 'index_scope'
  formError.value = ''
  saving.value = false
  dialogOpen.value = true
}

function openEdit(row) {
  editing.value = row.raw
  form.path = row.path
  form.username = row.username
  form.limitMB = row.limitBytes > 0 ? Math.round((row.limitBytes / (1024 * 1024)) * 100) / 100 : 0
  form.meter = row.meter || 'index_scope'
  formError.value = ''
  saving.value = false
  dialogOpen.value = true
}

function openDelete(row) {
  deleteTarget.value = row.raw
  deleteOpen.value = true
}

function closeDialog() {
  if (saving.value) return
  dialogOpen.value = false
}

async function save() {
  if (saving.value) return
  const source = selectedSource.value
  const path = String(form.path || '').trim()
  if (!path) {
    formError.value = t('ui.pathRequired')
    emit('toast', formError.value)
    return
  }
  const limitMB = Number(form.limitMB)
  if (!Number.isFinite(limitMB) || limitMB < 0) {
    formError.value = t('ui.quotaLimitInvalid')
    emit('toast', formError.value)
    return
  }
  const limitBytes = Math.round(limitMB * 1024 * 1024)
  const username = String(form.username || '').trim()
  const meter = form.meter || 'index_scope'
  saving.value = true
  formError.value = ''
  try {
    if (editing.value) {
      const original = editing.value
      const originalSource = original.source || original.sourceName || source
      const originalPath = original.path || '/'
      const originalUsername = original.username || ''
      await updateFolderQuota(
        originalSource,
        { username: originalUsername },
        {
          source: originalSource,
          path: originalPath,
          username,
          limitBytes,
          meter,
        },
      )
      emit('toast', t('ui.quotaUpdated'))
    } else {
      await createFolderQuota({
        source,
        path,
        username,
        limitBytes,
        meter,
      })
      emit('toast', t('ui.quotaCreated'))
    }
    dialogOpen.value = false
    await loadQuotas()
  } catch (err) {
    formError.value = err?.message || t('ui.failedToSaveQuota')
    emit('toast', formError.value)
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  deleteOpen.value = false
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  try {
    await deleteFolderQuota(target.source || selectedSource.value, target.path || '/', target.username || '')
    emit('toast', t('ui.quotaDeleted'))
    await loadQuotas()
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToDeleteQuota'))
  }
}

watch(
  () => dialogOpen.value,
  async (isOpen) => {
    await nextTick()
    if (isOpen) dialogRef.value?.show()
    else dialogRef.value?.close()
  },
  { immediate: true },
)

watch(selectedSource, () => {
  if (sourceSelectionReady) loadQuotas()
})

onMounted(async () => {
  if (!Object.keys(appState.sources || {}).length) await loadSources()
  const names = Object.keys(appState.sources || {})
  selectedSource.value = names.includes(appState.currentSource) ? appState.currentSource : names[0] || ''
  await nextTick()
  sourceSelectionReady = true
  await loadQuotas()
})
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: t('ui.folderQuotas') })"
  >
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="quotas-source-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="quotas-source-title" class="heading prefs-group-title">{{ t('general.source') }}</h2>
          </div>
          <button
            type="button"
            class="btn flat"
            :disabled="!selectedSource || loading"
            @click="loadQuotas"
          >
            <AppIcon name="undo" :size="14" />
            <span>{{ t('buttons.refresh') }}</span>
          </button>
        </div>
        <BoxedList v-if="sourceOptions.length">
          <ComboRow
            v-model="selectedSource"
            :options="sourceOptions"
            :title="t('general.source')"
            :subtitle="t('ui.quotaSourceDescription')"
          />
        </BoxedList>
        <BoxedList v-else>
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.noSourcesConfigured') }}</span></span>
          </div>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="quotas-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="quotas-title" class="heading prefs-group-title">{{ t('ui.folderQuotas') }}</h2>
            <p class="prefs-group-desc">{{ t('ui.folderQuotasDescription') }}</p>
          </div>
          <button type="button" class="btn suggested" :disabled="!selectedSource" @click="openCreate">
            <AppIcon name="add" :size="14" />
            <span>{{ t('ui.newQuota') }}</span>
          </button>
        </div>

        <BoxedList v-if="!selectedSource">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.chooseSourceFirst') }}</span></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingQuotas') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadQuotas') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="loadQuotas">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="!quotaRows.length">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.noQuotas') }}</span>
              <span class="row-subtitle">{{ t('ui.noQuotasDescription') }}</span>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-for="row in quotaRows" :key="row.key" class="row">
            <span class="file-icon">
              <AppIcon name="folder" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">
                {{ row.path }}
                <span class="settings-badge" :class="rowStatus(row).className">{{ rowStatus(row).label }}</span>
              </span>
              <span class="row-subtitle">{{ rowSubtitle(row) }}</span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="openEdit(row)">
                {{ t('general.edit') }}
              </button>
              <button type="button" class="btn flat destructive settings-btn-compact" @click="openDelete(row)">
                {{ t('general.delete') }}
              </button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>

    <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="closeDialog">
      <HeaderBar>
        <template #start>
          <button type="button" class="btn flat" :disabled="saving" @click="closeDialog">
            {{ t('general.cancel') }}
          </button>
        </template>
        <template #title>
          <span :id="headingId">{{ isEdit ? t('ui.editQuota') : t('ui.newQuota') }}</span>
        </template>
        <template #end>
          <button type="button" class="btn flat suggested" :disabled="saving" @click="save">
            {{ saving ? t('ui.saving') : t('general.save') }}
          </button>
        </template>
      </HeaderBar>
      <div class="settings-dialog-scroll">
        <p v-if="formError" class="settings-error" role="alert">{{ formError }}</p>
        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ isEdit ? t('ui.editQuota') : t('ui.newQuota') }}</h3>
          <BoxedList>
            <label class="field-row">
              <span class="field-label">{{ t('general.path') }}</span>
              <input
                v-model="form.path"
                class="entry"
                type="text"
                placeholder="/"
                :disabled="isEdit" spellcheck="false" />
            </label>
            <label class="field-row">
              <span class="field-label">{{ t('general.username') }}</span>
              <input
                v-model="form.username"
                class="entry"
                type="text"
                :placeholder="t('general.allUsers')" spellcheck="false" />
              <span class="row-subtitle">{{ t('ui.quotaUsernameDescription') }}</span>
            </label>
            <label class="field-row">
              <span class="field-label">{{ t('ui.quotaLimitMb') }}</span>
              <input
                v-model.number="form.limitMB"
                class="entry settings-number-entry"
                type="number"
                min="0"
                step="any" spellcheck="false" />
              <span class="row-subtitle">{{ t('ui.quotaLimitMbDescription') }}</span>
            </label>
            <label class="field-row">
              <span class="field-label">{{ t('ui.quotaMeter') }}</span>
              <select v-model="form.meter" class="entry">
                <option v-for="option in meterOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
              <span class="row-subtitle">
                {{ form.meter === 'accounted' ? t('quotas.meterAccountedHint') : t('quotas.meterIndexHint') }}
              </span>
            </label>
          </BoxedList>
        </section>
      </div>
    </AdwDialog>

    <AlertDialog
      v-model:open="deleteOpen"
      :heading="t('ui.deleteQuotaTitle')"
      :body="deleteBody"
      :confirm-label="t('general.delete')"
      destructive
      @confirm="confirmDelete"
    />
  </div>
</template>
