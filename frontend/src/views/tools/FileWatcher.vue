<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SpinRow from '../../components/SpinRow.vue'
import StatusPage from '../../components/StatusPage.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { fileWatcher, fileWatcherSseUrl, normalizeScopePath } from '../../api/tools.js'
import { appState, sourceNames } from '../../store/app.js'
import { formatBytes, formatModified } from '../../utils/format.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const sourceOptions = computed(() =>
  sourceNames().map((name) => ({
    value: name,
    label: appState.sources?.[name]?.name || name,
  })),
)

const intervalOptions = computed(() => [
  { value: '1', label: t('tools.fileWatcher.intervalSecond') },
  { value: '2', label: t('tools.fileWatcher.intervalSeconds', { count: 2 }) },
  { value: '5', label: t('tools.fileWatcher.intervalSeconds', { count: 5 }) },
  { value: '10', label: t('tools.fileWatcher.intervalSeconds', { count: 10 }) },
  { value: '15', label: t('tools.fileWatcher.intervalSeconds', { count: 15 }) },
  { value: '30', label: t('tools.fileWatcher.intervalSeconds', { count: 30 }) },
])

const source = ref(appState.currentSource || sourceNames()[0] || '')
const path = ref('')
const lines = ref(20)
const interval = ref('5')

const watching = ref(false)
const loading = ref(false)
const error = ref('')
const contents = ref('')
const metadata = ref(null)
const lastUpdated = ref(null)
const mode = ref('')

let pollTimer = null
let eventSource = null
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

const hasRealtime = computed(() => Boolean(appState.user?.permissions?.realtime))
const outputLines = computed(() => (contents.value ? contents.value.split('\n') : []))
const modeLabel = computed(() => {
  if (mode.value === 'sse') return t('tools.fileWatcher.modeSse')
  if (mode.value === 'poll') return t('tools.fileWatcher.modePolling', { seconds: interval.value })
  return hasRealtime.value ? t('tools.fileWatcher.modeRealtimeAvailable') : t('tools.fileWatcher.modePollingFallback')
})

function cleanupConnection() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
  if (abortController) {
    abortController.abort()
    abortController = null
  }
}

function processData(data) {
  if (!data || typeof data !== 'object') return
  if (data.metadata) metadata.value = data.metadata
  if (data.isText) {
    const text = typeof data.contents === 'string'
      ? data.contents
      : (typeof data.content === 'string' ? data.content : '')
    contents.value = text
  } else {
    contents.value = ''
  }
  lastUpdated.value = new Date()
  loading.value = false
  error.value = ''
}

function stopWatch() {
  watching.value = false
  loading.value = false
  cleanupConnection()
}

function handleSseMessage(event) {
  if (!watching.value) return
  try {
    const parsed = JSON.parse(event.data)
    let data = parsed
    if (parsed && parsed.eventType === 'fileWatch' && parsed.message !== undefined) {
      data = typeof parsed.message === 'string' ? JSON.parse(parsed.message) : parsed.message
    }
    if (typeof data === 'string') {
      if (data === 'server shutting down') {
        error.value = t('tools.fileWatcher.serverShuttingDown')
        stopWatch()
      }
      return
    }
    if (data && data.status) {
      if (data.status === 'connected') {
        loading.value = false
      } else if (data.status === 'shutdown') {
        error.value = t('tools.fileWatcher.serverShuttingDown')
        stopWatch()
      } else if (data.status === 'error') {
        error.value = data.error || t('tools.fileWatcher.sseError')
        stopWatch()
      }
      return
    }
    processData(data)
  } catch {
    error.value = t('tools.fileWatcher.parseError')
    stopWatch()
  }
}

function startSseWatch() {
  mode.value = 'sse'
  loading.value = true
  const url = fileWatcherSseUrl({
    source: source.value,
    path: path.value,
    lines: lines.value,
    interval: interval.value,
  })
  const es = new EventSource(url)
  eventSource = es
  es.onmessage = handleSseMessage
  es.onerror = () => {
    if (!watching.value || eventSource !== es) return
    error.value = t('tools.fileWatcher.lostConnection')
    stopWatch()
  }
}

async function fetchOnce(signal) {
  const controller = new AbortController()
  abortController = controller
  if (signal?.aborted) controller.abort()
  try {
    const data = await fileWatcher({
      source: source.value,
      path: path.value,
      lines: lines.value,
      signal: controller.signal,
    })
    if (abortController !== controller) return
    processData(data)
  } catch (err) {
    if (err?.name === 'AbortError') return
    if (abortController !== controller) return
    error.value = err?.message || t('tools.fileWatcher.failedToWatch')
    stopWatch()
  } finally {
    if (abortController === controller) abortController = null
  }
}

async function startWatch() {
  if (watching.value) return
  if (!source.value) {
    error.value = t('ui.chooseSourceFirst')
    return
  }
  if (!String(path.value || '').trim()) {
    error.value = t('tools.fileWatcher.enterFilePath')
    return
  }
  path.value = normalizeScopePath(path.value)
  cleanupConnection()
  watching.value = true
  loading.value = true
  error.value = ''
  contents.value = ''
  metadata.value = null
  lastUpdated.value = null
  lines.value = Math.min(50, Math.max(1, Math.trunc(Number(lines.value) || 10)))

  if (hasRealtime.value) {
    startSseWatch()
  } else {
    mode.value = 'poll'
    await fetchOnce()
    if (!watching.value) return
    pollTimer = setInterval(() => {
      if (watching.value) void fetchOnce()
    }, Math.max(1, Number(interval.value) || 5) * 1000)
  }
}

function toggleWatch() {
  if (watching.value) {
    stopWatch()
    emit('toast', t('tools.fileWatcher.stoppedWatching'))
  } else {
    void startWatch()
  }
}

onBeforeUnmount(() => {
  stopWatch()
})
</script>

<template>
  <section class="prefs-group" :aria-label="t('tools.fileWatcher.optionsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('ui.options') }}</h2>
    </div>
    <BoxedList>
      <ComboRow
        v-model="source"
        :options="sourceOptions"
        :title="t('ui.source')"
        :subtitle="t('tools.fileWatcher.sourceDescription')"
      />
      <div class="field-row">
        <span class="field-label">{{ t('tools.fileWatcher.filePath') }}</span>
        <input
          v-model="path"
          class="entry"
          type="text"
          placeholder="/path/to/file.log"
          :aria-label="t('tools.fileWatcher.filePathAria')"
          autocomplete="off"
          @keyup.enter="toggleWatch" spellcheck="false" />
      </div>
      <SpinRow
        v-model="lines"
        :min="1"
        :max="50"
        :title="t('general.lines')"
        :subtitle="t('tools.fileWatcher.linesDescription')"
      />
      <ComboRow
        v-model="interval"
        :options="intervalOptions"
        :title="t('general.interval')"
        :subtitle="t('tools.fileWatcher.intervalDescription')"
      />
      <div class="row property">
        <span class="row-text"><span class="row-title">{{ t('tools.fileWatcher.watchMode') }}</span></span>
        <span class="row-subtitle">{{ modeLabel }}</span>
      </div>
    </BoxedList>
    <div class="tool-actions">
      <button
        type="button"
        class="btn"
        :class="watching ? 'destructive' : 'suggested'"
        :disabled="loading && !watching"
        @click="toggleWatch"
      >
        {{ watching ? t('tools.fileWatcher.pauseWatching') : t('tools.fileWatcher.startWatching') }}
      </button>
    </div>
  </section>

  <div v-if="error" class="tool-error" role="alert">
    <AppIcon name="dialog-warning" />
    <span>{{ error }}</span>
  </div>

  <section class="prefs-group" :aria-label="t('tools.fileWatcher.resultsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('tools.fileWatcher.output') }}</h2>
    </div>

    <div v-if="loading && !metadata && !contents" class="tool-loading">
      <LoadingSpinner size="small" />
      <span>{{ t('tools.fileWatcher.connecting') }}</span>
    </div>

    <StatusPage
      v-else-if="!metadata && !contents && !watching"
      icon="utilities-terminal"
      :title="t('tools.fileWatcher.watchAFile')"
      :description="t('tools.fileWatcher.watchAFileDescription')"
    />

    <template v-else>
      <BoxedList v-if="metadata || lastUpdated">
        <div v-if="metadata?.name" class="row property">
          <span class="row-text"><span class="row-title">{{ t('general.name') }}</span></span>
          <span class="row-subtitle">{{ metadata.name }}</span>
        </div>
        <div v-if="metadata?.type" class="row property">
          <span class="row-text"><span class="row-title">{{ t('general.type') }}</span></span>
          <span class="row-subtitle">{{ metadata.type }}</span>
        </div>
        <div v-if="metadata && metadata.size !== undefined" class="row property">
          <span class="row-text"><span class="row-title">{{ t('general.size') }}</span></span>
          <span class="row-subtitle numeric">{{ formatBytes(metadata.size) }}</span>
        </div>
        <div v-if="metadata?.modified" class="row property">
          <span class="row-text"><span class="row-title">{{ t('ui.modified') }}</span></span>
          <span class="row-subtitle">{{ formatModified(metadata.modified) }}</span>
        </div>
        <div v-if="lastUpdated" class="row property">
          <span class="row-text"><span class="row-title">{{ t('general.lastUpdate') }}</span></span>
          <span class="row-subtitle numeric">{{ lastUpdated.toLocaleTimeString() }}</span>
        </div>
      </BoxedList>

      <div v-if="contents || (metadata && !outputLines.length)" class="watcher-terminal" role="log" :aria-label="t('tools.fileWatcher.fileContentsAria')">
        <template v-if="outputLines.length">
          <div v-for="(line, index) in outputLines" :key="index" class="watcher-line">{{ line }}</div>
        </template>
        <div v-else class="watcher-empty">{{ t('tools.fileWatcher.noTextContent') }}</div>
      </div>
      <div v-else-if="watching" class="tool-loading">
        <LoadingSpinner size="small" />
        <span>{{ t('tools.fileWatcher.waitingForUpdates') }}</span>
      </div>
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

.tool-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 12px;
  opacity: var(--dim-opacity);
}

.watcher-terminal {
  padding: 12px;
  border-radius: var(--card-radius);
  background: var(--view-bg-color);
  box-shadow: var(--card-shadow);
  font-family: var(--font-mono);
  font-size: 0.85em;
  line-height: 1.5;
  max-height: 360px;
  overflow: auto;
}

.watcher-line {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.watcher-empty {
  opacity: var(--dim-opacity);
  font-family: var(--font-ui);
}
</style>
