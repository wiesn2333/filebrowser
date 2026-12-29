<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { getUserDefaults, patchUserDefaults } from '../../api/admin.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const { t } = useI18n()
const headingId = uid('user-defaults-heading')
const dialogRef = ref(null)

const loading = ref(false)
const loaded = ref(false)
const error = ref('')
const lockedPaths = ref([])
const lockMessage = ref('')
const values = ref(emptyValues())
const enforced = ref(emptyEnforced())

const viewModeOptions = computed(() => [
  { value: 'normal', label: t('ui.viewNormal') },
  { value: 'list', label: t('ui.viewList') },
  { value: 'grid', label: t('ui.viewGrid') },
  { value: 'compact', label: t('ui.viewCompact') },
])

const sections = computed(() => [
  {
    id: 'sidebar',
    title: t('profileSettings.sidebarOptions'),
    fields: [
      {
        section: 'sidebar',
        field: 'sticky',
        kind: 'bool',
        title: t('profileSettings.stickySidebar'),
        subtitle: t('ui.stickySidebarDescription'),
      },
      {
        section: 'sidebar',
        field: 'disableQuickToggles',
        kind: 'bool',
        title: t('profileSettings.disableQuickToggles'),
        subtitle: t('profileSettings.disableQuickTogglesDescription'),
      },
      {
        section: 'sidebar',
        field: 'hideFileActions',
        kind: 'bool',
        title: t('profileSettings.hideSidebarFileActions'),
        subtitle: t('ui.hideSidebarFileActionsDescription'),
      },
      {
        section: 'sidebar',
        field: 'disableHideOnPreview',
        kind: 'bool',
        title: t('profileSettings.disableHideSidebar'),
        subtitle: t('profileSettings.disableHideSidebarDescription'),
      },
    ],
  },
  {
    id: 'listing',
    title: t('settings.listingOptions'),
    fields: [
      {
        section: 'listing',
        field: 'showHidden',
        kind: 'bool',
        title: t('profileSettings.showHiddenFiles'),
        subtitle: t('profileSettings.showHiddenFilesDescription'),
      },
      {
        section: 'listing',
        field: 'singleClick',
        kind: 'bool',
        title: t('profileSettings.singleClick'),
        subtitle: t('ui.singleClickDescription'),
      },
      {
        section: 'listing',
        field: 'deleteWithoutConfirming',
        kind: 'bool',
        title: t('profileSettings.deleteWithoutConfirming'),
        subtitle: t('profileSettings.deleteWithoutConfirmingDescription'),
      },
      {
        section: 'listing',
        field: 'quickDownload',
        kind: 'bool',
        title: t('profileSettings.showQuickDownload'),
        subtitle: t('profileSettings.showQuickDownloadDescription'),
      },
      {
        section: 'listing',
        field: 'viewMode',
        kind: 'select',
        title: t('profileSettings.defaultViewMode'),
        subtitle: t('profileSettings.defaultViewModeDescription'),
        options: viewModeOptions.value,
        defaultValue: 'normal',
      },
      {
        section: 'listing',
        field: 'gallerySize',
        kind: 'number',
        title: t('profileSettings.defaultGallerySize'),
        subtitle: t('profileSettings.defaultGallerySizeDescription'),
        min: 0,
        max: 9,
        defaultValue: 0,
      },
    ],
  },
  {
    id: 'preview',
    title: t('profileSettings.thumbnailOptions'),
    fields: [
      {
        section: 'preview',
        field: 'image',
        kind: 'bool',
        title: t('general.images', { suffix: '' }),
        subtitle: t('profileSettings.previewDescription', { filetype: t('general.images', { suffix: '' }) }),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'video',
        kind: 'bool',
        title: t('general.videos', { suffix: '' }),
        subtitle: t('profileSettings.previewDescription', { filetype: t('general.videos', { suffix: '' }) }),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'audio',
        kind: 'bool',
        title: t('general.audio', { suffix: '' }),
        subtitle: t('profileSettings.previewDescription', { filetype: t('general.audio', { suffix: '' }) }),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'office',
        kind: 'bool',
        title: t('general.office', { suffix: '' }),
        subtitle: t('profileSettings.previewOfficeDescription'),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'folder',
        kind: 'bool',
        title: t('general.folders', { suffix: '' }),
        subtitle: t('profileSettings.previewFolderDescription'),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'models',
        kind: 'bool',
        title: t('general.models'),
        subtitle: t('profileSettings.previewDescription', { filetype: t('general.models') }),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'motionVideoPreview',
        kind: 'bool',
        title: t('profileSettings.previewMotion'),
        subtitle: t('profileSettings.previewMotionVideosDescription'),
        defaultValue: true,
      },
      {
        section: 'preview',
        field: 'popup',
        kind: 'bool',
        title: t('profileSettings.popupPreview'),
        subtitle: t('profileSettings.popupPreviewDescription'),
        defaultValue: true,
      },
    ],
  },
  {
    id: 'fileViewer',
    title: t('profileSettings.fileViewerOptions'),
    fields: [
      {
        section: 'fileViewer',
        field: 'preferEditorForMarkdown',
        kind: 'bool',
        title: t('profileSettings.preferEditor', { filetype: 'Markdown' }),
        subtitle: t('profileSettings.preferEditorDescription', { filetype: 'Markdown' }),
      },
      {
        section: 'fileViewer',
        field: 'preferEditorForHtml',
        kind: 'bool',
        title: t('profileSettings.preferEditor', { filetype: 'HTML' }),
        subtitle: t('profileSettings.preferEditorDescription', { filetype: 'HTML' }),
      },
      {
        section: 'fileViewer',
        field: 'autoplayMedia',
        kind: 'bool',
        title: t('profileSettings.autoplayMedia'),
        subtitle: t('profileSettings.autoplayMediaDescription'),
        defaultValue: true,
      },
    ],
  },
  {
    id: 'fileLoading',
    title: t('ui.fileLoadingOptions'),
    fields: [
      {
        section: 'fileLoading',
        field: 'maxConcurrentUpload',
        kind: 'number',
        title: t('ui.maxConcurrentUploads'),
        subtitle: t('ui.maxConcurrentUploadsDescription'),
        min: 1,
        max: 64,
        defaultValue: 3,
      },
      {
        section: 'fileLoading',
        field: 'uploadChunkSizeMb',
        kind: 'number',
        title: t('ui.uploadChunkSizeMb'),
        subtitle: t('ui.uploadChunkSizeMbDescription'),
        min: 1,
        max: 1024,
        defaultValue: 5,
      },
    ],
  },
  {
    id: 'account',
    title: t('settings.accountDefaults'),
    fields: [
      {
        section: 'account',
        field: 'disableSettings',
        kind: 'bool',
        title: t('settings.disableUserSettings'),
        subtitle: t('ui.disableSettingsDescription'),
      },
      {
        section: 'account',
        field: 'allowCustomShareURL',
        kind: 'bool',
        title: t('ui.allowCustomShareUrls'),
        subtitle: t('ui.allowCustomShareUrlsDescription'),
      },
      {
        section: 'account',
        field: 'maxConcurrentTranscodes',
        kind: 'number',
        title: t('media.maxConcurrentTranscodes'),
        subtitle: t('media.maxConcurrentTranscodesHelp'),
        min: 1,
        max: 100,
        defaultValue: 1,
      },
      {
        section: 'account',
        field: 'lockPassword',
        kind: 'bool',
        title: t('settings.lockPassword'),
      },
      {
        section: 'account',
        field: 'requirePasswordChange',
        kind: 'bool',
        title: t('settings.requirePasswordChange'),
      },
      {
        section: 'account',
        field: 'disableUpdateNotifications',
        kind: 'bool',
        title: t('profileSettings.disableUpdateNotifications'),
        subtitle: t('profileSettings.disableUpdateNotificationsDescription'),
      },
      {
        section: 'account',
        field: 'showAdvancedProfile',
        kind: 'bool',
        title: t('profileSettings.showAdvancedProfile'),
        subtitle: t('profileSettings.showAdvancedProfileDescription'),
      },
    ],
  },
])

function emptyValues() {
  return {
    sidebar: {
      sticky: false,
      disableQuickToggles: false,
      hideFileActions: false,
      disableHideOnPreview: false,
    },
    listing: {
      showHidden: false,
      singleClick: false,
      deleteWithoutConfirming: false,
      quickDownload: false,
      viewMode: 'normal',
      gallerySize: 0,
    },
    preview: {
      image: true,
      video: true,
      audio: true,
      office: true,
      folder: true,
      models: true,
      motionVideoPreview: true,
      popup: true,
    },
    fileViewer: {
      preferEditorForMarkdown: false,
      preferEditorForHtml: false,
      autoplayMedia: true,
    },
    fileLoading: {
      maxConcurrentUpload: 3,
      uploadChunkSizeMb: 5,
    },
    account: {
      disableSettings: false,
      allowCustomShareURL: false,
      maxConcurrentTranscodes: 1,
      lockPassword: false,
      requirePasswordChange: false,
      disableUpdateNotifications: false,
      showAdvancedProfile: false,
    },
  }
}

function emptyEnforced() {
  return {
    sidebar: {},
    listing: {},
    preview: {},
    fileViewer: {},
    fileLoading: {},
    account: {},
  }
}

function applyData(data) {
  const raw = data?.values || {}
  const base = emptyValues()
  const next = {}
  for (const section of Object.keys(base)) {
    next[section] = { ...base[section], ...(raw[section] || {}) }
  }
  next.listing.viewMode = next.listing.viewMode || 'normal'
  for (const key of ['image', 'video', 'audio', 'office', 'folder', 'models', 'motionVideoPreview', 'popup']) {
    if (next.preview[key] === null || next.preview[key] === undefined) next.preview[key] = true
  }
  if (next.fileViewer.autoplayMedia === null || next.fileViewer.autoplayMedia === undefined) {
    next.fileViewer.autoplayMedia = true
  }
  values.value = next

  const rawEnforced = data?.enforced || {}
  const nextEnforced = emptyEnforced()
  for (const section of Object.keys(nextEnforced)) {
    nextEnforced[section] = { ...(rawEnforced[section] || {}) }
  }
  enforced.value = nextEnforced
  lockedPaths.value = Array.isArray(data?.lockedFromConfigPaths) ? data.lockedFromConfigPaths : []
  lockMessage.value = data?.lockMessage || ''
}

function isLocked(field) {
  const path = `${field.section}.${field.field}`
  return lockedPaths.value.includes(path) || lockedPaths.value.includes(field.section)
}

function rawValue(field) {
  const value = values.value?.[field.section]?.[field.field]
  return value === undefined || value === null ? field.defaultValue : value
}

function boolValue(field) {
  const value = rawValue(field)
  return value === undefined ? false : Boolean(value)
}

function stringValue(field) {
  return String(rawValue(field) ?? '')
}

function numberValue(field) {
  const value = Number(rawValue(field))
  return Number.isFinite(value) ? value : (field.defaultValue ?? 0)
}

function isEnforced(field) {
  return Boolean(enforced.value?.[field.section]?.[field.field])
}

async function load(silent = false) {
  if (!silent) loading.value = true
  error.value = ''
  try {
    applyData(await getUserDefaults())
    loaded.value = true
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadDefaults')
    if (!silent) loaded.value = false
    emit('toast', error.value)
  } finally {
    if (!silent) loading.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      values.value = emptyValues()
      enforced.value = emptyEnforced()
      lockedPaths.value = []
      lockMessage.value = ''
      error.value = ''
      loaded.value = false
      dialogRef.value?.show()
      load()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function close() {
  emit('update:open', false)
}

function setValue(field, value) {
  if (isLocked(field)) return
  error.value = ''
  values.value = {
    ...values.value,
    [field.section]: {
      ...(values.value?.[field.section] || {}),
      [field.field]: value,
    },
  }
  patchUserDefaults({ [field.section]: { [field.field]: value } })
    .then(() => {
      emit('toast', t('ui.defaultsUpdated'))
      emit('saved')
    })
    .catch(async (err) => {
      emit('toast', err?.message || t('ui.failedToSaveDefaults'))
      await load(true)
    })
}

function onNumberChange(field, event) {
  if (isLocked(field)) return
  let value = Number(event.target.value)
  if (!Number.isFinite(value)) value = field.min ?? 0
  value = Math.round(value)
  if (field.min !== undefined) value = Math.max(field.min, value)
  if (field.max !== undefined) value = Math.min(field.max, value)
  setValue(field, value)
}

function setEnforced(field, value) {
  if (isLocked(field)) return
  error.value = ''
  enforced.value = {
    ...enforced.value,
    [field.section]: {
      ...(enforced.value?.[field.section] || {}),
      [field.field]: Boolean(value),
    },
  }
  patchUserDefaults({ enforced: { [field.section]: { [field.field]: Boolean(value) } } })
    .then(() => {
      emit('toast', t('ui.defaultsUpdated'))
      emit('saved')
    })
    .catch(async (err) => {
      emit('toast', err?.message || t('ui.failedToSaveDefaults'))
      await load(true)
    })
}

function enforceTitle(field) {
  return t('ui.enforceSetting', { setting: field.title })
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="close">{{ t('general.close') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('settings.userDefaults') }}</span>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p class="settings-muted">{{ t('settings.userDefaultsDescription') }}</p>
      <p v-if="lockMessage" class="settings-muted">{{ lockMessage }}</p>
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
            <button type="button" class="btn flat" @click="load()">{{ t('general.retry') }}</button>
          </span>
        </div>
      </BoxedList>

      <template v-else>
        <section v-for="group in sections" :key="group.id" class="settings-dialog-section">
          <h3 class="settings-section-title">{{ group.title }}</h3>
          <BoxedList>
            <template v-for="field in group.fields" :key="`${field.section}.${field.field}`">
              <div v-if="isLocked(field)" class="row">
                <span class="row-text">
                  <span class="row-title">{{ field.title }}</span>
                  <span v-if="field.subtitle" class="row-subtitle">{{ field.subtitle }}</span>
                </span>
                <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
              </div>
              <SwitchRow
                v-else-if="field.kind === 'bool'"
                :model-value="boolValue(field)"
                :title="field.title"
                :subtitle="field.subtitle || ''"
                @update:model-value="setValue(field, $event)"
              />
              <div v-else-if="field.kind === 'select'" class="field-row">
                <span class="field-label">{{ field.title }}</span>
                <select class="entry" :value="stringValue(field)" @change="setValue(field, $event.target.value)">
                  <option v-for="option in field.options" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
                <span v-if="field.subtitle" class="row-subtitle">{{ field.subtitle }}</span>
              </div>
              <div v-else class="row">
                <span class="row-text">
                  <span class="row-title">{{ field.title }}</span>
                  <span v-if="field.subtitle" class="row-subtitle">{{ field.subtitle }}</span>
                </span>
                <span class="row-suffix">
                  <input
                    class="entry settings-number-entry"
                    type="number"
                    :min="field.min"
                    :max="field.max"
                    :value="numberValue(field)"
                    @change="onNumberChange(field, $event)" spellcheck="false" />
                </span>
              </div>

              <div v-if="isLocked(field)" class="row">
                <span class="row-text">
                  <span class="row-title">{{ enforceTitle(field) }}</span>
                </span>
                <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
              </div>
              <SwitchRow
                v-else
                :model-value="isEnforced(field)"
                :title="enforceTitle(field)"
                :subtitle="t('ui.enforceForAllUsers')"
                @update:model-value="setEnforced(field, $event)"
              />
            </template>
          </BoxedList>
        </section>
      </template>
    </div>
  </AdwDialog>
</template>
