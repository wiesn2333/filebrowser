<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BoxedList from '../../components/BoxedList.vue'
import SpinRow from '../../components/SpinRow.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import { appState } from '../../store/app.js'
import { getSelf, updateSelf } from '../../api/admin.js'
import { cloneDeep } from './helpers.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const user = ref(cloneDeep(appState.user || {}))

async function load() {
  try {
    const fresh = await getSelf()
    appState.user = { ...(appState.user || {}), ...fresh }
    user.value = cloneDeep(fresh)
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToLoadProfileSettings'))
  }
}

async function saveFields(which, data, message = t('settings.settingsUpdated')) {
  try {
    await updateSelf(which, data)
    for (const key of which) {
      user.value[key] = data[key]
      if (appState.user) appState.user[key] = data[key]
    }
    if (message) emit('toast', message)
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToUpdateSettings'))
    try {
      const fresh = await getSelf()
      appState.user = { ...(appState.user || {}), ...fresh }
      user.value = cloneDeep(fresh)
    } catch {
      // ignore refresh failure
    }
  }
}

function toggleFileLoading(key, value) {
  const next = { ...(user.value.fileLoading || {}), [key]: value }
  saveFields(['fileLoading'], { fileLoading: next })
}

function setFileLoadingNumber(key, value) {
  const next = { ...(user.value.fileLoading || {}), [key]: Number(value) || 0 }
  saveFields(['fileLoading'], { fileLoading: next })
}

function fileLoadingNumber(key, fallback = 0) {
  const value = user.value.fileLoading?.[key]
  return Number.isFinite(Number(value)) ? Number(value) : fallback
}

onMounted(load)
</script>

<template>
  <div class="prefs-page" id="main-view" role="tabpanel" :aria-label="t('ui.uploadsAndDownloads')">
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="profile-loading-title">
        <div class="prefs-group-header">
          <h2 id="profile-loading-title" class="heading prefs-group-title">{{ t('ui.uploadsAndDownloads') }}</h2>
        </div>
        <BoxedList>
          <SpinRow
            :model-value="fileLoadingNumber('maxConcurrentUpload', 3)"
            :min="1"
            :max="64"
            :title="t('fileLoading.maxConcurrentUpload')"
            :subtitle="t('fileLoading.maxConcurrentUploadHelp')"
            @update:model-value="setFileLoadingNumber('maxConcurrentUpload', $event)"
          />
          <SpinRow
            :model-value="fileLoadingNumber('uploadChunkSizeMb', 5)"
            :min="1"
            :max="1024"
            :title="t('fileLoading.uploadChunkSizeMb')"
            :subtitle="t('fileLoading.uploadChunkSizeMbHelp')"
            @update:model-value="setFileLoadingNumber('uploadChunkSizeMb', $event)"
          />
          <SpinRow
            :model-value="fileLoadingNumber('downloadChunkSizeMb', 5)"
            :min="1"
            :max="1024"
            :title="t('fileLoading.downloadChunkSizeMb')"
            :subtitle="t('fileLoading.downloadChunkSizeMbHelp')"
            @update:model-value="setFileLoadingNumber('downloadChunkSizeMb', $event)"
          />
          <SpinRow
            :model-value="fileLoadingNumber('uploadStallTimeoutSeconds', 10)"
            :min="0"
            :max="600"
            :title="t('fileLoading.uploadStallTimeoutSeconds')"
            :subtitle="t('fileLoading.uploadStallTimeoutSecondsHelp')"
            @update:model-value="setFileLoadingNumber('uploadStallTimeoutSeconds', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.fileLoading?.preserveModTime)"
            :title="t('fileLoading.preserveModTime')"
            @update:model-value="toggleFileLoading('preserveModTime', $event)"
          />
        </BoxedList>
      </section>
    </div>
  </div>
</template>
