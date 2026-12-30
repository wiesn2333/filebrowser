<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import CheckButton from '../../components/CheckButton.vue'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SpinRow from '../../components/SpinRow.vue'
import StatusPage from '../../components/StatusPage.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import FileIcon from '../../components/FileIcon.vue'
import { baseName } from '../../api/client.js'
import { advancedSearch, joinScopePath, normalizeScopePath } from '../../api/tools.js'
import { appState, sourceNames } from '../../store/app.js'
import { filesRoute } from '../../router/index.js'
import { formatBytes, formatModified } from '../../utils/format.js'

const emit = defineEmits(['toast'])
const router = useRouter()
const { t } = useI18n()

const sourceOptions = computed(() =>
  sourceNames().map((name) => ({
    value: name,
    label: appState.sources?.[name]?.name || name,
  })),
)

const termInputs = ref([''])
const termJoin = ref('or')
const termJoinOptions = computed(() => [
  { value: 'or', label: t('tools.advancedSearch.matchAnyTerm') },
  { value: 'and', label: t('tools.advancedSearch.matchAllTermsOption') },
])

const selectedSources = ref(
  appState.currentSource && sourceNames().includes(appState.currentSource)
    ? [appState.currentSource]
    : sourceNames().slice(0, 1),
)
const scopePath = ref('/')

const typeFilter = ref('none')
const typeOptions = computed(() => [
  { value: 'none', label: t('ui.anyType') },
  { value: 'file', label: t('general.files') },
  { value: 'folder', label: t('general.folders') },
  { value: 'image', label: t('general.images') },
  { value: 'video', label: t('general.videos') },
  { value: 'audio', label: t('general.audio') },
  { value: 'doc', label: t('general.documents') },
  { value: 'archive', label: t('general.archives') },
])

const largerThan = ref(0)
const smallerThan = ref(0)
const olderThan = ref('')
const newerThan = ref('')
const limit = ref(1000)

const loading = ref(false)
const error = ref('')
const results = ref([])
const hasSearched = ref(false)
const resultScope = ref('/')
let abortController = null

watch(
  sourceOptions,
  (options) => {
    if (options.length === 0) return
    const validNames = new Set(options.map((option) => option.value))
    const filtered = selectedSources.value.filter((name) => validNames.has(name))
    if (filtered.length !== selectedSources.value.length) {
      selectedSources.value = filtered
    }
    if (selectedSources.value.length === 0) {
      const preferred = appState.currentSource && validNames.has(appState.currentSource)
        ? appState.currentSource
        : options[0].value
      selectedSources.value = [preferred]
    }
  },
  { immediate: true },
)

const allSourcesSelected = computed(() => {
  const names = sourceOptions.value.map((option) => option.value)
  return names.length > 0 && names.every((name) => selectedSources.value.includes(name))
})

function selectAllSources() {
  selectedSources.value = sourceOptions.value.map((option) => option.value)
}

function clearSources() {
  selectedSources.value = []
}

function toggleSource(name) {
  if (selectedSources.value.includes(name)) {
    selectedSources.value = selectedSources.value.filter((entry) => entry !== name)
  } else {
    selectedSources.value = [...selectedSources.value, name]
  }
}

function addTerm() {
  termInputs.value = [...termInputs.value, '']
}

function removeTerm(index) {
  if (termInputs.value.length <= 1) return
  termInputs.value = termInputs.value.filter((_, i) => i !== index)
}

function fullPath(item) {
  return joinScopePath(resultScope.value, item.path)
}

function displayItem(item) {
  const isDir = item.type === 'directory'
  return {
    name: baseName(item.path),
    isDir,
    type: item.type,
  }
}

function openItem(item) {
  const source = item.source || selectedSources.value[0]
  if (!source) return
  const isDirectory = item.type === 'directory'
  router.push(filesRoute(source, fullPath(item), !isDirectory))
}

function buildPrefixQuery() {
  const tokens = []
  if (typeFilter.value !== 'none') tokens.push(`type:${typeFilter.value}`)
  const larger = Math.trunc(Number(largerThan.value) || 0)
  if (larger > 0) tokens.push(`type:largerThan=${larger}`)
  const smaller = Math.trunc(Number(smallerThan.value) || 0)
  if (smaller > 0) tokens.push(`type:smallerThan=${smaller}`)
  if (olderThan.value) tokens.push(`type:olderThan=${olderThan.value}`)
  if (newerThan.value) tokens.push(`type:newerThan=${newerThan.value}`)
  return tokens.join(' ')
}

async function run() {
  if (loading.value) return
  const terms = termInputs.value.map((term) => String(term ?? '').trim()).filter(Boolean)
  const query = buildPrefixQuery()
  if (terms.length === 0 && !query) {
    error.value = t('tools.advancedSearch.enterTermOrFilter')
    return
  }
  if (selectedSources.value.length === 0) {
    error.value = t('tools.advancedSearch.invalidSources')
    return
  }
  if (largerThan.value > 0 && smallerThan.value > 0 && largerThan.value >= smallerThan.value) {
    error.value = t('tools.advancedSearch.sizeRangeInvalid')
    return
  }
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  loading.value = true
  error.value = ''
  const requestedScope = normalizeScopePath(scopePath.value)
  const requestedSources = [...selectedSources.value]
  try {
    const data = await advancedSearch({
      terms,
      termJoin: termJoin.value,
      query,
      sources: requestedSources,
      scopePath: requestedScope,
      limit: limit.value,
      signal: controller.signal,
    })
    if (abortController !== controller) return
    results.value = data
    resultScope.value = requestedScope
    hasSearched.value = true
    if (data.length >= Number(limit.value)) {
      emit('toast', t('tools.advancedSearch.limitReachedToast', { count: data.length }))
    }
  } catch (err) {
    if (err?.name === 'AbortError') return
    error.value = err?.message || t('ui.searchFailed')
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
  <section class="prefs-group" :aria-label="t('tools.advancedSearch.optionsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('general.search') }}</h2>
    </div>
    <BoxedList>
      <div v-for="(_, index) in termInputs" :key="index" class="field-row">
        <span class="field-label">{{ t('tools.advancedSearch.termNumber', { number: index + 1 }) }}</span>
        <div class="term-row">
          <input
            v-model="termInputs[index]"
            class="entry"
            type="search"
            :placeholder="index === 0 ? t('tools.advancedSearch.searchTermsPlaceholder') : t('tools.advancedSearch.anotherTermPlaceholder')"
            :aria-label="t('tools.advancedSearch.searchTermAria', { number: index + 1 })"
            autocomplete="off"
            @keyup.enter="run" spellcheck="false" />
          <button
            v-if="termInputs.length > 1"
            type="button"
            class="icon-button small"
            :aria-label="t('tools.advancedSearch.removeTermAria', { number: index + 1 })"
            @click="removeTerm(index)"
          >
            <AppIcon name="window-close" :size="14" />
          </button>
        </div>
      </div>

      <button type="button" class="row action-row add-term-row" @click="addTerm">
        <span class="file-icon"><AppIcon name="add" :size="18" /></span>
        <span class="row-text"><span class="row-title">{{ t('tools.advancedSearch.addSearchTerm') }}</span></span>
      </button>

      <ComboRow
        v-model="termJoin"
        :options="termJoinOptions"
        :title="t('tools.advancedSearch.combineTerms')"
        :subtitle="t('tools.advancedSearch.combineTermsDescription')"
      />

      <div class="row source-header-row">
        <span class="row-text">
          <span class="row-title">{{ t('general.sources') }}</span>
          <span class="row-subtitle">{{ t('ui.selectedCount', { count: selectedSources.length }) }}</span>
        </span>
        <span class="row-suffix">
          <button
            type="button"
            class="btn flat"
            :disabled="allSourcesSelected"
            @click="selectAllSources"
          >
            {{ t('general.all') }}
          </button>
          <button
            type="button"
            class="btn flat"
            :disabled="selectedSources.length === 0"
            @click="clearSources"
          >
            {{ t('general.none') }}
          </button>
        </span>
      </div>

      <CheckButton
        v-for="option in sourceOptions"
        :key="option.value"
        :model-value="selectedSources"
        :value="option.value"
        class="row action-row source-check-row"
        row
        :aria-label="t('tools.advancedSearch.searchInSource', { source: option.label })"
        @update:model-value="selectedSources = $event"
      >
        <span class="row-text">
          <span class="row-title">{{ option.label }}</span>
        </span>
      </CheckButton>

      <div class="field-row">
        <span class="field-label">{{ t('tools.advancedSearch.scopePath') }}</span>
        <input
          v-model="scopePath"
          class="entry"
          type="text"
          placeholder="/"
          :aria-label="t('tools.advancedSearch.scopePathAria')"
          autocomplete="off" spellcheck="false" />
      </div>
    </BoxedList>
  </section>

  <section class="prefs-group" :aria-label="t('tools.advancedSearch.filtersAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('ui.filters') }}</h2>
    </div>
    <BoxedList>
      <ComboRow
        v-model="typeFilter"
        :options="typeOptions"
        :title="t('general.type')"
        :subtitle="t('tools.advancedSearch.typeDescription')"
      />
      <SpinRow
        v-model="largerThan"
        :min="0"
        :max="1000000"
        :title="t('tools.advancedSearch.largerThan')"
        :subtitle="t('tools.advancedSearch.largerThanDescription')"
      />
      <SpinRow
        v-model="smallerThan"
        :min="0"
        :max="1000000"
        :title="t('tools.advancedSearch.smallerThan')"
        :subtitle="t('tools.advancedSearch.smallerThanDescription')"
      />
      <div class="field-row">
        <span class="field-label">{{ t('tools.advancedSearch.modifiedOlderThan') }}</span>
        <input
          v-model="olderThan"
          class="entry"
          type="date"
          :aria-label="t('tools.advancedSearch.modifiedOlderThanAria')" spellcheck="false" />
      </div>
      <div class="field-row">
        <span class="field-label">{{ t('tools.advancedSearch.modifiedNewerThan') }}</span>
        <input
          v-model="newerThan"
          class="entry"
          type="date"
          :aria-label="t('tools.advancedSearch.modifiedNewerThanAria')" spellcheck="false" />
      </div>
      <SpinRow
        v-model="limit"
        :min="1"
        :max="5000"
        :step="100"
        :title="t('tools.advancedSearch.resultLimitTitle')"
        :subtitle="t('tools.advancedSearch.resultLimit')"
      />
    </BoxedList>
    <div class="tool-actions">
      <button type="button" class="btn suggested" :disabled="loading" @click="run">
        {{ loading ? t('ui.searching') : t('general.search') }}
      </button>
    </div>
  </section>

  <div v-if="error" class="tool-error" role="alert">
    <AppIcon name="dialog-warning" />
    <span>{{ error }}</span>
  </div>

  <section class="prefs-group" :aria-label="t('tools.advancedSearch.resultsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('general.results') }}</h2>
    </div>

    <div v-if="loading && !hasSearched" class="tool-loading">
      <LoadingSpinner size="small" />
      <span>{{ t('ui.searching') }}</span>
    </div>

    <StatusPage
      v-else-if="!hasSearched && !error"
      icon="system-search"
      :title="t('tools.advancedSearch.name')"
      :description="t('tools.advancedSearch.emptyDescription')"
    />

    <template v-else-if="hasSearched">
      <BoxedList>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('general.results') }}</span></span>
          <span class="row-subtitle numeric">{{ results.length }}</span>
        </div>
      </BoxedList>

      <StatusPage
        v-if="results.length === 0"
        icon="system-search"
        :title="t('ui.noResults')"
        :description="t('tools.advancedSearch.noResultsDescription')"
      />

      <BoxedList v-else>
        <button
          v-for="item in results"
          :key="`${item.source}/${item.path}/${item.type}`"
          type="button"
          class="row action-row search-result"
          @click="openItem(item)"
        >
          <span class="file-icon">
            <FileIcon :item="displayItem(item)" :size="24" />
          </span>
          <span class="row-text">
            <span class="row-title">{{ baseName(item.path) }}</span>
            <span class="row-subtitle">{{ item.source }} · {{ fullPath(item) }}</span>
          </span>
          <span class="row-suffix search-meta">
            <span v-if="item.type === 'directory'" class="numeric">{{ t('general.folder') }}</span>
            <span v-else class="numeric">{{ formatBytes(item.size) }}</span>
            <span class="search-modified">{{ formatModified(item.modified) }}</span>
          </span>
          <AppIcon name="go-next" :size="14" />
        </button>
      </BoxedList>
    </template>
  </section>
</template>

<style scoped>
.term-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.add-term-row {
  min-height: 46px;
}

.source-header-row {
  min-height: 44px;
}

.source-check-row {
  min-height: 42px;
  cursor: pointer;
}

.source-checkbox {
  width: 18px;
  height: 18px;
  flex: none;
  accent-color: var(--accent-bg-color);
}

.search-result {
  align-items: center;
}

.search-meta {
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-size: 0.84em;
  opacity: var(--dim-opacity);
}

.search-modified {
  white-space: nowrap;
}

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
</style>
