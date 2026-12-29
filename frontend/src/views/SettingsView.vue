<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusPage from '../components/StatusPage.vue'
import { appState } from '../store/app.js'
import AppearanceSettings from './settings/AppearanceSettings.vue'
import TransferSettings from './settings/TransferSettings.vue'
import AccountSettings from './settings/AccountSettings.vue'
import UsersSettings from './settings/UsersSettings.vue'
import AccessSettings from './settings/AccessSettings.vue'
import GroupsSettings from './settings/GroupsSettings.vue'
import SharesSettings from './settings/SharesSettings.vue'
import ApiSettings from './settings/ApiSettings.vue'
import MediaSettings from './settings/MediaSettings.vue'
import QuotasSettings from './settings/QuotasSettings.vue'
import SystemSettings from './settings/SystemSettings.vue'

const props = defineProps({
  category: { type: String, default: 'appearance' },
  theme: { type: String, default: 'system' },
  accent: { type: String, default: 'blue' },
})

const emit = defineEmits(['update:theme', 'update:accent', 'toast', 'logout'])
const { t } = useI18n()

const categoryLabelKeys = {
  appearance: 'ui.appearanceAndBehavior',
  fileLoading: 'ui.uploadsAndDownloads',
  account: 'ui.account',
  users: 'general.users',
  access: 'general.access',
  groups: 'general.groups',
  shares: 'ui.shares',
  quotas: 'ui.folderQuotas',
  media: 'general.media',
  system: 'ui.system',
}
const categoryLabel = computed(() => {
  const key = categoryLabelKeys[props.category]
  if (key) return t(key)
  if (props.category === 'api') return 'API'
  return props.category
})
const ariaLabel = computed(() => t('ui.settingsAriaLabel', { name: categoryLabel.value }))
const adminAccess = computed(() => Boolean(appState.user?.permissions?.admin))
const shareAccess = computed(() => Boolean(appState.user?.permissions?.share))
const apiAccess = computed(() => Boolean(appState.user?.permissions?.api))
</script>

<template>
  <AppearanceSettings
    v-if="props.category === 'appearance'"
    :theme="props.theme"
    :accent="props.accent"
    @update:theme="emit('update:theme', $event)"
    @update:accent="emit('update:accent', $event)"
    @toast="emit('toast', $event)"
  />

  <TransferSettings
    v-else-if="props.category === 'fileLoading'"
    @toast="emit('toast', $event)"
  />

  <AccountSettings
    v-else-if="props.category === 'account'"
    @toast="emit('toast', $event)"
    @logout="emit('logout')"
  />

  <UsersSettings
    v-else-if="props.category === 'users' && adminAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'users'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.administratorRequired')" :description="t('ui.adminRequiredManageUsers')" />
    </div>
  </div>

  <AccessSettings
    v-else-if="props.category === 'access' && adminAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'access'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.administratorRequired')" :description="t('ui.adminRequiredManageAccessRules')" />
    </div>
  </div>

  <GroupsSettings
    v-else-if="props.category === 'groups' && adminAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'groups'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.administratorRequired')" :description="t('ui.adminRequiredManageGroups')" />
    </div>
  </div>

  <SharesSettings
    v-else-if="props.category === 'shares' && shareAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'shares'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.sharePermissionRequired')" :description="t('ui.sharePermissionRequiredDescription')" />
    </div>
  </div>

  <QuotasSettings
    v-else-if="props.category === 'quotas' && adminAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'quotas'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.administratorRequired')" :description="t('ui.adminRequiredManageQuotas')" />
    </div>
  </div>

  <ApiSettings
    v-else-if="props.category === 'api' && apiAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'api'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.apiPermissionRequired')" :description="t('ui.apiPermissionRequiredDescription')" />
    </div>
  </div>

  <MediaSettings
    v-else-if="props.category === 'media' && adminAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'media'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.administratorRequired')" :description="t('ui.adminRequiredManageMedia')" />
    </div>
  </div>

  <SystemSettings
    v-else-if="props.category === 'system' && adminAccess"
    @toast="emit('toast', $event)"
  />
  <div v-else-if="props.category === 'system'" class="prefs-page" id="main-view" role="tabpanel" :aria-label="ariaLabel">
    <div class="status-wrapper">
      <StatusPage icon="dialog-warning" :title="t('ui.administratorRequired')" :description="t('ui.adminRequiredManageSystem')" />
    </div>
  </div>

  <AppearanceSettings
    v-else
    :theme="props.theme"
    :accent="props.accent"
    @update:theme="emit('update:theme', $event)"
    @update:accent="emit('update:accent', $event)"
    @toast="emit('toast', $event)"
  />
</template>
