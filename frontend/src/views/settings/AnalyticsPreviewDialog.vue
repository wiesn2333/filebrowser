<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { request } from '../../api/client.js'
import { uid } from '../../utils/id.js'
import { copyText } from './helpers.js'

const PREVIEW_TIMEOUT_MS = 60000

const props = defineProps({
  open: { type: Boolean, default: false },
})
const emit = defineEmits(['update:open', 'toast'])
const { t } = useI18n()

const headingId = uid('analytics-preview-heading')
const dialogRef = ref(null)
const loading = ref(false)
const error = ref('')
const errorStatus = ref(0)
const previewText = ref('')
const previewData = ref(null)
const fetchedAt = ref('')
let activeController = null
let requestGeneration = 0

const summary = computed(() => {
  const data = previewData.value
  if (data === null || data === undefined) return ''
  if (Array.isArray(data)) {
    return t('ui.analyticsPreviewArraySummary', { count: data.length })
  }
  if (typeof data === 'object') {
    const keys = Object.keys(data)
    return t('ui.analyticsPreviewFieldSummary', { count: keys.length })
  }
  return t('ui.analyticsPreviewScalarSummary')
})

const unsupported = computed(
  () => errorStatus.value === 403 || errorStatus.value === 404 || /not supported|unsupported/i.test(error.value),
)

function close() {
  emit('update:open', false)
}

async function load() {
  const generation = ++requestGeneration
  activeController?.abort()
  activeController = new AbortController()
  const controller = activeController
  const timer = setTimeout(() => controller.abort(), PREVIEW_TIMEOUT_MS)
  loading.value = true
  error.value = ''
  errorStatus.value = 0
  try {
    const data = await request('settings/analytics/preview', { signal: controller.signal })
    if (generation !== requestGeneration) return
    previewData.value = data
    if (typeof data === 'string') {
      try {
        previewData.value = JSON.parse(data)
        previewText.value = JSON.stringify(previewData.value, null, 2)
      } catch {
        previewText.value = data
      }
    } else {
      previewText.value = JSON.stringify(data ?? null, null, 2)
    }
    fetchedAt.value = new Date().toLocaleTimeString()
  } catch (err) {
    if (generation !== requestGeneration) return
    if (err?.name === 'AbortError') {
      error.value = t('ui.analyticsPreviewTimedOut')
      errorStatus.value = 0
    } else {
      error.value = err?.message || t('settings.analyticsPreviewFailed')
      errorStatus.value = err?.status || 0
    }
    previewData.value = null
    previewText.value = ''
    emit('toast', error.value)
  } finally {
    clearTimeout(timer)
    if (generation === requestGeneration) {
      loading.value = false
      if (activeController === controller) activeController = null
    }
  }
}

async function copyPreview() {
  if (!previewText.value) return
  const ok = await copyText(previewText.value)
  emit('toast', ok ? t('ui.analyticsPreviewCopied') : t('ui.analyticsPreviewCopyFailed'))
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      dialogRef.value?.show()
      previewData.value = null
      previewText.value = ''
      fetchedAt.value = ''
      await load()
    } else {
      requestGeneration += 1
      activeController?.abort()
      activeController = null
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="close">{{ t('general.close') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('ui.analyticsPreviewTitle') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat" :disabled="loading" @click="load">
          {{ t('buttons.refresh') }}
        </button>
        <button type="button" class="btn flat" :disabled="!previewText" @click="copyPreview">
          {{ t('general.copy') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p class="settings-dialog-message">{{ t('ui.analyticsPreviewDialogDescription') }}</p>

      <div v-if="loading" class="row">
        <span class="row-text"><span class="row-subtitle">{{ t('ui.analyticsPreviewLoading') }}</span></span>
        <span class="row-suffix"><LoadingSpinner size="small" /></span>
      </div>

      <div v-else-if="error" class="row">
        <span class="row-text">
          <span class="row-title">
            {{ unsupported ? t('ui.analyticsPreviewUnsupported') : t('settings.analyticsPreviewFailed') }}
          </span>
          <span class="row-subtitle settings-error" role="alert">{{ error }}</span>
        </span>
        <span class="row-suffix">
          <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
        </span>
      </div>

      <template v-else-if="previewText">
        <div class="analytics-preview-summary">
          <span>{{ summary }}</span>
          <span v-if="fetchedAt">· {{ t('ui.analyticsPreviewFetchedAt', { time: fetchedAt }) }}</span>
        </div>
        <pre class="settings-code analytics-preview-json">{{ previewText }}</pre>
      </template>

      <div v-else class="row">
        <span class="row-text"><span class="row-subtitle">{{ t('ui.analyticsPreviewEmpty') }}</span></span>
      </div>
    </div>
  </AdwDialog>
</template>

<style scoped>
.analytics-preview-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.85em;
  opacity: 0.8;
  padding: 0 2px;
}

.analytics-preview-json {
  max-height: 55dvh;
}
</style>
