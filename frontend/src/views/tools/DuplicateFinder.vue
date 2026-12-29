<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AlertDialog from '../../components/AlertDialog.vue'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SpinRow from '../../components/SpinRow.vue'
import StatusPage from '../../components/StatusPage.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { baseName, deleteItems } from '../../api/client.js'
import { duplicateFinder, joinScopePath, normalizeScopePath } from '../../api/tools.js'
import { appState, sourceNames } from '../../store/app.js'
import { formatBytes } from '../../utils/format.js'

const MAX_GROUPS = 500
const emit = defineEmits(['toast'])
const { t } = useI18n()

const sourceOptions = computed(() => {
  const names = sourceNames()
  return names.map((name) => ({
    value: name,
    label: appState.sources?.[name]?.name || name,
  }))
})

const source = ref(appState.currentSource || sourceNames()[0] || '')
const scope = ref('/')
const minSizeMb = ref(1)

const loading = ref(false)
const deleting = ref(false)
const error = ref('')
const errorStatus = ref(0)
const hasSearched = ref(false)
const groups = ref([])
const incomplete = ref(false)
const reason = ref('')
const resultSource = ref('')
const resultScope = ref('/')
const selected = ref({})
const confirmOpen = ref(false)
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

const totalWasted = computed(() =>
  groups.value.reduce((sum, group) => {
    const size = Number(group.size) || 0
    const count = Number(group.count ?? group.files?.length ?? 0) || 0
    return sum + size * Math.max(0, count - 1)
  }, 0),
)

const selectedKeys = computed(() => Object.keys(selected.value).filter((key) => selected.value[key]))
const selectedCount = computed(() => selectedKeys.value.length)

function fullPath(file) {
  return joinScopePath(resultScope.value, file.path)
}

function fileKey(file) {
  return `${resultSource.value}\u0000${fullPath(file)}`
}

function isSelected(file) {
  return Boolean(selected.value[fileKey(file)])
}

function toggleFile(file) {
  const key = fileKey(file)
  const next = { ...selected.value }
  if (next[key]) delete next[key]
  else next[key] = true
  selected.value = next
}

function clearSelection() {
  selected.value = {}
}

function allFiles() {
  const list = []
  for (const group of groups.value) {
    for (const file of group.files || []) {
      list.push({ file, key: fileKey(file) })
    }
  }
  return list
}

function toggleAll() {
  const files = allFiles()
  const allSelected = files.length > 0 && files.every(({ key }) => selected.value[key])
  if (allSelected) {
    selected.value = {}
  } else {
    const next = {}
    for (const { key } of files) next[key] = true
    selected.value = next
  }
}

function requestDelete() {
  if (!selectedCount.value || deleting.value) return
  confirmOpen.value = true
}

async function confirmDelete() {
  if (!selectedCount.value || deleting.value) return
  const keys = new Set(selectedKeys.value)
  const items = allFiles()
    .filter(({ key }) => keys.has(key))
    .map(({ file }) => ({
      source: resultSource.value,
      path: fullPath(file),
    }))
  if (!items.length) return
  deleting.value = true
  try {
    const result = await deleteItems(items)
    const failedCount = Array.isArray(result?.failed) ? result.failed.length : 0
    if (failedCount > 0) {
      emit('toast', t('ui.itemsCouldNotBeDeleted', { count: failedCount }))
    } else {
      emit('toast', items.length === 1 ? t('duplicateFinder.duplicateDeleted') : t('duplicateFinder.duplicatesDeleted', { count: items.length }))
    }
    clearSelection()
    await run(true)
  } catch (err) {
    emit('toast', err?.message || t('ui.deleteFailed'))
  } finally {
    deleting.value = false
  }
}

async function run(silent = false) {
  if (loading.value) return
  if (!source.value) {
    error.value = t('ui.chooseSourceFirst')
    errorStatus.value = 0
    groups.value = []
    hasSearched.value = false
    return
  }
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  loading.value = true
  if (!silent) error.value = ''
  errorStatus.value = 0
  const requestedSource = source.value
  const requestedScope = normalizeScopePath(scope.value)
  try {
    const result = await duplicateFinder({
      source: requestedSource,
      scope: requestedScope,
      minSizeMb: minSizeMb.value,
      signal: controller.signal,
    })
    if (abortController !== controller) return
    resultSource.value = requestedSource
    resultScope.value = requestedScope
    groups.value = result.groups
    incomplete.value = result.incomplete
    reason.value = result.reason
    hasSearched.value = true
    error.value = ''
    clearSelection()
  } catch (err) {
    if (err?.name === 'AbortError') return
    error.value = err?.message || t('duplicateFinder.failedToFind')
    errorStatus.value = err?.status || 0
    groups.value = []
    incomplete.value = false
    reason.value = ''
    hasSearched.value = false
    clearSelection()
  } finally {
    if (abortController === controller) {
      loading.value = false
      abortController = null
    }
  }
}

function groupSizeText(group) {
  const size = Number(group.size) || 0
  const count = Number(group.count ?? group.files?.length ?? 0) || 0
  return `${formatBytes(size)} × ${count} = ${formatBytes(size * count)}`
}

function wastedOf(group) {
  const size = Number(group.size) || 0
  const count = Number(group.count ?? group.files?.length ?? 0) || 0
  return size * Math.max(0, count - 1)
}

onBeforeUnmount(() => {
  abortController?.abort()
  abortController = null
})
</script>

<template>
  <section class="prefs-group" :aria-label="t('duplicateFinder.optionsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('ui.options') }}</h2>
    </div>
    <BoxedList>
      <ComboRow
        v-model="source"
        :options="sourceOptions"
        :title="t('ui.source')"
        :subtitle="t('duplicateFinder.sourceDescription')"
      />
      <div class="field-row">
        <span class="field-label">{{ t('general.path') }}</span>
        <input
          v-model="scope"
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
        :title="t('duplicateFinder.minSize')"
        :subtitle="t('duplicateFinder.minSizeHint')"
      />
    </BoxedList>
    <div class="tool-actions">
      <button type="button" class="btn suggested" :disabled="loading || deleting" @click="run()">
        {{ loading ? t('duplicateFinder.scanning') : t('duplicateFinder.findDuplicates') }}
      </button>
    </div>
  </section>

  <div v-if="error" class="tool-error" role="alert">
    <AppIcon name="dialog-warning" />
    <span>{{ error }}</span>
    <button
      v-if="errorStatus === 503"
      type="button"
      class="btn flat retry-btn"
      :disabled="loading"
      @click="run()"
    >
      {{ t('general.retry') }}
    </button>
  </div>

  <section class="prefs-group" :aria-label="t('duplicateFinder.resultsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('general.results') }}</h2>
    </div>

    <div v-if="loading && !hasSearched" class="tool-loading">
      <LoadingSpinner size="small" />
      <span>{{ t('duplicateFinder.scanningForDuplicates') }}</span>
    </div>

    <StatusPage
      v-else-if="!hasSearched && !error"
      icon="view-grid"
      :title="t('duplicateFinder.findDuplicateFiles')"
      :description="t('duplicateFinder.findDuplicateFilesDescription')"
    />

    <template v-else-if="hasSearched">
      <BoxedList>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('duplicateFinder.groupsFound') }}</span></span>
          <span class="row-subtitle numeric">{{ groups.length }}</span>
        </div>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('duplicateFinder.totalWastedSpace') }}</span></span>
          <span class="row-subtitle numeric">{{ formatBytes(totalWasted) }}</span>
        </div>
      </BoxedList>

      <div v-if="incomplete" class="tool-note warning" role="status">
        <AppIcon name="dialog-warning" />
        <span>
          <strong>{{ t('duplicateFinder.incompleteTitle') }}</strong>
          {{ reason || t('duplicateFinder.incompleteFallback') }}
        </span>
      </div>
      <div v-else-if="groups.length >= MAX_GROUPS" class="tool-note warning" role="status">
        <AppIcon name="dialog-warning" />
        <span>{{ t('duplicateFinder.showingFirstGroups', { max: MAX_GROUPS }) }}</span>
      </div>

      <StatusPage
        v-if="groups.length === 0"
        icon="circle-check"
        :title="t('duplicateFinder.noDuplicatesFound')"
        :description="t('duplicateFinder.noDuplicatesFoundDescription')"
      />

      <template v-else>
        <BoxedList>
          <div class="row duplicate-toolbar">
            <span class="row-text">
              <span class="row-title">{{ t('duplicateFinder.selectedFiles') }}</span>
              <span class="row-subtitle">{{ t('duplicateFinder.selectedOf', { selected: selectedCount, total: allFiles().length }) }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" :disabled="deleting" @click="toggleAll">
                {{ selectedCount === allFiles().length ? t('ui.clear') : t('buttons.selectAll') }}
              </button>
              <button
                type="button"
                class="btn destructive"
                :disabled="selectedCount === 0 || deleting"
                @click="requestDelete"
              >
                {{ deleting ? t('duplicateFinder.deleting') : t('duplicateFinder.deleteSelected', { count: selectedCount }) }}
              </button>
            </span>
          </div>
        </BoxedList>

        <div class="duplicate-groups">
          <div v-for="(group, groupIndex) in groups" :key="groupIndex" class="duplicate-group">
            <div class="duplicate-group-header">
              <span class="duplicate-group-title">{{ t('duplicateFinder.groupNumber', { number: groupIndex + 1 }) }}</span>
              <span class="duplicate-group-size numeric">{{ groupSizeText(group) }}</span>
              <span class="duplicate-group-wasted numeric">{{ t('duplicateFinder.wastedLabel', { size: formatBytes(wastedOf(group)) }) }}</span>
            </div>
            <BoxedList>
              <div
                v-for="file in group.files"
                :key="`${file.source || resultSource}:${file.path}`"
                class="row duplicate-file-row"
              >
                <button
                  type="button"
                  class="file-select"
                  role="checkbox"
                  :aria-checked="isSelected(file)"
                  :aria-label="isSelected(file) ? t('ui.deselectItem', { name: baseName(file.path) }) : t('ui.selectItem', { name: baseName(file.path) })"
                  @click="toggleFile(file)"
                >
                  <AppIcon v-if="isSelected(file)" name="check" :size="13" />
                </button>
                <span class="row-text">
                  <span class="row-title">{{ baseName(file.path) }}</span>
                  <span class="row-subtitle">{{ fullPath(file) }}</span>
                </span>
                <span class="row-suffix numeric file-meta">{{ formatBytes(file.size) }}</span>
              </div>
            </BoxedList>
          </div>
        </div>
      </template>
    </template>
  </section>

  <AlertDialog
    v-model:open="confirmOpen"
    :heading="selectedCount === 1 ? t('duplicateFinder.deleteConfirmSingle') : t('duplicateFinder.deleteConfirmMultiple', { count: selectedCount })"
    :body="t('ui.deleteCannotUndo')"
    :confirm-label="t('general.delete')"
    :cancel-label="t('general.cancel')"
    destructive
    @confirm="confirmDelete"
  />
</template>

<style scoped>
.tool-error {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--card-radius);
  color: var(--error-color);
  background: color-mix(in srgb, var(--error-color) 12%, transparent);
  font-size: 0.92em;
}

.retry-btn {
  margin-left: auto;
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

.duplicate-toolbar .row-suffix {
  flex-wrap: wrap;
  justify-content: flex-end;
}

.duplicate-groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.duplicate-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.duplicate-group-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
  padding: 0 12px;
  font-size: 0.86em;
}

.duplicate-group-title {
  font-weight: 700;
}

.duplicate-group-size,
.duplicate-group-wasted {
  opacity: var(--dim-opacity);
}

.duplicate-group-wasted {
  color: var(--error-color);
  opacity: 1;
  font-weight: 600;
}

.duplicate-file-row {
  min-height: 46px;
  gap: 8px;
  padding: 2px 10px;
}

.duplicate-file-row .row-text {
  padding: 4px 0;
}

.duplicate-file-row .row-subtitle {
  overflow-wrap: anywhere;
}

.file-meta {
  font-size: 0.84em;
  opacity: var(--dim-opacity);
}
</style>
