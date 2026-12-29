<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AnalyticsPreviewDialog from './AnalyticsPreviewDialog.vue'
import { appState } from '../../store/app.js'
import { getAnalytics, getConfigYaml, getSelf, updateAnalytics, updateSelf } from '../../api/admin.js'
import { copyText } from './helpers.js'
import { uid } from '../../utils/id.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const user = ref({ ...(appState.user || {}) })
const analytics = ref({ enabled: false, ready: false, publishSupported: false })
const loadingUser = ref(false)
const loadingAnalytics = ref(false)
const analyticsBusy = ref(false)
const analyticsError = ref('')
const savingNotifications = ref(false)
const analyticsPreviewOpen = ref(false)

const configOpen = ref(false)
const configLoading = ref(false)
const configError = ref('')
const configText = ref('')
const configDialogRef = ref(null)
const configHeadingId = uid('config-heading')

async function loadUser() {
  loadingUser.value = true
  try {
    const fresh = await getSelf()
    appState.user = { ...(appState.user || {}), ...fresh }
    user.value = { ...fresh }
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToLoadNotificationPreferences'))
  } finally {
    loadingUser.value = false
  }
}

async function loadAnalytics() {
  loadingAnalytics.value = true
  analyticsError.value = ''
  try {
    const data = await getAnalytics()
    analytics.value = {
      enabled: Boolean(data?.enabled),
      ready: Boolean(data?.ready),
      publishSupported: Boolean(data?.publishSupported),
    }
  } catch (err) {
    analyticsError.value = err?.message || t('settings.analyticsLoadFailed')
    emit('toast', analyticsError.value)
  } finally {
    loadingAnalytics.value = false
  }
}

async function toggleNotifications(value) {
  if (savingNotifications.value) return
  savingNotifications.value = true
  try {
    await updateSelf(['disableUpdateNotifications'], { disableUpdateNotifications: value })
    user.value.disableUpdateNotifications = value
    if (appState.user) appState.user.disableUpdateNotifications = value
    emit('toast', t('ui.notificationPreferenceUpdated'))
  } catch (err) {
    user.value.disableUpdateNotifications = !value
    emit('toast', err?.message || t('ui.failedToUpdateNotificationPreference'))
  } finally {
    savingNotifications.value = false
  }
}

async function toggleAnalytics(value) {
  if (analyticsBusy.value) return
  if (!analytics.value.publishSupported) {
    analytics.value.enabled = false
    emit('toast', t('ui.analyticsPublishingUnsupported'))
    return
  }
  analyticsBusy.value = true
  analyticsError.value = ''
  analytics.value.enabled = value
  try {
    const status = await updateAnalytics(value)
    analytics.value = {
      enabled: Boolean(status?.enabled),
      ready: Boolean(status?.ready),
      publishSupported: Boolean(status?.publishSupported),
    }
    emit('toast', value ? t('ui.analyticsEnabledToast') : t('ui.analyticsDisabledToast'))
  } catch (err) {
    analytics.value.enabled = !value
    emit('toast', err?.message || t('settings.analyticsUpdateFailed'))
    await loadAnalytics()
  } finally {
    analyticsBusy.value = false
  }
}

async function loadConfig() {
  configLoading.value = true
  configError.value = ''
  configText.value = ''
  try {
    const data = await getConfigYaml({ full: true, comments: true })
    configText.value = typeof data === 'string' ? data : String(data ?? '')
  } catch (err) {
    configError.value = err?.message || t('ui.failedToLoadConfiguration')
  } finally {
    configLoading.value = false
  }
}

function openConfig() {
  configOpen.value = true
}

watch(configOpen, async (isOpen) => {
  await nextTick()
  if (isOpen) {
    configDialogRef.value?.show()
    loadConfig()
  } else {
    configDialogRef.value?.close()
  }
})

async function copyConfig() {
  if (!configText.value) return
  const ok = await copyText(configText.value)
  emit('toast', ok ? t('ui.configurationCopied') : t('ui.couldNotCopyConfiguration'))
}

onMounted(() => {
  loadUser()
  loadAnalytics()
})
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: t('ui.system') })"
  >
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="system-notifications-title">
        <div class="prefs-group-header">
          <h2 id="system-notifications-title" class="heading prefs-group-title">{{ t('ui.notifications') }}</h2>
        </div>
        <BoxedList>
          <SwitchRow
            :model-value="Boolean(user.disableUpdateNotifications)"
            :title="t('profileSettings.disableUpdateNotifications')"
            :subtitle="t('ui.disableUpdateNotificationsForAccount')"
            @update:model-value="toggleNotifications"
          />
          <div v-if="loadingUser" class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingPreferences') }}</span></span>
          </div>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="system-analytics-title">
        <div class="prefs-group-header">
          <h2 id="system-analytics-title" class="heading prefs-group-title">{{ t('ui.analytics') }}</h2>
        </div>
        <BoxedList>
          <div v-if="loadingAnalytics" class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingAnalyticsSettings') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
          <div v-else-if="analyticsError" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadAnalyticsSettings') }}</span>
              <span class="row-subtitle">{{ analyticsError }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="loadAnalytics">{{ t('general.retry') }}</button>
            </span>
          </div>
          <div v-else-if="!analytics.publishSupported" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.analyticsPublishing') }}</span>
              <span class="row-subtitle">{{ t('ui.analyticsPublishingUnsupportedDescription') }}</span>
            </span>
            <span class="row-suffix"><span class="settings-badge">{{ t('ui.notSupported') }}</span></span>
          </div>
          <SwitchRow
            v-else
            :model-value="analytics.enabled"
            :title="t('ui.enableAnalytics')"
            :subtitle="analytics.ready ? t('ui.analyticsReady') : t('ui.analyticsWaiting')"
            @update:model-value="toggleAnalytics"
          />
        </BoxedList>
        <BoxedList>
          <button type="button" class="row action-row" @click="analyticsPreviewOpen = true">
            <span class="file-icon">
              <AppIcon name="emblem-system" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('ui.analyticsPreview') }}</span>
              <span class="row-subtitle">{{ t('ui.analyticsPreviewDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="system-config-title">
        <div class="prefs-group-header">
          <h2 id="system-config-title" class="heading prefs-group-title">{{ t('ui.configuration') }}</h2>
        </div>
        <BoxedList>
          <button type="button" class="row action-row" @click="openConfig">
            <span class="file-icon">
              <AppIcon name="emblem-system" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('ui.viewConfigurationYaml') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
        </BoxedList>
      </section>
    </div>

    <AdwDialog ref="configDialogRef" :labelledby="configHeadingId" variant="prefs" @cancel="configOpen = false">
      <HeaderBar>
        <template #start>
          <button type="button" class="btn flat" @click="configOpen = false">{{ t('general.close') }}</button>
        </template>
        <template #title>
          <span :id="configHeadingId">{{ t('ui.configuration') }}</span>
        </template>
        <template #end>
          <button type="button" class="btn flat" :disabled="!configText" @click="copyConfig">{{ t('general.copy') }}</button>
        </template>
      </HeaderBar>
      <div class="settings-dialog-scroll">
        <div v-if="configLoading" class="row">
          <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingConfiguration') }}</span></span>
          <span class="row-suffix"><LoadingSpinner size="small" /></span>
        </div>
        <div v-else-if="configError" class="row">
          <span class="row-text">
            <span class="row-title">{{ t('ui.couldNotLoadConfiguration') }}</span>
            <span class="row-subtitle">{{ configError }}</span>
          </span>
          <span class="row-suffix">
            <button type="button" class="btn flat" @click="loadConfig">{{ t('general.retry') }}</button>
          </span>
        </div>
        <pre v-else class="settings-code">{{ configText }}</pre>
      </div>
    </AdwDialog>

    <AnalyticsPreviewDialog
      v-model:open="analyticsPreviewOpen"
      @toast="emit('toast', $event)"
    />
  </div>
</template>
