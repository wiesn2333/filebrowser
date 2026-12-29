<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import { request } from '../../api/client.js'
import { uid } from '../../utils/id.js'
import { copyText } from './helpers.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})
const emit = defineEmits(['update:open', 'toast'])
const { t } = useI18n()

const headingId = uid('shadow-regressions-heading')
const dialogRef = ref(null)
const loading = ref(false)
const error = ref('')
const clearing = ref(false)
const clearConfirmOpen = ref(false)
const loaded = ref(false)
const entries = ref([])
const stats = ref([])
const incompatible = ref([])
let loadGeneration = 0

function formatTime(value) {
  if (!value) return '—'
  const numeric = Number(value)
  const date = Number.isFinite(numeric) && numeric > 0 && typeof value !== 'string'
    ? new Date(numeric * 1000)
    : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatMs(value) {
  const ms = Number(value) || 0
  if (!ms) return '—'
  return ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`
}

function pct(part, whole) {
  if (!whole) return '—'
  return `${Math.round((part / whole) * 100)}%`
}

function successTone(rate) {
  if (rate >= 0.95) return 'good'
  if (rate >= 0.8) return 'warn'
  return 'bad'
}

function regressionTone(rate) {
  if (rate === 0) return 'good'
  if (rate <= 0.1) return 'warn'
  return 'bad'
}

function timingTone(ratio) {
  if (ratio === null) return 'none'
  if (ratio <= 1) return 'good'
  if (ratio <= 2) return 'warn'
  return 'bad'
}

function speedText(ratio) {
  if (Math.abs(ratio - 1) < 0.005) return t('media.shadowRegressionsSameSpeed')
  if (ratio < 1) return t('media.shadowRegressionsFaster', { factor: (1 / ratio).toFixed(2) })
  return t('media.shadowRegressionsSlower', { factor: ratio.toFixed(2) })
}

function summarise(key, title, source) {
  const runs = Number(source?.runs) || 0
  const succeeded = Number(source?.succeeded) || 0
  const regressions = Number(source?.regressions) || 0
  const pairedRuns = Number(source?.pairedRuns) || 0
  const goAvgMs = Number(source?.goAvgMs) || 0
  const ffmpegAvgMs = Number(source?.ffmpegAvgMs) || 0
  const ratio = pairedRuns && ffmpegAvgMs ? goAvgMs / ffmpegAvgMs : null
  return {
    key,
    title,
    runs,
    succeeded,
    regressions,
    successPct: pct(succeeded, runs),
    regressionPct: pct(regressions, runs),
    successTone: runs ? successTone(succeeded / runs) : 'none',
    regressionTone: runs ? regressionTone(regressions / runs) : 'none',
    timingTone: timingTone(ratio),
    goAvg: formatMs(goAvgMs),
    ffAvg: formatMs(ffmpegAvgMs),
    timingRatio: ratio === null ? '—' : speedText(ratio),
  }
}

const spotlights = computed(() => {
  const list = Array.isArray(stats.value) ? stats.value : []
  if (!list.length) return []
  const total = list.reduce(
    (acc, item) => ({
      runs: acc.runs + (Number(item?.runs) || 0),
      succeeded: acc.succeeded + (Number(item?.succeeded) || 0),
      regressions: acc.regressions + (Number(item?.regressions) || 0),
      pairedRuns: acc.pairedRuns + (Number(item?.pairedRuns) || 0),
      goSum: acc.goSum + (Number(item?.goAvgMs) || 0) * (Number(item?.pairedRuns) || 0),
      ffSum: acc.ffSum + (Number(item?.ffmpegAvgMs) || 0) * (Number(item?.pairedRuns) || 0),
    }),
    { runs: 0, succeeded: 0, regressions: 0, pairedRuns: 0, goSum: 0, ffSum: 0 },
  )
  const all = {
    runs: total.runs,
    succeeded: total.succeeded,
    regressions: total.regressions,
    pairedRuns: total.pairedRuns,
    goAvgMs: total.pairedRuns ? total.goSum / total.pairedRuns : 0,
    ffmpegAvgMs: total.pairedRuns ? total.ffSum / total.pairedRuns : 0,
  }
  return [
    summarise('all', t('media.shadowRegressionsAllOperations'), all),
    ...list.map((item) => summarise(item.operation || 'unknown', item.operation || 'unknown', item)),
  ]
})

const hasData = computed(
  () => entries.value.length > 0 || stats.value.length > 0 || incompatible.value.length > 0,
)

function entryTitle(entry) {
  return entry?.label || entry?.operation || t('ui.shadowRegressionsDetails')
}

function entrySubtitle(entry) {
  const parts = []
  if (entry?.operation) parts.push(entry.operation)
  if (entry?.format) parts.push(entry.format)
  if (entry?.occurrences) parts.push(`${entry.occurrences}×`)
  if (entry?.createdAt) parts.push(formatTime(entry.createdAt))
  return parts.join(' · ')
}

function entryDetail(entry) {
  const parts = []
  if (entry?.detail) parts.push(entry.detail)
  if (entry?.codecs) parts.push(entry.codecs)
  if (entry?.goMs || entry?.ffmpegMs) {
    parts.push(t('ui.shadowRegressionsTiming', {
      go: formatMs(entry.goMs),
      ffmpeg: formatMs(entry.ffmpegMs),
    }))
  }
  return parts.join(' · ')
}

async function load() {
  const generation = ++loadGeneration
  loading.value = true
  error.value = ''
  try {
    const [entryData, statsData, incompatibleData] = await Promise.all([
      request('settings/shadow-regressions'),
      request('settings/shadow-regressions/stats'),
      request('settings/shadow-incompatible'),
    ])
    if (generation !== loadGeneration) return
    entries.value = Array.isArray(entryData) ? entryData : []
    stats.value = Array.isArray(statsData) ? statsData : []
    incompatible.value = Array.isArray(incompatibleData) ? incompatibleData : []
    loaded.value = true
  } catch (err) {
    if (generation !== loadGeneration) return
    error.value = err?.message || t('media.shadowRegressionsLoadFailed')
    emit('toast', error.value)
  } finally {
    if (generation === loadGeneration) loading.value = false
  }
}

function close() {
  emit('update:open', false)
}

async function copyAll() {
  if (!hasData.value) return
  const payload = JSON.stringify(
    { stats: stats.value, regressions: entries.value, incompatible: incompatible.value },
    null,
    2,
  )
  const ok = await copyText(payload)
  emit('toast', ok ? t('ui.shadowRegressionsCopied') : t('ui.shadowRegressionsCopyFailed'))
}

function requestClear() {
  if (clearing.value || loading.value) return
  clearConfirmOpen.value = true
}

async function clearAll() {
  if (clearing.value) return
  clearing.value = true
  const generation = ++loadGeneration
  try {
    await request('settings/shadow-regressions', { method: 'DELETE' })
    if (generation !== loadGeneration) return
    entries.value = []
    stats.value = []
    incompatible.value = []
    emit('toast', t('media.shadowRegressionsCleared'))
    await load()
  } catch (err) {
    emit('toast', err?.message || t('media.shadowRegressionsClearFailed'))
  } finally {
    clearing.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      dialogRef.value?.show()
      loaded.value = false
      entries.value = []
      stats.value = []
      incompatible.value = []
      await load()
    } else {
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
        <span :id="headingId">{{ t('media.shadowRegressionsView') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat" :disabled="loading" @click="load">
          {{ t('buttons.refresh') }}
        </button>
        <button type="button" class="btn flat" :disabled="!hasData" @click="copyAll">
          {{ t('general.copy') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p class="settings-dialog-message">{{ t('media.shadowRegressionsViewDescription') }}</p>

      <div v-if="loading && !loaded" class="row shadow-state-row">
        <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingShadowRegressions') }}</span></span>
        <span class="row-suffix"><LoadingSpinner size="small" /></span>
      </div>

      <div v-else-if="error" class="row shadow-state-row">
        <span class="row-text">
          <span class="row-title">{{ t('media.shadowRegressionsLoadFailed') }}</span>
          <span class="row-subtitle settings-error" role="alert">{{ error }}</span>
        </span>
        <span class="row-suffix">
          <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
        </span>
      </div>

      <template v-else>
        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('ui.shadowRegressionsStatistics') }}</h3>
          <div v-if="!spotlights.length" class="shadow-empty">
            {{ t('ui.noShadowStatistics') }}
          </div>
          <div v-else class="shadow-spotlights">
            <div
              v-for="card in spotlights"
              :key="card.key"
              class="shadow-spotlight"
              :class="{ 'shadow-spotlight-all': card.key === 'all' }"
            >
              <div class="shadow-spotlight-title">{{ card.title }}</div>
              <div class="shadow-metric-grid">
                <div class="shadow-metric" :class="`tone-${card.successTone}`">
                  <span class="shadow-metric-label">{{ t('media.shadowRegressionsSucceeded') }}</span>
                  <span class="shadow-metric-value">{{ card.succeeded }} / {{ card.runs }}</span>
                  <span class="shadow-metric-sub">{{ card.successPct }}</span>
                </div>
                <div class="shadow-metric" :class="`tone-${card.regressionTone}`">
                  <span class="shadow-metric-label">{{ t('media.shadowRegressionsRegressions') }}</span>
                  <span class="shadow-metric-value">{{ card.regressions }}</span>
                  <span class="shadow-metric-sub">{{ card.regressionPct }}</span>
                </div>
                <div class="shadow-metric shadow-metric-wide" :class="`tone-${card.timingTone}`">
                  <span class="shadow-metric-label">{{ t('media.shadowRegressionsAverageTime') }}</span>
                  <span class="shadow-metric-value">
                    {{ t('media.shadowRegressionsGoMedia') }} {{ card.goAvg }}
                    <span class="shadow-metric-vs">{{ t('media.shadowRegressionsVersus') }}</span>
                    {{ t('media.shadowRegressionsFfmpeg') }} {{ card.ffAvg }}
                  </span>
                  <span class="shadow-metric-sub">{{ card.timingRatio }}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('ui.shadowRegressionsEntries') }}</h3>
          <BoxedList v-if="entries.length">
            <div v-for="(entry, index) in entries" :key="`${entry.createdAt || ''}:${entry.operation || ''}:${index}`" class="row">
              <span class="row-text">
                <span class="row-title">{{ entryTitle(entry) }}</span>
                <span class="row-subtitle">{{ entrySubtitle(entry) }}</span>
                <span v-if="entryDetail(entry)" class="row-subtitle">{{ entryDetail(entry) }}</span>
              </span>
            </div>
          </BoxedList>
          <div v-else class="shadow-empty">
            {{ t('ui.shadowRegressionsNoEntries') }}
          </div>
        </section>

        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('media.shadowIncompatibleTitle') }}</h3>
          <BoxedList v-if="incompatible.length">
            <div v-for="(item, index) in incompatible" :key="`${item.path || ''}:${item.operation || ''}:${index}`" class="row">
              <span class="row-text">
                <span class="row-title settings-mono">{{ item.path || '—' }}</span>
                <span class="row-subtitle">
                  {{ item.operation || '—' }} · {{ item.format || '—' }} ·
                  {{ t('media.shadowIncompatibleSeen') }} {{ item.occurrences || 0 }}
                </span>
                <span v-if="item.createdAt" class="row-subtitle">{{ formatTime(item.createdAt) }}</span>
              </span>
            </div>
          </BoxedList>
          <div v-else class="shadow-empty">
            {{ t('media.shadowIncompatibleEmpty') }}
          </div>
        </section>

        <div class="shadow-footer-actions">
          <button
            type="button"
            class="btn destructive"
            :disabled="clearing || !hasData"
            @click="requestClear"
          >
            {{ clearing ? t('ui.clearingShadowRegressions') : t('ui.clearShadowRegressions') }}
          </button>
        </div>
      </template>
    </div>

    <AlertDialog
      :open="clearConfirmOpen"
      :heading="t('ui.clearShadowRegressionsConfirmTitle')"
      :body="t('ui.clearShadowRegressionsConfirmBody')"
      :confirm-label="t('ui.clearShadowRegressions')"
      destructive
      @update:open="clearConfirmOpen = $event"
      @confirm="clearAll"
    />
  </AdwDialog>
</template>

<style scoped>
.shadow-state-row {
  padding: 4px 0;
}

.shadow-empty {
  padding: 10px 12px;
  border-radius: var(--card-radius);
  background: var(--card-bg-color);
  color: var(--card-fg-color);
  box-shadow: var(--card-shadow);
  font-size: 0.9em;
  opacity: 0.8;
}

.shadow-spotlights {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.shadow-spotlight {
  flex: 0 0 auto;
  min-width: min(300px, 82vw);
  border: 1px solid var(--border-color);
  border-radius: var(--card-radius);
  padding: 10px 12px;
  background: var(--card-bg-color);
}

.shadow-spotlight-all {
  border-width: 2px;
}

.shadow-spotlight-title {
  font-weight: 700;
  margin-bottom: 8px;
  overflow-wrap: anywhere;
}

.shadow-metric-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.shadow-metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-radius: 6px;
  padding: 6px 8px;
  border-left: 4px solid var(--border-color);
}

.shadow-metric-wide {
  grid-column: 1 / -1;
}

.shadow-metric-label {
  font-size: 0.75em;
  opacity: 0.75;
}

.shadow-metric-value {
  font-weight: 600;
}

.shadow-metric-vs {
  font-weight: 400;
  opacity: 0.7;
  margin: 0 0.2em;
}

.shadow-metric-sub {
  font-size: 0.8em;
  opacity: 0.85;
}

.tone-good {
  border-left-color: #2e7d32;
  background: rgba(46, 125, 50, 0.12);
}

.tone-warn {
  border-left-color: #b26a00;
  background: rgba(178, 106, 0, 0.14);
}

.tone-bad {
  border-left-color: #c62828;
  background: rgba(198, 40, 40, 0.14);
}

.tone-none {
  border-left-color: var(--border-color);
}

.shadow-footer-actions {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 540px) {
  .shadow-footer-actions {
    justify-content: stretch;
  }

  .shadow-footer-actions .btn {
    width: 100%;
  }
}
</style>
