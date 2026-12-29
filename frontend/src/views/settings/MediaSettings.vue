<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AppIcon from '../../components/AppIcon.vue'
import ShadowRegressionsDialog from './ShadowRegressionsDialog.vue'
import { isAdmin } from '../../store/app.js'
import { getMediaSettings, patchMediaSettings } from '../../api/admin.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const shadowRegressionsOpen = ref(false)

const media = ref(emptyMedia())
const lockedPaths = ref([])
const lockMessage = ref('')
const accelDeviceOptions = ref([])
const autoAccelDevice = ref('')
const encoderBackendOptions = ref([])
const loading = ref(false)
const error = ref('')
const busy = ref(false)

const profileDefs = computed(() => [
  { id: 'quality', label: t('general.quality') },
  { id: 'balanced', label: t('general.balanced') },
  { id: 'datasaver', label: t('general.dataSaver') },
])

function emptyProfile() {
  return { enabled: false, maxResolution: 0, avgBitrateKbps: 0, encoderBackend: '' }
}

function emptyMedia() {
  return {
    convert: { imagePreview: {}, videoPreview: {} },
    debug: false,
    hardwareAcceleration: true,
    accelDevice: 'auto',
    alwaysUseFfmpeg: false,
    alwaysUseOnlyOffice: false,
    transcode: {
      enabled: false,
      maxConcurrentPerUser: 1,
      maxConcurrent: 2,
      cacheMaxSizeMB: 0,
      cacheRetentionH: 24,
      readRate: 2,
      encoderBackend: '',
      profiles: {
        quality: emptyProfile(),
        balanced: emptyProfile(),
        datasaver: emptyProfile(),
      },
    },
  }
}

function normalizeProfile(profile) {
  return {
    enabled: Boolean(profile?.enabled),
    maxResolution: Number(profile?.maxResolution) || 0,
    avgBitrateKbps: Number(profile?.avgBitrateKbps) || 0,
    encoderBackend: profile?.encoderBackend || '',
  }
}

function normalizeMedia(data) {
  const base = emptyMedia()
  const transcode = data?.transcode || {}
  const convert = data?.convert || {}
  return {
    convert: {
      imagePreview: { ...(convert.imagePreview || {}) },
      videoPreview: { ...(convert.videoPreview || {}) },
    },
    debug: Boolean(data?.debug),
    hardwareAcceleration: data?.hardwareAcceleration !== undefined ? Boolean(data.hardwareAcceleration) : base.hardwareAcceleration,
    accelDevice: data?.accelDevice || 'auto',
    alwaysUseFfmpeg: Boolean(data?.alwaysUseFfmpeg),
    alwaysUseOnlyOffice: Boolean(data?.alwaysUseOnlyOffice),
    transcode: {
      ...base.transcode,
      ...transcode,
      enabled: Boolean(transcode.enabled),
      maxConcurrentPerUser: Number(transcode.maxConcurrentPerUser) || base.transcode.maxConcurrentPerUser,
      maxConcurrent: Number(transcode.maxConcurrent) || base.transcode.maxConcurrent,
      cacheMaxSizeMB: Number.isFinite(Number(transcode.cacheMaxSizeMB)) ? Number(transcode.cacheMaxSizeMB) : base.transcode.cacheMaxSizeMB,
      cacheRetentionH: Number(transcode.cacheRetentionH) || base.transcode.cacheRetentionH,
      readRate: Number(transcode.readRate) || base.transcode.readRate,
      encoderBackend: transcode.encoderBackend || '',
      profiles: {
        quality: normalizeProfile(transcode.profiles?.quality),
        balanced: normalizeProfile(transcode.profiles?.balanced),
        datasaver: normalizeProfile(transcode.profiles?.datasaver),
      },
    },
  }
}

function applyResponse(data) {
  media.value = normalizeMedia(data)
  lockedPaths.value = Array.isArray(data?.lockedFromConfigPaths) ? data.lockedFromConfigPaths : []
  lockMessage.value = data?.lockMessage || ''
  accelDeviceOptions.value = Array.isArray(data?.accelDeviceOptions) ? data.accelDeviceOptions : []
  autoAccelDevice.value = typeof data?.autoAccelDevice === 'string' ? data.autoAccelDevice : ''
  encoderBackendOptions.value = Array.isArray(data?.encoderBackendOptions) ? data.encoderBackendOptions : []
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    applyResponse(await getMediaSettings())
  } catch (err) {
    error.value = err?.message || t('ui.couldNotLoadMediaSettings')
    emit('toast', error.value)
  } finally {
    loading.value = false
  }
}

function isLocked(path) {
  return lockedPaths.value.includes(path)
}

function getByPath(target, path) {
  return path.split('.').reduce((node, part) => (node ? node[part] : undefined), target)
}

function setByPath(target, path, value) {
  const parts = path.split('.')
  let node = target
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!node[parts[i]] || typeof node[parts[i]] !== 'object') node[parts[i]] = {}
    node = node[parts[i]]
  }
  node[parts[parts.length - 1]] = value
}

function nestedPatch(path, value) {
  const parts = path.split('.')
  const root = {}
  let node = root
  parts.forEach((part, index) => {
    if (index === parts.length - 1) node[part] = value
    else {
      node[part] = {}
      node = node[part]
    }
  })
  return root
}

async function applyLeaf(path, value) {
  if (isLocked(path)) {
    emit('toast', lockMessage.value || t('ui.lockedFromConfigFile'))
    return
  }
  if (busy.value) return
  busy.value = true
  setByPath(media.value, path, value)
  try {
    const data = await patchMediaSettings(nestedPatch(path, value))
    applyResponse(data)
    emit('toast', t('ui.mediaSettingsUpdated'))
  } catch (err) {
    emit('toast', err?.message || t('media.updateFailed'))
    try {
      applyResponse(await getMediaSettings())
    } catch {
      // ignore reload failure
    }
  } finally {
    busy.value = false
  }
}

function onNumberChange(path, event, { integer = false } = {}) {
  let value = Number(event.target.value)
  if (!Number.isFinite(value) || value < 0) value = 0
  if (integer) value = Math.round(value)
  applyLeaf(path, value)
}

function onProfileBackendChange(profileId, event) {
  applyLeaf(`transcode.profiles.${profileId}.encoderBackend`, event.target.value)
}

const accelOptions = computed(() => {
  const options = [
    {
      value: 'auto',
      label: autoAccelDevice.value
        ? t('ui.autoWithValue', { value: autoAccelDevice.value })
        : t('ui.autoFallback'),
    },
  ]
  for (const option of accelDeviceOptions.value) {
    options.push({ value: option.id, label: option.label || option.id })
  }
  if (media.value.accelDevice && !options.some((option) => option.value === media.value.accelDevice)) {
    options.push({ value: media.value.accelDevice, label: media.value.accelDevice })
  }
  return options
})

const backendOptions = computed(() => [
  { value: '', label: t('ui.autoDefault') },
  ...encoderBackendOptions.value.map((option) => ({
    value: option.id,
    label: option.label || option.id,
  })),
])

const imagePreviewKeys = computed(() => Object.keys(media.value.convert?.imagePreview || {}))
const videoPreviewKeys = computed(() => Object.keys(media.value.convert?.videoPreview || {}))

onMounted(load)
</script>

<template>
  <div class="prefs-page" id="main-view" role="tabpanel" :aria-label="t('ui.settingsAriaLabel', { name: t('general.media') })">
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="media-title">
        <div class="prefs-group-header">
          <h2 id="media-title" class="heading prefs-group-title">{{ t('general.media') }}</h2>
          <p class="prefs-group-desc">{{ t('ui.mediaSettingsDescription') }}</p>
          <p v-if="lockMessage" class="prefs-group-desc">{{ lockMessage }}</p>
        </div>

        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingMediaSettings') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadMediaSettings') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-if="isLocked('accelDevice') || isLocked('hardwareAcceleration')" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.accelDevice') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfigurationWithValue', { value: media.accelDevice }) }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
          </div>
          <ComboRow
            v-else
            :model-value="media.accelDevice || 'auto'"
            :options="accelOptions"
            :title="t('media.accelDevice')"
            :subtitle="t('media.accelDeviceDescription')"
            @update:model-value="applyLeaf('accelDevice', $event)"
          />
          <div v-if="isLocked('hardwareAcceleration')" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.hardwareAcceleration') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
          </div>
          <SwitchRow
            v-else
            v-model="media.hardwareAcceleration"
            :title="t('ui.hardwareAcceleration')"
            :subtitle="t('ui.hardwareAccelerationDescription')"
            @update:model-value="applyLeaf('hardwareAcceleration', $event)"
          />
          <div v-if="isLocked('alwaysUseFfmpeg')" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.alwaysUseFfmpeg') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
          </div>
          <SwitchRow
            v-else
            v-model="media.alwaysUseFfmpeg"
            :title="t('media.alwaysUseFfmpeg')"
            :subtitle="t('media.alwaysUseFfmpegDescription')"
            @update:model-value="applyLeaf('alwaysUseFfmpeg', $event)"
          />
          <div v-if="isLocked('alwaysUseOnlyOffice')" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.alwaysUseOffice') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
          </div>
          <SwitchRow
            v-else
            v-model="media.alwaysUseOnlyOffice"
            :title="t('media.alwaysUseOffice')"
            :subtitle="t('media.alwaysUseOfficeDescription')"
            @update:model-value="applyLeaf('alwaysUseOnlyOffice', $event)"
          />
          <div v-if="isLocked('debug')" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.debug') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
          </div>
          <SwitchRow
            v-else
            v-model="media.debug"
            :title="t('media.debug')"
            :subtitle="t('media.debugDescription')"
            @update:model-value="applyLeaf('debug', $event)"
          />
        </BoxedList>
      </section>

      <section v-if="!loading && !error" class="prefs-group" aria-labelledby="media-convert-title">
        <div class="prefs-group-header">
          <h2 id="media-convert-title" class="heading prefs-group-title">{{ t('ui.imageVideoConversion') }}</h2>
        </div>
        <BoxedList v-if="!imagePreviewKeys.length && !videoPreviewKeys.length">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.noConversionFormatsAvailable') }}</span></span>
          </div>
        </BoxedList>
        <BoxedList v-else>
          <template v-for="key in imagePreviewKeys" :key="`image-${key}`">
            <div v-if="isLocked(`convert.imagePreview.${key}`)" class="row">
              <span class="row-text">
                <span class="row-title">{{ t('ui.imageFormatLabel', { format: key }) }}</span>
                <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
              </span>
              <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
            </div>
            <SwitchRow
              v-else
              :model-value="Boolean(media.convert.imagePreview[key])"
              :title="t('ui.imageFormatLabel', { format: key })"
              :subtitle="t('ui.allowImageConversion')"
              @update:model-value="applyLeaf(`convert.imagePreview.${key}`, $event)"
            />
          </template>
          <template v-for="key in videoPreviewKeys" :key="`video-${key}`">
            <div v-if="isLocked(`convert.videoPreview.${key}`)" class="row">
              <span class="row-text">
                <span class="row-title">{{ t('ui.videoFormatLabel', { format: key }) }}</span>
                <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
              </span>
              <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
            </div>
            <SwitchRow
              v-else
              :model-value="Boolean(media.convert.videoPreview[key])"
              :title="t('ui.videoFormatLabel', { format: key })"
              :subtitle="t('ui.allowVideoConversion')"
              @update:model-value="applyLeaf(`convert.videoPreview.${key}`, $event)"
            />
          </template>
        </BoxedList>
      </section>

      <section v-if="!loading && !error" class="prefs-group" aria-labelledby="media-transcode-title">
        <div class="prefs-group-header">
          <h2 id="media-transcode-title" class="heading prefs-group-title">{{ t('media.transcode') }}</h2>
        </div>
        <BoxedList>
          <div v-if="isLocked('transcode.enabled')" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeEnabled') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
          </div>
          <SwitchRow
            v-else
            v-model="media.transcode.enabled"
            :title="t('media.transcodeEnabled')"
            :subtitle="t('media.transcodeEnabledDescription')"
            @update:model-value="applyLeaf('transcode.enabled', $event)"
          />
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeMaxConcurrentPerUser') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeMaxConcurrentPerUserHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="1"
                :value="media.transcode.maxConcurrentPerUser"
                :disabled="isLocked('transcode.maxConcurrentPerUser')"
                @change="onNumberChange('transcode.maxConcurrentPerUser', $event, { integer: true })" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeMaxConcurrent') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeMaxConcurrentHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="1"
                :value="media.transcode.maxConcurrent"
                :disabled="isLocked('transcode.maxConcurrent')"
                @change="onNumberChange('transcode.maxConcurrent', $event, { integer: true })" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeCacheMaxSizeMB') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeCacheMaxSizeMBHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="0"
                :value="media.transcode.cacheMaxSizeMB"
                :disabled="isLocked('transcode.cacheMaxSizeMB')"
                @change="onNumberChange('transcode.cacheMaxSizeMB', $event, { integer: true })" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeCacheRetentionH') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeCacheRetentionHHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="1"
                :value="media.transcode.cacheRetentionH"
                :disabled="isLocked('transcode.cacheRetentionH')"
                @change="onNumberChange('transcode.cacheRetentionH', $event, { integer: true })" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeReadRate') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeReadRateHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="1"
                step="0.5"
                :value="media.transcode.readRate"
                :disabled="isLocked('transcode.readRate')"
                @change="onNumberChange('transcode.readRate', $event)" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.encoderBackend') }}</span>
              <span class="row-subtitle">{{ t('ui.defaultEncoderBackendDescription') }}</span>
            </span>
            <span class="row-suffix">
              <select
                class="entry settings-select-entry"
                :value="media.transcode.encoderBackend"
                :disabled="isLocked('transcode.encoderBackend')"
                @change="applyLeaf('transcode.encoderBackend', $event.target.value)"
              >
                <option v-for="option in backendOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </span>
          </div>
        </BoxedList>
      </section>

      <section v-if="!loading && !error" class="prefs-group" aria-labelledby="media-profiles-title">
        <div class="prefs-group-header">
          <h2 id="media-profiles-title" class="heading prefs-group-title">{{ t('ui.transcodeProfiles') }}</h2>
          <p class="prefs-group-desc">{{ t('ui.transcodeProfilesDescription') }}</p>
        </div>
        <BoxedList v-for="profile in profileDefs" :key="profile.id">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.profileTitle', { name: profile.label }) }}</span>
              <span class="row-subtitle">{{ t('ui.profileEnabledInMenu') }}</span>
            </span>
            <span class="row-suffix">
              <span v-if="isLocked(`transcode.profiles.${profile.id}.enabled`)" class="settings-badge">{{ t('ui.locked') }}</span>
            </span>
          </div>
          <div v-if="isLocked(`transcode.profiles.${profile.id}.enabled`)" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('general.enabled') }}</span>
              <span class="row-subtitle">{{ t('ui.lockedFromConfiguration') }}</span>
            </span>
          </div>
          <SwitchRow
            v-else
            :model-value="Boolean(media.transcode.profiles[profile.id]?.enabled)"
            :title="t('ui.profileEnabledTitle', { name: profile.label })"
            :subtitle="t('media.transcodeProfileEnabledDescription')"
            @update:model-value="applyLeaf(`transcode.profiles.${profile.id}.enabled`, $event)"
          />
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeProfileMaxResolution') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeProfileMaxResolutionHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="0"
                :value="media.transcode.profiles[profile.id]?.maxResolution || 0"
                :disabled="isLocked(`transcode.profiles.${profile.id}.maxResolution`)"
                @change="onNumberChange(`transcode.profiles.${profile.id}.maxResolution`, $event, { integer: true })" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.transcodeProfileAvgBitrate') }}</span>
              <span class="row-subtitle">{{ t('media.transcodeProfileAvgBitrateHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                class="entry settings-number-entry"
                type="number"
                min="0"
                :value="media.transcode.profiles[profile.id]?.avgBitrateKbps || 0"
                :disabled="isLocked(`transcode.profiles.${profile.id}.avgBitrateKbps`)"
                @change="onNumberChange(`transcode.profiles.${profile.id}.avgBitrateKbps`, $event, { integer: true })" spellcheck="false" />
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.encoderBackend') }}</span>
              <span class="row-subtitle">{{ t('ui.encoderBackendOverride') }}</span>
            </span>
            <span class="row-suffix">
              <select
                class="entry settings-select-entry"
                :value="media.transcode.profiles[profile.id]?.encoderBackend || ''"
                :disabled="isLocked(`transcode.profiles.${profile.id}.encoderBackend`)"
                @change="onProfileBackendChange(profile.id, $event)"
              >
                <option v-for="option in backendOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </span>
          </div>
        </BoxedList>
      </section>

      <section v-if="isAdmin()" class="prefs-group" aria-labelledby="media-shadow-title">
        <div class="prefs-group-header">
          <h2 id="media-shadow-title" class="heading prefs-group-title">{{ t('media.shadowRegressions') }}</h2>
        </div>
        <BoxedList>
          <button type="button" class="row action-row" @click="shadowRegressionsOpen = true">
            <span class="file-icon">
              <AppIcon name="emblem-system" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('media.shadowRegressionsView') }}</span>
              <span class="row-subtitle">{{ t('media.shadowRegressionsViewDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
        </BoxedList>
      </section>
    </div>

    <ShadowRegressionsDialog
      v-model:open="shadowRegressionsOpen"
      @toast="emit('toast', $event)"
    />
  </div>
</template>
