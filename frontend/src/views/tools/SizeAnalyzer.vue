<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SpinRow from '../../components/SpinRow.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import StatusPage from '../../components/StatusPage.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { baseName } from '../../api/client.js'
import { joinScopePath, normalizeScopePath, sizeAnalyzerSearch } from '../../api/tools.js'
import { appState, sourceNames } from '../../store/app.js'
import { filesRoute } from '../../router/index.js'
import { formatBytes } from '../../utils/format.js'

const MAX_RESULTS = 200
const emit = defineEmits(['toast'])
const router = useRouter()
const { t } = useI18n()

const sourceOptions = computed(() => {
  const names = sourceNames()
  return names.map((name) => ({
    value: name,
    label: appState.sources?.[name]?.name || name,
  }))
})

const source = ref(appState.currentSource || sourceNames()[0] || '')
const path = ref('/')
const minSizeMb = ref(100)
const includeFolders = ref(true)

const loading = ref(false)
const error = ref('')
const results = ref([])
const hasSearched = ref(false)
const resultSource = ref('')
const resultScope = ref('/')
let abortController = null

watch(
  sourceOptions,
  (options) => {
    if (!source.value && options.length > 0) source.value = options[0].value
    else if (source.value && options.length > 0 && !options.some((option) => option.value === source.value)) {
      source.value = appState.currentSource && options.some((option) => option.value === appState.currentSource)
        ? appState.currentSource
        : options[0].value
    }
  },
  { immediate: true },
)

const totalSize = computed(() => results.value.reduce((sum, item) => sum + (Number(item.size) || 0), 0))
const maxSize = computed(() => Math.max(1, ...results.value.map((item) => Number(item.size) || 0)))
const truncated = computed(() => results.value.length >= MAX_RESULTS)

function fullPath(item) {
  return joinScopePath(resultScope.value, item.path)
}

function barWidth(item) {
  const pct = ((Number(item.size) || 0) / maxSize.value) * 100
  return `${Math.max(2, Math.min(100, pct))}%`
}

function percentOfTotal(item) {
  if (!totalSize.value) return '0%'
  const pct = ((Number(item.size) || 0) / totalSize.value) * 100
  return `${pct < 0.1 ? pct.toFixed(2) : pct.toFixed(1).replace(/\.0$/, '')}%`
}

function openItem(item) {
  if (!resultSource.value) return
  const isDirectory = item.type === 'directory'
  router.push(filesRoute(resultSource.value, fullPath(item), !isDirectory))
}

async function run() {
  if (loading.value) return
  if (!source.value) {
    error.value = t('ui.chooseSourceFirst')
    results.value = []
    return
  }
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  loading.value = true
  error.value = ''
  const requestedSource = source.value
  const requestedScope = normalizeScopePath(path.value)
  try {
    const data = await sizeAnalyzerSearch({
      source: requestedSource,
      path: requestedScope,
      minSizeMb: minSizeMb.value,
      includeFolders: includeFolders.value,
      signal: controller.signal,
    })
    if (abortController !== controller) return
    results.value = [...data].sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))
    resultSource.value = requestedSource
    resultScope.value = requestedScope
    hasSearched.value = true
    if (results.value.length >= MAX_RESULTS) {
      emit('toast', t('fileSizeAnalyzer.showingLargest', { max: MAX_RESULTS }))
    }
  } catch (err) {
    if (err?.name === 'AbortError') return
    error.value = err?.message || t('fileSizeAnalyzer.failed')
    results.value = []
    hasSearched.value = false
  } finally {
    if (abortController === controller) {
      loading.value = false
      abortController = null
    }
  }
}

onBeforeUnmount(() => {
  abortController?.abort()
  abortController = null
})
</script>

<template>
  <section class="prefs-group" :aria-label="t('fileSizeAnalyzer.optionsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('ui.options') }}</h2>
    </div>
    <BoxedList>
      <ComboRow
        v-model="source"
        :options="sourceOptions"
        :title="t('ui.source')"
        :subtitle="t('fileSizeAnalyzer.sourceDescription')"
      />
      <div class="field-row">
        <span class="field-label">{{ t('general.path') }}</span>
        <input
          v-model="path"
          class="entry"
          type="text"
          placeholder="/"
          :aria-label="t('general.path')"
          autocomplete="off" spellcheck="false" />
      </div>
      <SpinRow
        v-model="minSizeMb"
        :min="0"
        :max="100000"
        :title="t('fileSizeAnalyzer.largerThan')"
        :subtitle="t('fileSizeAnalyzer.largerThanDescription')"
      />
      <SwitchRow
        v-model="includeFolders"
        :title="t('fileSizeAnalyzer.includeFolders')"
        :subtitle="t('fileSizeAnalyzer.includeFoldersDescription')"
      />
    </BoxedList>
    <div class="tool-actions">
      <button type="button" class="btn suggested" :disabled="loading" @click="run">
        {{ loading ? t('fileSizeAnalyzer.analyzing') : t('general.analyze') }}
      </button>
    </div>
  </section>

  <div v-if="error" class="tool-error" role="alert">
    <AppIcon name="dialog-warning" />
    <span>{{ error }}</span>
  </div>

  <section class="prefs-group" :aria-label="t('fileSizeAnalyzer.resultsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('general.results') }}</h2>
    </div>

    <div v-if="loading && !hasSearched" class="tool-loading">
      <LoadingSpinner size="small" />
      <span>{{ t('fileSizeAnalyzer.analyzingFiles') }}</span>
    </div>

    <StatusPage
      v-else-if="!hasSearched"
      icon="folder-saved-search"
      :title="t('fileSizeAnalyzer.analyzeSource')"
      :description="t('fileSizeAnalyzer.analyzeSourceDescription')"
    />

    <template v-else>
      <BoxedList>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('general.results') }}</span></span>
          <span class="row-subtitle numeric">{{ results.length }}</span>
        </div>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('fileSizeAnalyzer.totalSize') }}</span></span>
          <span class="row-subtitle numeric">{{ formatBytes(totalSize) }}</span>
        </div>
      </BoxedList>

      <div v-if="truncated" class="tool-note warning" role="status">
        <AppIcon name="dialog-warning" />
        <span>{{ t('fileSizeAnalyzer.truncatedNote', { max: MAX_RESULTS }) }}</span>
      </div>

      <StatusPage
        v-if="results.length === 0"
        icon="system-search"
        :title="t('fileSizeAnalyzer.noMatchingFiles')"
        :description="t('fileSizeAnalyzer.noMatchingFilesDescription')"
      />

      <BoxedList v-else>
        <button
          v-for="item in results"
          :key="`${item.source || resultSource}:${item.path}`"
          type="button"
          class="row action-row size-result"
          @click="openItem(item)"
        >
          <span class="row-text result-text">
            <span class="size-result-head">
              <span class="row-title result-name">{{ baseName(item.path) }}</span>
              <span class="result-meta numeric">{{ formatBytes(item.size) }} · {{ percentOfTotal(item) }}</span>
            </span>
            <span class="row-subtitle result-path">{{ fullPath(item) }}</span>
            <span class="size-bar" aria-hidden="true">
              <span class="size-bar-fill" :style="{ width: barWidth(item) }" />
            </span>
          </span>
          <span class="row-suffix"><AppIcon name="go-next" :size="14" /></span>
        </button>
      </BoxedList>
    </template>
  </section>
</template>

<style scoped>
.tool-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--card-radius);
  color: var(--error-color);
  background: color-mix(in srgb, var(--error-color) 12%, transparent);
  font-size: 0.92em;
}

.tool-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--card-radius);
  font-size: 0.88em;
  line-height: 1.4;
}

.tool-note.warning {
  color: var(--warning-color);
  background: color-mix(in srgb, var(--warning-color) 14%, transparent);
}

.tool-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 12px;
  opacity: var(--dim-opacity);
}

.size-result {
  align-items: flex-start;
}

.result-text {
  gap: 4px;
}

.size-result-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.result-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result-meta {
  flex: none;
  font-size: 0.85em;
  opacity: var(--dim-opacity);
}

.result-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.size-bar {
  display: block;
  height: 5px;
  margin-top: 3px;
  border-radius: 999px;
  background: var(--trough-color);
  overflow: hidden;
}

.size-bar-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent-bg-color);
}
</style>
