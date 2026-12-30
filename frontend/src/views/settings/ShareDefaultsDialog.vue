<script setup>
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import AdwDropdown from '../../components/AdwDropdown.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { getShareDefaults, patchShareDefaults } from '../../api/admin.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const { t } = useI18n()
const headingId = uid('share-defaults-heading')
const dialogRef = ref(null)

const booleanFields = [
  { key: 'allowModify', titleKey: 'share.allowModify', descKey: 'share.allowModifyDescription' },
  { key: 'allowCreate', titleKey: 'share.allowCreate', descKey: 'share.allowCreateDescription' },
  { key: 'allowDelete', titleKey: 'share.allowDelete', descKey: 'share.allowDeleteDescription' },
  { key: 'disableDownload', titleKey: 'share.disableDownload', descKey: 'share.disableDownloadDescription' },
  { key: 'disableAnonymous', titleKey: 'share.disableAnonymous', descKey: 'share.disableAnonymousDescription' },
  { key: 'disableFileViewer', titleKey: 'share.disableFileViewer' },
  { key: 'showHidden', titleKey: 'profileSettings.showHiddenFiles', descKey: 'profileSettings.showHiddenFilesDescription' },
  { key: 'quickDownload', titleKey: 'profileSettings.showQuickDownload', descKey: 'profileSettings.showQuickDownloadDescription' },
]

const textFields = [
  { key: 'title', titleKey: 'ui.title', descKey: 'share.shareTitleDescription' },
  { key: 'description', titleKey: 'ui.description', descKey: 'share.shareDescriptionHelp', multiline: true },
  { key: 'themeColor', titleKey: 'prompts.shareThemeColor', descKey: 'share.shareThemeColorDescription' },
]

function selectOptions(field) {
  return (field.options || []).map((option) => ({ value: option.value, label: t(option.labelKey) }))
}

const selectFields = [
  {
    key: 'shareType',
    titleKey: 'share.shareType',
    descKey: 'share.shareTypeDescription',
    options: [
      { value: 'normal', labelKey: 'share.normalShare' },
      { value: 'upload', labelKey: 'share.uploadShare' },
    ],
  },
  {
    key: 'viewMode',
    titleKey: 'share.defaultViewMode',
    descKey: 'share.defaultViewModeDescription',
    options: [
      { value: 'list', labelKey: 'ui.viewList' },
      { value: 'normal', labelKey: 'ui.viewNormal' },
    ],
  },
  {
    key: 'enforceDarkLightMode',
    titleKey: 'share.enforceDarkLightMode',
    descKey: 'share.enforceDarkLightModeDescription',
    options: [
      { value: 'default', labelKey: 'share.default' },
      { value: 'dark', labelKey: 'share.dark' },
      { value: 'light', labelKey: 'share.light' },
    ],
  },
]

const numberFields = [
  { key: 'downloadsLimit', titleKey: 'prompts.downloadsLimit', descKey: 'share.downloadsLimitDescription' },
  { key: 'maxBandwidth', titleKey: 'prompts.maxBandwidth', descKey: 'share.maxBandwidthDescription' },
  { key: 'quotaLimitBytes', titleKey: 'ui.quotaLimitBytes', descKey: 'ui.quotaLimitBytesDescription' },
]

function emptyValues() {
  return {
    title: '',
    description: '',
    shareType: 'normal',
    allowCreate: false,
    allowModify: false,
    allowDelete: false,
    disableDownload: false,
    disableAnonymous: false,
    disableFileViewer: false,
    showHidden: false,
    quickDownload: false,
    viewMode: 'normal',
    downloadsLimit: 0,
    maxBandwidth: 0,
    quotaLimitBytes: 0,
    themeColor: '',
    enforceDarkLightMode: 'default',
  }
}

function emptyEnforced() {
  return {
    title: false,
    description: false,
    shareType: false,
    allowCreate: false,
    allowModify: false,
    allowDelete: false,
    disableDownload: false,
    disableAnonymous: false,
    disableFileViewer: false,
    showHidden: false,
    quickDownload: false,
    viewMode: false,
    downloadsLimit: false,
    maxBandwidth: false,
    quotaLimitBytes: false,
    themeColor: false,
    enforceDarkLightMode: false,
  }
}

const values = ref(emptyValues())
const enforced = ref(emptyEnforced())
const loading = ref(false)
const loaded = ref(false)
const saving = ref(false)
const error = ref('')

function applyData(data) {
  const v = data?.values || {}
  const nextValues = emptyValues()
  for (const field of [...booleanFields, ...textFields, ...selectFields, ...numberFields]) {
    const key = field.key
    if (v[key] !== undefined && v[key] !== null) nextValues[key] = v[key]
  }
  nextValues.shareType = nextValues.shareType || 'normal'
  nextValues.viewMode = nextValues.viewMode || 'normal'
  nextValues.enforceDarkLightMode = nextValues.enforceDarkLightMode || 'default'
  nextValues.downloadsLimit = Number(nextValues.downloadsLimit) || 0
  nextValues.maxBandwidth = Number(nextValues.maxBandwidth) || 0
  nextValues.quotaLimitBytes = Number(nextValues.quotaLimitBytes) || 0
  values.value = nextValues

  const e = data?.enforced || {}
  const nextEnforced = emptyEnforced()
  for (const key of Object.keys(nextEnforced)) {
    nextEnforced[key] = Boolean(e[key])
  }
  enforced.value = nextEnforced
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    applyData(await getShareDefaults())
    loaded.value = true
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadDefaults')
    loaded.value = false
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
      values.value = emptyValues()
      enforced.value = emptyEnforced()
      error.value = ''
      loaded.value = false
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
    const payload = {
      ...values.value,
      downloadsLimit: Math.max(0, Number(values.value.downloadsLimit) || 0),
      maxBandwidth: Math.max(0, Number(values.value.maxBandwidth) || 0),
      quotaLimitBytes: Math.max(0, Number(values.value.quotaLimitBytes) || 0),
      enforced: { ...enforced.value },
    }
    const data = await patchShareDefaults(payload)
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

function enforceTitle(field) {
  return t('ui.enforceSetting', { setting: t(field.titleKey) })
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="saving" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('share.shareDefaults') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="saving || loading" @click="save">
          {{ saving ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p class="settings-muted">{{ t('share.shareDefaultsDescription') }}</p>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>

      <BoxedList v-if="loading">
        <div class="row">
          <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingDefaults') }}</span></span>
          <span class="row-suffix"><LoadingSpinner size="small" /></span>
        </div>
      </BoxedList>

      <BoxedList v-else-if="error && !loaded">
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

      <template v-else>
        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('ui.shareOptions') }}</h3>
          <BoxedList>
            <template v-for="field in textFields" :key="field.key">
              <label class="field-row">
                <span class="field-label">{{ t(field.titleKey) }}</span>
                <textarea
                  v-if="field.multiline"
                  v-model="values[field.key]"
                  class="entry"
                  rows="2" spellcheck="false"></textarea>
                <input v-else v-model="values[field.key]" class="entry" type="text" spellcheck="false" />
                <span v-if="field.descKey" class="row-subtitle">{{ t(field.descKey) }}</span>
              </label>
              <SwitchRow
                v-model="enforced[field.key]"
                :title="enforceTitle(field)"
                :subtitle="t('ui.enforceForAllUsers')"
              />
            </template>
            <template v-for="field in selectFields" :key="field.key">
              <div class="field-row">
                <span class="field-label">{{ t(field.titleKey) }}</span>
                <AdwDropdown
                  :model-value="values[field.key]"
                  :options="selectOptions(field)"
                  :aria-label="t(field.titleKey)"
                  @update:model-value="values[field.key] = $event"
                />
                <span v-if="field.descKey" class="row-subtitle">{{ t(field.descKey) }}</span>
              </div>
              <SwitchRow
                v-model="enforced[field.key]"
                :title="enforceTitle(field)"
                :subtitle="t('ui.enforceForAllUsers')"
              />
            </template>
          </BoxedList>
        </section>

        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('ui.permissionsAndLimits') }}</h3>
          <BoxedList>
            <template v-for="field in booleanFields" :key="field.key">
              <SwitchRow
                v-model="values[field.key]"
                :title="t(field.titleKey)"
                :subtitle="field.descKey ? t(field.descKey) : ''"
              />
              <SwitchRow
                v-model="enforced[field.key]"
                :title="enforceTitle(field)"
                :subtitle="t('ui.enforceForAllUsers')"
              />
            </template>
            <template v-for="field in numberFields" :key="field.key">
              <div class="row">
                <span class="row-text">
                  <span class="row-title">{{ t(field.titleKey) }}</span>
                  <span v-if="field.descKey" class="row-subtitle">{{ t(field.descKey) }}</span>
                </span>
                <span class="row-suffix">
                  <input
                    v-model.number="values[field.key]"
                    class="entry settings-number-entry"
                    type="number"
                    min="0" spellcheck="false" />
                </span>
              </div>
              <SwitchRow
                v-model="enforced[field.key]"
                :title="enforceTitle(field)"
                :subtitle="t('ui.enforceForAllUsers')"
              />
            </template>
          </BoxedList>
        </section>
      </template>
    </div>
  </AdwDialog>
</template>
