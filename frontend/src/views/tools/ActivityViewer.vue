<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import StatusPage from '../../components/StatusPage.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { activityExportUrl, fetchActivity } from '../../api/tools.js'
import { isAdmin } from '../../store/app.js'

const PAGE_LIMIT = 50
const { t } = useI18n()

const FILE_EVENT_TYPES = [
  'download', 'move', 'copy', 'rename', 'upload', 'fileModify',
  'delete', 'bulkDelete', 'archive', 'unarchive',
]
const ACCESS_EVENT_TYPES = ['accessCreate', 'accessUpdate', 'accessDelete']
const QUOTA_EVENT_TYPES = ['quotaCreate', 'quotaUpdate', 'quotaDelete']
const SHARE_EVENT_TYPES = ['shareCreate', 'shareUpdate', 'shareDelete']
const AUTH_EVENT_TYPES = ['login', 'logout', 'signup', 'passkeyRegister', 'passkeyDelete', 'tokenCreate', 'tokenDelete']
const TOOL_EVENT_TYPES = ['duplicateFinder']
const ADMIN_EVENT_TYPES = ['userCreate', 'userUpdate', 'userDelete']
const ALL_EVENT_TYPES = [
  ...FILE_EVENT_TYPES,
  ...ACCESS_EVENT_TYPES,
  ...QUOTA_EVENT_TYPES,
  ...SHARE_EVENT_TYPES,
  ...AUTH_EVENT_TYPES,
  ...TOOL_EVENT_TYPES,
  ...ADMIN_EVENT_TYPES,
]

const rangeOptions = computed(() => [
  { value: '1h', label: t('tools.activityViewer.last1h') },
  { value: '24h', label: t('tools.activityViewer.last24h') },
  { value: '7d', label: t('tools.activityViewer.last7d') },
  { value: '30d', label: t('tools.activityViewer.last30d') },
  { value: 'custom', label: t('tools.activityViewer.customRange') },
])

const scopeOptions = computed(() => [
  { value: 'all', label: t('tools.activityViewer.scopeAll') },
  { value: 'files', label: t('tools.activityViewer.scopeFiles') },
  { value: 'access', label: t('tools.activityViewer.scopeAccess') },
  { value: 'quotas', label: t('tools.activityViewer.scopeQuotas') },
  { value: 'shares', label: t('tools.activityViewer.scopeShares') },
])

const rangePreset = ref('24h')
const customFrom = ref('')
const customTo = ref('')
const scope = ref('all')
const eventType = ref('all')
const username = ref('')

const loading = ref(false)
const error = ref('')
const items = ref([])
const total = ref(0)
const currentPage = ref(1)
const totalPages = ref(1)
const hasLoaded = ref(false)
const lastQuery = ref(null)
let abortController = null

const admin = computed(() => isAdmin())

function eventTypesForScope(value) {
  if (value === 'files') return FILE_EVENT_TYPES
  if (value === 'access') return ACCESS_EVENT_TYPES
  if (value === 'quotas') return QUOTA_EVENT_TYPES
  if (value === 'shares') return [...SHARE_EVENT_TYPES, 'download']
  return ALL_EVENT_TYPES
}

const eventTypeOptions = computed(() => [
  { value: 'all', label: t('tools.activityViewer.allEventTypes') },
  ...eventTypesForScope(scope.value).map((type) => ({
    value: type,
    label: formatEventType(type),
  })),
])

const exportUrl = computed(() => {
  if (!lastQuery.value) return ''
  return activityExportUrl(lastQuery.value)
})

function formatDatetimeInput(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const EVENT_TYPE_KEYS = {
  download: 'tools.activityViewer.eventDownload',
  move: 'tools.activityViewer.eventMove',
  copy: 'tools.activityViewer.eventCopy',
  rename: 'tools.activityViewer.eventRename',
  upload: 'tools.activityViewer.eventUpload',
  fileModify: 'tools.activityViewer.eventFileModify',
  delete: 'tools.activityViewer.eventDelete',
  bulkDelete: 'tools.activityViewer.eventBulkDelete',
  archive: 'tools.activityViewer.eventArchive',
  unarchive: 'tools.activityViewer.eventUnarchive',
  accessCreate: 'tools.activityViewer.eventAccessCreate',
  accessUpdate: 'tools.activityViewer.eventAccessUpdate',
  accessDelete: 'tools.activityViewer.eventAccessDelete',
  quotaCreate: 'tools.activityViewer.eventQuotaCreate',
  quotaUpdate: 'tools.activityViewer.eventQuotaUpdate',
  quotaDelete: 'tools.activityViewer.eventQuotaDelete',
  shareCreate: 'tools.activityViewer.eventShareCreate',
  shareUpdate: 'tools.activityViewer.eventShareUpdate',
  shareDelete: 'tools.activityViewer.eventShareDelete',
  login: 'tools.activityViewer.eventLogin',
  logout: 'tools.activityViewer.eventLogout',
  signup: 'tools.activityViewer.eventSignup',
  passkeyRegister: 'tools.activityViewer.passkeyRegister',
  passkeyDelete: 'tools.activityViewer.passkeyDelete',
  tokenCreate: 'tools.activityViewer.eventTokenCreate',
  tokenDelete: 'tools.activityViewer.eventTokenDelete',
  duplicateFinder: 'tools.activityViewer.eventDuplicateFinder',
  userCreate: 'tools.activityViewer.eventUserCreate',
  userUpdate: 'tools.activityViewer.eventUserUpdate',
  userDelete: 'tools.activityViewer.eventUserDelete',
}

function formatEventType(type) {
  const raw = String(type || '')
  if (!raw) return ''
  const key = EVENT_TYPE_KEYS[raw]
  if (key) return t(key)
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (char) => char.toUpperCase())
}

function formatTime(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return '—'
  const date = new Date(value * 1000)
  if (Number.isNaN(date.getTime())) return String(seconds)
  return date.toLocaleString()
}

function computeRange() {
  const now = Math.floor(Date.now() / 1000)
  if (rangePreset.value === '1h') return { from: now - 3600, to: now }
  if (rangePreset.value === '24h') return { from: now - 86400, to: now }
  if (rangePreset.value === '7d') return { from: now - 7 * 86400, to: now }
  if (rangePreset.value === '30d') return { from: now - 30 * 86400, to: now }
  const fromDate = new Date(customFrom.value)
  const toDate = new Date(customTo.value)
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return null
  return {
    from: Math.floor(fromDate.getTime() / 1000),
    to: Math.floor(toDate.getTime() / 1000),
  }
}

function onScopeChange(value) {
  scope.value = value
  eventType.value = 'all'
  void load(1)
}

function onRangeChange(value) {
  rangePreset.value = value
  if (value === 'custom') {
    const now = new Date()
    if (!customFrom.value) customFrom.value = formatDatetimeInput(new Date(now.getTime() - 24 * 3600 * 1000))
    if (!customTo.value) customTo.value = formatDatetimeInput(now)
    return
  }
  void load(1)
}

async function load(targetPage = 1) {
  const range = computeRange()
  if (!range) {
    error.value = t('tools.activityViewer.invalidCustomRange')
    return
  }
  if (range.to < range.from) {
    error.value = t('tools.activityViewer.endBeforeStart')
    return
  }
  if (loading.value) return
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  loading.value = true
  error.value = ''
  const query = {
    from: range.from,
    to: range.to,
    scope: scope.value,
    eventType: eventType.value === 'all' ? '' : eventType.value,
    username: admin.value ? username.value.trim() : '',
  }
  try {
    const data = await fetchActivity({
      ...query,
      page: targetPage,
      limit: PAGE_LIMIT,
    }, controller.signal)
    if (abortController !== controller) return
    const nextItems = Array.isArray(data?.items) ? data.items : []
    items.value = nextItems
    total.value = Number(data?.total ?? nextItems.length) || 0
    currentPage.value = Number(data?.page ?? targetPage) || targetPage
    totalPages.value = Math.max(1, Number(data?.totalPages ?? 1) || 1)
    lastQuery.value = query
    hasLoaded.value = true
  } catch (err) {
    if (err?.name === 'AbortError') return
    error.value = err?.message || t('tools.activityViewer.failedToLoad')
  } finally {
    if (abortController === controller) {
      loading.value = false
      abortController = null
    }
  }
}

function goToPage(page) {
  if (page < 1 || page > totalPages.value || page === currentPage.value) return
  void load(page)
}

onMounted(() => {
  void load(1)
})

onBeforeUnmount(() => {
  abortController?.abort()
  abortController = null
})
</script>

<template>
  <section class="prefs-group" :aria-label="t('tools.activityViewer.optionsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('ui.filters') }}</h2>
    </div>
    <BoxedList>
      <ComboRow
        :model-value="rangePreset"
        :options="rangeOptions"
        :title="t('tools.activityViewer.timeRange')"
        :subtitle="t('tools.activityViewer.timeRangeDescription')"
        @update:model-value="onRangeChange"
      />
      <template v-if="rangePreset === 'custom'">
        <div class="field-row">
          <span class="field-label">{{ t('tools.activityViewer.from') }}</span>
          <input v-model="customFrom" class="entry" type="datetime-local" :aria-label="t('tools.activityViewer.fromAria')" spellcheck="false" />
        </div>
        <div class="field-row">
          <span class="field-label">{{ t('tools.activityViewer.to') }}</span>
          <input v-model="customTo" class="entry" type="datetime-local" :aria-label="t('tools.activityViewer.toAria')" spellcheck="false" />
        </div>
      </template>
      <ComboRow
        :model-value="scope"
        :options="scopeOptions"
        :title="t('tools.activityViewer.scope')"
        :subtitle="t('tools.activityViewer.activityScope')"
        @update:model-value="onScopeChange"
      />
      <ComboRow
        v-model="eventType"
        :options="eventTypeOptions"
        :title="t('tools.activityViewer.eventType')"
        :subtitle="t('tools.activityViewer.eventTypeDescription')"
      />
      <div v-if="admin" class="field-row">
        <span class="field-label">{{ t('tools.activityViewer.usernameAdmin') }}</span>
        <input
          v-model="username"
          class="entry"
          type="text"
          :placeholder="t('tools.activityViewer.usernamePlaceholder')"
          :aria-label="t('tools.activityViewer.usernameAria')"
          autocomplete="off"
          @keyup.enter="load(1)" spellcheck="false" />
      </div>
    </BoxedList>
    <div class="tool-actions">
      <button type="button" class="btn suggested" :disabled="loading" @click="load(1)">
        {{ loading ? t('general.loading') : t('buttons.refresh') }}
      </button>
      <a
        v-if="hasLoaded && exportUrl"
        class="btn"
        :href="exportUrl"
        download
      >
        <AppIcon name="document-save" />
        {{ t('tools.activityViewer.exportCsv') }}
      </a>
    </div>
  </section>

  <div v-if="error" class="tool-error" role="alert">
    <AppIcon name="dialog-warning" />
    <span>{{ error }}</span>
  </div>

  <section class="prefs-group" :aria-label="t('tools.activityViewer.resultsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('tools.activityViewer.activity') }}</h2>
    </div>

    <div v-if="loading && !hasLoaded" class="tool-loading">
      <LoadingSpinner size="small" />
      <span>{{ t('tools.activityViewer.loadingActivity') }}</span>
    </div>

    <template v-else-if="hasLoaded">
      <BoxedList>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('tools.activityViewer.totalEvents') }}</span></span>
          <span class="row-subtitle numeric">{{ total }}</span>
        </div>
        <div class="row property">
          <span class="row-text"><span class="row-title">{{ t('tools.activityViewer.page') }}</span></span>
          <span class="row-subtitle numeric">{{ t('tools.activityViewer.pageOfTotal', { page: currentPage, pages: totalPages }) }}</span>
        </div>
      </BoxedList>

      <StatusPage
        v-if="items.length === 0"
        icon="drive-harddisk"
        :title="t('tools.activityViewer.noActivity')"
        :description="t('tools.activityViewer.noActivityDescription')"
      />

      <template v-else>
        <div class="activity-table-wrap" :class="{ 'is-loading': loading }">
          <table class="activity-table">
            <thead>
              <tr>
                <th>{{ t('tools.activityViewer.timeColumn') }}</th>
                <th>{{ t('general.user') }}</th>
                <th>{{ t('tools.activityViewer.eventSummary') }}</th>
                <th>{{ t('ui.source') }}</th>
                <th>{{ t('general.path') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in items" :key="item.id">
                <td class="nowrap">{{ formatTime(item.createdAt) }}</td>
                <td>{{ item.username || '—' }}</td>
                <td><span class="event-badge">{{ formatEventType(item.eventType) }}</span></td>
                <td>{{ item.source || '—' }}</td>
                <td class="path-cell">{{ item.path || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="totalPages > 1" class="pagination">
          <button
            type="button"
            class="btn flat"
            :disabled="loading || currentPage <= 1"
            @click="goToPage(currentPage - 1)"
          >
            {{ t('general.previous') }}
          </button>
          <span class="page-label numeric">{{ t('tools.activityViewer.pageOf', { page: currentPage, pages: totalPages }) }}</span>
          <button
            type="button"
            class="btn flat"
            :disabled="loading || currentPage >= totalPages"
            @click="goToPage(currentPage + 1)"
          >
            {{ t('general.next') }}
          </button>
        </div>
      </template>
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

.activity-table-wrap {
  overflow-x: auto;
  border-radius: var(--card-radius);
  box-shadow: var(--card-shadow);
  background: var(--card-bg-color);
}

.activity-table-wrap.is-loading {
  opacity: 0.65;
}

.activity-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86em;
}

.activity-table th,
.activity-table td {
  padding: 8px 10px;
  text-align: left;
  border-bottom: 1px solid var(--border-color);
  vertical-align: top;
}

.activity-table th {
  font-weight: 700;
  white-space: nowrap;
  opacity: 0.75;
}

.activity-table tbody tr:last-child td {
  border-bottom: none;
}

.activity-table tbody tr:hover {
  background: var(--view-hover-color);
}

.nowrap {
  white-space: nowrap;
}

.path-cell {
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-badge {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--border-color);
  white-space: nowrap;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.page-label {
  font-size: 0.9em;
  opacity: var(--dim-opacity);
}
</style>
