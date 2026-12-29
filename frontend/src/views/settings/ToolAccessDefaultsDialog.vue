<script setup>
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { getToolAccessDefaults, patchToolAccessDefaults } from '../../api/admin.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const { t } = useI18n()
const headingId = uid('tool-defaults-heading')
const dialogRef = ref(null)

const TOOL_CATALOG = [
  { id: 'sizeViewer', nameKey: 'tools.sizeAnalyzer.name', descKey: 'tools.sizeAnalyzer.description' },
  { id: 'duplicateFinder', nameKey: 'tools.duplicateFinder.name', descKey: 'tools.duplicateFinder.description' },
  { id: 'advancedSearch', nameKey: 'tools.advancedSearch.name', descKey: 'tools.advancedSearch.description' },
  { id: 'materialIconPicker', nameKey: 'tools.materialIconPicker.name', descKey: 'tools.materialIconPicker.description' },
  { id: 'fileWatcher', nameKey: 'tools.fileWatcher.name', descKey: 'tools.fileWatcher.description' },
  { id: 'activityViewer', nameKey: 'tools.activityViewer.name', descKey: 'tools.activityViewer.description' },
]

const items = ref([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')

function applyItems(data) {
  const incoming = Array.isArray(data?.items) ? data.items : []
  const byId = new Map(incoming.map((item) => [item.toolId, item]))
  items.value = TOOL_CATALOG.map((tool) => {
    const found = byId.get(tool.id)
    return {
      toolId: tool.id,
      enabled: found ? Boolean(found.enabled) : true,
      enforced: found ? Boolean(found.enforced) : false,
    }
  })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    applyItems(await getToolAccessDefaults())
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
    const data = await patchToolAccessDefaults({
      items: items.value.map((item) => ({
        toolId: item.toolId,
        enabled: Boolean(item.enabled),
        enforced: Boolean(item.enforced),
      })),
    })
    applyItems(data)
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

function toolName(toolId) {
  const meta = TOOL_CATALOG.find((tool) => tool.id === toolId)
  return meta ? t(meta.nameKey) : toolId
}

function toolDescription(toolId) {
  const meta = TOOL_CATALOG.find((tool) => tool.id === toolId)
  return meta ? t(meta.descKey) : ''
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="saving" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('tools.toolAccessDefaults') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="saving || loading" @click="save">
          {{ saving ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p class="settings-muted">{{ t('tools.toolAccessDefaultsHelp') }}</p>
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

      <BoxedList v-else>
        <template v-for="item in items" :key="item.toolId">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ toolName(item.toolId) }}</span>
              <span class="row-subtitle">{{ toolDescription(item.toolId) }}</span>
            </span>
          </div>
          <SwitchRow
            v-model="item.enabled"
            :title="t('ui.enabledByDefault')"
          />
          <SwitchRow
            v-model="item.enforced"
            :title="t('ui.enforceSetting', { setting: toolName(item.toolId) })"
            :subtitle="t('ui.enforceForAllUsers')"
          />
        </template>
      </BoxedList>
    </div>
  </AdwDialog>
</template>
