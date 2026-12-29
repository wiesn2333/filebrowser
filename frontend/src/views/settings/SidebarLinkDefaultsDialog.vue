<script setup>
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { getSidebarLinkDefaults, patchSidebarLinkDefaults } from '../../api/admin.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const { t } = useI18n()
const headingId = uid('sidebar-defaults-heading')
const dialogRef = ref(null)

const items = ref([])
const sources = ref([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')

function applyData(data) {
  const list = Array.isArray(data?.items) ? data.items : []
  items.value = list.map((item) => ({
    link: { ...(item.link || {}) },
    enabled: Boolean(item.enabled),
    enforced: Boolean(item.enforced),
  }))
  sources.value = Array.isArray(data?.sources) ? data.sources : []
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    applyData(await getSidebarLinkDefaults())
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadDefaults')
    emit('toast', error.value)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      items.value = []
      sources.value = []
      error.value = ''
      saving.value = false
      dialogRef.value?.show()
      load()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function close() {
  if (saving.value) return
  emit('update:open', false)
}

async function save() {
  if (saving.value || loading.value) return
  saving.value = true
  error.value = ''
  try {
    const data = await patchSidebarLinkDefaults({
      items: items.value.map((item) => ({
        link: { ...item.link },
        enabled: Boolean(item.enabled),
        enforced: Boolean(item.enforced),
      })),
    })
    applyData(data)
    emit('toast', t('ui.defaultsUpdated'))
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    error.value = err?.message || t('ui.failedToSaveDefaults')
    emit('toast', error.value)
  } finally {
    saving.value = false
  }
}

function linkSubtitle(item) {
  const link = item.link || {}
  const parts = []
  parts.push(`${t('ui.category')}: ${link.category || '—'}`)
  if (link.sourceName) parts.push(`${t('ui.source')}: ${link.sourceName}`)
  if (link.target) parts.push(link.target)
  return parts.join(' · ')
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="saving" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('sidebar.sidebarLinkDefaults') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="saving || loading" @click="save">
          {{ saving ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p class="settings-muted">{{ t('sidebar.sidebarLinkDefaultsHelp') }}</p>
      <p class="settings-muted">{{ t('sidebar.sidebarLinkDefaultSourceHelp') }}</p>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>

      <BoxedList v-if="loading">
        <div class="row">
          <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingDefaults') }}</span></span>
          <span class="row-suffix"><LoadingSpinner size="small" /></span>
        </div>
      </BoxedList>

      <BoxedList v-else-if="error && !items.length">
        <div class="row">
          <span class="row-text">
            <span class="row-title">{{ t('ui.couldNotLoadDefaults') }}</span>
            <span class="row-subtitle">{{ error }}</span>
          </span>
          <span class="row-suffix">
            <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
          </span>
        </div>
      </BoxedList>

      <BoxedList v-else-if="!items.length">
        <div class="row">
          <span class="row-text"><span class="row-subtitle">{{ t('ui.noSidebarLinkDefaults') }}</span></span>
        </div>
      </BoxedList>

      <BoxedList v-else>
        <template v-for="(item, index) in items" :key="`${item.link?.category}:${item.link?.target}:${index}`">
          <div class="row">
            <span class="row-text">
              <span class="row-title">
                {{ item.link?.name || item.link?.target || item.link?.category || '—' }}
                <span v-if="item.link?.icon" class="settings-badge">{{ item.link.icon }}</span>
              </span>
              <span class="row-subtitle">{{ linkSubtitle(item) }}</span>
            </span>
          </div>
          <SwitchRow
            v-model="item.enabled"
            :title="t('ui.enabledByDefault')"
          />
          <SwitchRow
            v-model="item.enforced"
            :title="t('ui.enforceSetting', { setting: item.link?.name || item.link?.target || item.link?.category || '—' })"
            :subtitle="t('ui.enforceForAllUsers')"
          />
        </template>
      </BoxedList>
    </div>
  </AdwDialog>
</template>
