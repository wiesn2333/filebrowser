<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import AdwDropdown from './AdwDropdown.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import SwitchRow from './SwitchRow.vue'
import DestinationPickerDialog from './DestinationPickerDialog.vue'
import { request } from '../api/client.js'
import { appState } from '../store/app.js'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  item: { type: Object, default: null },
  source: { type: String, default: '' },
  initialPath: { type: String, default: '/' },
})

const emit = defineEmits(['update:open', 'submit'])
const { t } = useI18n()
const headingId = uid('unarchive-heading')
const dialogRef = ref(null)
const state = reactive({
  destination: '/',
  encoding: '',
  candidates: [],
  suggested: '',
  loadingEncoding: false,
  encodingError: '',
  deleteAfter: false,
  busy: false,
})
const pathPickerOpen = ref(false)
let requestController = null

const isZip = computed(() => /\.zip$/i.test(String(props.item?.name || '')))
const encodingOptions = computed(() => state.candidates.map((candidate) => ({
  value: candidate.encoding,
  label: `${candidate.encoding}${candidate.encoding === state.suggested ? ` (${t('prompts.zipEncodingSuggested')})` : ''}`,
})))
const encodingReady = computed(() => {
  if (!isZip.value) return true
  if (state.loadingEncoding || state.encodingError) return false
  if (!state.candidates.length) return true
  return Boolean(state.encoding)
})
const previewNames = computed(() => state.candidates.find((candidate) => candidate.encoding === state.encoding)?.names || [])
const canSubmit = computed(() => Boolean(state.destination) && !state.busy && encodingReady.value)

function normalizePath(value) {
  let path = String(value || '/').replace(/\/+/g, '/')
  if (!path.startsWith('/')) path = `/${path}`
  if (path.length > 1) path = path.replace(/\/+$/, '')
  return path || '/'
}

async function loadEncodingPreview() {
  requestController?.abort()
  if (!props.item || !isZip.value) {
    state.candidates = []
    state.encoding = ''
    state.suggested = ''
    state.encodingError = ''
    state.loadingEncoding = false
    return
  }
  const controller = new AbortController()
  requestController = controller
  state.loadingEncoding = true
  state.encodingError = ''
  try {
    const data = await request('resources/unarchive', {
      method: 'POST',
      body: {
        fromSource: props.source,
        path: props.item.path,
        destination: normalizePath(state.destination),
        preview: true,
      },
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    state.candidates = Array.isArray(data?.candidates) ? data.candidates : []
    state.suggested = String(data?.suggested || '')
    state.encoding = state.suggested || (state.candidates.length === 1 ? state.candidates[0].encoding : '')
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) return
    state.encodingError = err?.message || t('prompts.zipEncodingError')
    state.candidates = []
    state.suggested = ''
    state.encoding = ''
  } finally {
    if (requestController === controller) {
      requestController = null
      state.loadingEncoding = false
    }
  }
}

function cancel() {
  if (state.busy) return
  emit('update:open', false)
}

function submit() {
  if (!canSubmit.value) return
  emit('submit', {
    destination: normalizePath(state.destination),
    filenameEncoding: isZip.value ? state.encoding : '',
    deleteAfter: state.deleteAfter,
  })
}

function onPathSelect(path) {
  state.destination = normalizePath(path)
  pathPickerOpen.value = false
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      state.destination = normalizePath(props.initialPath || '/')
      state.deleteAfter = Boolean(appState.user?.deleteAfterArchive)
      state.busy = false
      state.encoding = ''
      state.candidates = []
      state.suggested = ''
      dialogRef.value?.show()
      await loadEncodingPreview()
    } else {
      requestController?.abort()
      requestController = null
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" surface-class="destination-dialog-surface" @cancel="cancel">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="state.busy" @click="cancel">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('prompts.unarchive') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="!canSubmit" @click="submit">
          {{ t('ui.extract') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll unarchive-dialog-body">
      <p class="settings-muted">{{ t('prompts.unarchiveMessage') }}</p>
      <BoxedList>
        <div class="field-row">
          <span class="field-label">{{ t('prompts.unarchiveDestination') }}</span>
          <div class="sidebar-path-field">
            <input v-model="state.destination" class="entry" type="text" placeholder="/" :aria-label="t('prompts.unarchiveDestination')" autocomplete="off" spellcheck="false" />
            <button type="button" class="btn flat" :disabled="state.busy" @click="pathPickerOpen = true">
              <AppIcon name="folder" :size="14" />
              <span>{{ t('general.browse') }}</span>
            </button>
          </div>
        </div>
      </BoxedList>

      <template v-if="isZip">
        <h4 class="settings-section-title">{{ t('prompts.zipFilenameEncoding') }}</h4>
        <BoxedList>
          <div v-if="state.loadingEncoding" class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('prompts.zipEncodingLoading') }}</span></span>
          </div>
          <div v-else-if="state.encodingError" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('prompts.zipEncodingError') }}</span>
              <span class="row-subtitle">{{ state.encodingError }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="loadEncodingPreview">{{ t('prompts.zipEncodingRetry') }}</button>
            </span>
          </div>
          <template v-else-if="state.candidates.length">
            <div class="field-row">
              <span class="field-label">{{ t('prompts.zipFilenameEncoding') }}</span>
              <AdwDropdown
                v-model="state.encoding"
                :options="encodingOptions"
                :placeholder="t('prompts.zipEncodingChoose')"
                :aria-label="t('prompts.zipFilenameEncoding')"
              />
            </div>
            <div class="row">
              <span class="row-text"><span class="row-subtitle">{{ t('prompts.zipEncodingHint') }}</span></span>
            </div>
            <div v-if="previewNames.length" class="row unarchive-preview-row">
              <span class="row-text">
                <span class="row-title">{{ t('prompts.zipFilenamePreview') }}</span>
                <ul class="unarchive-filename-preview">
                  <li v-for="(name, index) in previewNames" :key="index">{{ name }}</li>
                </ul>
              </span>
            </div>
          </template>
          <div v-else class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('prompts.zipEncodingUnavailable') }}</span></span>
          </div>
        </BoxedList>
      </template>

      <BoxedList>
        <SwitchRow
          v-model="state.deleteAfter"
          :title="t('profileSettings.deleteAfterArchive')"
        />
      </BoxedList>
    </div>

    <DestinationPickerDialog
      v-model:open="pathPickerOpen"
      :source="props.source"
      :initial-path="state.destination"
      :items="[]"
      :picker-title="t('prompts.unarchiveDestination')"
      :picker-confirm-label="t('general.select')"
      @submit="onPathSelect"
    />
  </AdwDialog>
</template>
