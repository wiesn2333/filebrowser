<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import PasswordPrompt from './PasswordPrompt.vue'
import { createUser, getGroupsWithMembers, getUserGroups, saveUserGroups, updateUser } from '../../api/admin.js'
import { globalVars } from '../../config.js'
import { uid } from '../../utils/id.js'
import { isPasswordPromptError } from './helpers.js'
import { useProtectedAction } from './useProtectedAction.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  user: { type: Object, default: null },
  sources: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const headingId = uid('user-edit-heading')
const dialogRef = ref(null)
const { t } = useI18n()

const form = reactive({
  username: '',
  password: '',
  loginMethod: 'password',
  permissions: { admin: false, share: false, api: false, realtime: false },
  lockPassword: false,
  requirePasswordChange: false,
  disableSettings: false,
  allowCustomShareURL: false,
  maxConcurrentTranscodes: 1,
  scopes: [],
})
const scopes = ref([])
const allGroups = ref([])
const selectedGroups = ref([])
const originalGroups = ref([])
const groupsLoaded = ref(false)
const groupsLoading = ref(false)
const busy = ref(false)
const error = ref('')

const isEdit = computed(() => Boolean(props.user?.username))

const loginMethods = computed(() => {
  const options = []
  const add = (value, label) => {
    if (!options.some((item) => item.value === value)) options.push({ value, label })
  }
  if (globalVars.passwordAvailable !== false) add('password', t('general.password'))
  if (globalVars.oidcAvailable) add('oidc', 'OIDC')
  if (globalVars.proxyAvailable) add('proxy', 'Proxy')
  if (globalVars.ldapAvailable) add('ldap', 'LDAP')
  if (globalVars.jwtAvailable) add('jwt', 'JWT')
  if (!options.length) add('password', t('general.password'))
  return options
})

function showError(message) {
  error.value = message
  emit('toast', message)
}

const { passwordOpen, passwordBusy, passwordError, run, submitPassword, cancelPassword } =
  useProtectedAction(showError)

function defaultPermissions() {
  return { view: true, download: true, modify: false, create: false, delete: false }
}

function buildScopeRows(user) {
  const existing = Array.isArray(user?.scopes) ? user.scopes : []
  return props.sources.map((source, index) => {
    const match = existing.find((scope) => scope.name === source.name)
    const perms = match?.permissions || {}
    const limitBytes = Number(match?.quota?.limitBytes) || 0
    return {
      name: source.name,
      enabled: Boolean(match) || (!user && index === 0 && props.sources.length > 0),
      scope: match?.scope || '/',
      permissions: {
        view: match ? Boolean(perms.view) : true,
        download: match ? Boolean(perms.download) : true,
        modify: Boolean(perms.modify),
        create: Boolean(perms.create),
        delete: Boolean(perms.delete),
      },
      quotaId: match?.quota?.id || '',
      quotaEnabled: limitBytes > 0,
      limitMB: limitBytes > 0 ? Math.max(0.01, Math.round((limitBytes / (1024 * 1024)) * 100) / 100) : 1024,
      meter: match?.quota?.meter || 'index_scope',
    }
  })
}

async function loadGroups() {
  groupsLoading.value = true
  groupsLoaded.value = false
  try {
    const res = await getGroupsWithMembers()
    allGroups.value = Array.isArray(res?.groups) ? res.groups : []
    let memberGroups = []
    if (isEdit.value) {
      const userGroups = await getUserGroups(props.user.username)
      memberGroups = Array.isArray(userGroups?.groups) ? userGroups.groups : []
    }
    selectedGroups.value = [...memberGroups]
    originalGroups.value = [...memberGroups]
    groupsLoaded.value = true
  } catch {
    allGroups.value = []
    selectedGroups.value = []
    originalGroups.value = []
    groupsLoaded.value = false
  } finally {
    groupsLoading.value = false
  }
}

function resetForm() {
  const user = props.user || {}
  const perms = user.permissions || {}
  form.username = user.username || ''
  form.password = ''
  form.loginMethod = user.loginMethod || loginMethods.value[0]?.value || 'password'
  form.permissions = {
    admin: Boolean(perms.admin),
    share: Boolean(perms.share),
    api: Boolean(perms.api),
    realtime: Boolean(perms.realtime),
  }
  form.lockPassword = Boolean(user.lockPassword)
  form.requirePasswordChange = Boolean(user.requirePasswordChange)
  form.disableSettings = Boolean(user.disableSettings)
  form.allowCustomShareURL = Boolean(user.allowCustomShareURL)
  form.maxConcurrentTranscodes = Math.max(1, Number(user.maxConcurrentTranscodes) || 1)
  scopes.value = buildScopeRows(props.user)
  error.value = ''
  busy.value = false
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      resetForm()
      dialogRef.value?.show()
      loadGroups()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function close() {
  if (busy.value) return
  emit('update:open', false)
}

function buildScopePayload() {
  return scopes.value
    .filter((scope) => scope.enabled)
    .map((scope) => {
      const entry = {
        name: scope.name,
        scope: String(scope.scope || '').trim() || '/',
        permissions: {
          view: Boolean(scope.permissions.view),
          download: Boolean(scope.permissions.download),
          modify: Boolean(scope.permissions.modify),
          create: Boolean(scope.permissions.create),
          delete: Boolean(scope.permissions.delete),
        },
      }
      if (scope.quotaEnabled && Number(scope.limitMB) > 0) {
        entry.quota = {
          id: scope.quotaId || '',
          limitBytes: Math.round(Number(scope.limitMB) * 1024 * 1024),
          meter: scope.meter || 'index_scope',
        }
      }
      return entry
    })
}

function sortedNames(list) {
  return [...(list || [])].sort().join('\u0000')
}

async function performSave(actorPassword) {
  if (busy.value) return
  const username = String(form.username || '').trim()
  if (!isEdit.value && !username) {
    showError(t('ui.usernameRequired'))
    return
  }
  if (!isEdit.value && form.loginMethod === 'password' && !form.password) {
    showError(t('ui.passwordRequiredForLogin'))
    return
  }
  busy.value = true
  error.value = ''
  try {
    const scopePayload = buildScopePayload()
    const common = {
      loginMethod: form.loginMethod,
      permissions: { ...form.permissions },
      scopes: scopePayload,
      lockPassword: Boolean(form.lockPassword),
      requirePasswordChange: Boolean(form.requirePasswordChange),
      disableSettings: Boolean(form.disableSettings),
      allowCustomShareURL: Boolean(form.allowCustomShareURL),
      maxConcurrentTranscodes: Math.max(1, Number(form.maxConcurrentTranscodes) || 1),
    }
    if (isEdit.value) {
      const which = [
        'loginMethod',
        'permissions',
        'scopes',
        'lockPassword',
        'requirePasswordChange',
        'disableSettings',
        'allowCustomShareURL',
        'maxConcurrentTranscodes',
      ]
      const data = { ...common }
      if (form.password) {
        which.push('password')
        data.password = form.password
      }
      await updateUser(props.user.username, which, data, actorPassword)
    } else {
      const payload = {
        username,
        password: form.password || '',
        ...common,
      }
      await createUser(payload, actorPassword)
    }
    if (groupsLoaded.value && (isEdit.value || selectedGroups.value.length > 0)) {
      if (!isEdit.value || sortedNames(selectedGroups.value) !== sortedNames(originalGroups.value)) {
        await saveUserGroups(isEdit.value ? props.user.username : username, selectedGroups.value)
      }
    }
    emit('saved')
    emit('toast', isEdit.value ? t('settings.userUpdated') : t('ui.userCreated'))
    emit('update:open', false)
  } finally {
    busy.value = false
  }
}

async function save() {
  const username = String(form.username || '').trim()
  if (!isEdit.value && !username) {
    showError(t('ui.usernameRequired'))
    return
  }
  if (!isEdit.value && form.loginMethod === 'password' && !form.password) {
    showError(t('ui.passwordRequiredForLogin'))
    return
  }
  try {
    await run(performSave)
  } catch (err) {
    if (isPasswordPromptError(err)) return
    showError(err?.message || t('ui.failedToSaveUser'))
  }
}

function onPasswordOpenChange(value) {
  if (!value) cancelPassword()
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="busy" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ isEdit ? t('ui.editUser', { username: props.user.username }) : t('general.newUser') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="busy" @click="save">
          {{ busy ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('ui.account') }}</h3>
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('general.username') }}</span>
            <input
              v-model="form.username"
              class="entry"
              type="text"
              autocomplete="off"
              :placeholder="t('general.username')"
              :disabled="isEdit" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('settings.loginMethod') }}</span>
            <select v-model="form.loginMethod" class="entry">
              <option v-for="method in loginMethods" :key="method.value" :value="method.value">
                {{ method.label }}
              </option>
            </select>
          </label>
          <label class="field-row">
            <span class="field-label">{{ isEdit ? t('ui.newPasswordOptional') : t('general.password') }}</span>
            <input
              v-model="form.password"
              class="entry"
              type="password"
              autocomplete="new-password"
              :placeholder="isEdit ? t('ui.leaveBlankKeepCurrentPassword') : t('general.password')" spellcheck="false" />
          </label>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('media.maxConcurrentTranscodes') }}</span>
              <span class="row-subtitle">{{ t('media.maxConcurrentTranscodesHelp') }}</span>
            </span>
            <span class="row-suffix">
              <input
                v-model.number="form.maxConcurrentTranscodes"
                class="entry settings-number-entry"
                type="number"
                min="1"
                max="100" spellcheck="false" />
            </span>
          </div>
        </BoxedList>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('general.permissions') }}</h3>
        <BoxedList>
          <SwitchRow v-model="form.permissions.admin" :title="t('settings.permissions.admin')" :subtitle="t('ui.permissionAdminFullDescription')" />
          <SwitchRow v-model="form.permissions.share" :title="t('general.share')" :subtitle="t('ui.permissionShareDescription')" />
          <SwitchRow v-model="form.permissions.api" :title="t('api.title')" :subtitle="t('ui.permissionApiTokensDescription')" />
          <SwitchRow v-model="form.permissions.realtime" :title="t('ui.realtimeUpdates')" :subtitle="t('ui.permissionRealtimeUpdatesDescription')" />
        </BoxedList>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('profileSettings.accountOptions') }}</h3>
        <BoxedList>
          <SwitchRow v-model="form.lockPassword" :title="t('ui.lockPassword')" :subtitle="t('settings.lockPassword')" />
          <SwitchRow v-model="form.requirePasswordChange" :title="t('ui.requirePasswordChangeTitle')" :subtitle="t('ui.requirePasswordChangeDescription')" />
          <SwitchRow v-model="form.disableSettings" :title="t('ui.disableSettings')" :subtitle="t('ui.disableSettingsDescription')" />
          <SwitchRow v-model="form.allowCustomShareURL" :title="t('ui.allowCustomShareUrls')" :subtitle="t('ui.allowCustomShareUrlsDescription')" />
        </BoxedList>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('ui.sourceScopes') }}</h3>
        <p v-if="!scopes.length" class="settings-muted">{{ t('ui.noSourcesForScopes') }}</p>
        <div v-for="scope in scopes" :key="scope.name" class="settings-scope-card">
          <label class="settings-check-row settings-scope-header">
            <input v-model="scope.enabled" type="checkbox" spellcheck="false" />
            <span class="row-text">
              <span class="row-title">{{ scope.name }}</span>
              <span class="row-subtitle">{{ scope.enabled ? t('ui.scopePathValue', { path: scope.scope || '/' }) : t('ui.noAccess') }}</span>
            </span>
          </label>
          <div v-if="scope.enabled" class="settings-scope-body">
            <label class="field-row">
              <span class="field-label">{{ t('settings.scopePath') }}</span>
              <input v-model="scope.scope" class="entry" type="text" placeholder="/" spellcheck="false" />
            </label>
            <div class="settings-subsection">
              <span class="field-label">{{ t('ui.filePermissions') }}</span>
              <div class="settings-check-group">
                <label class="settings-check-inline"><input v-model="scope.permissions.view" type="checkbox" spellcheck="false" /> {{ t('ui.view') }}</label>
                <label class="settings-check-inline"><input v-model="scope.permissions.download" type="checkbox" spellcheck="false" /> {{ t('general.download') }}</label>
                <label class="settings-check-inline"><input v-model="scope.permissions.modify" type="checkbox" spellcheck="false" /> {{ t('ui.modify') }}</label>
                <label class="settings-check-inline"><input v-model="scope.permissions.create" type="checkbox" spellcheck="false" /> {{ t('general.create') }}</label>
                <label class="settings-check-inline"><input v-model="scope.permissions.delete" type="checkbox" spellcheck="false" /> {{ t('general.delete') }}</label>
              </div>
            </div>
            <div class="settings-subsection">
              <label class="settings-check-inline">
                <input v-model="scope.quotaEnabled" type="checkbox" spellcheck="false" /> {{ t('ui.storageLimit') }}
              </label>
              <div v-if="scope.quotaEnabled" class="settings-inline-fields">
                <label class="settings-inline-field">
                  <span class="field-label">{{ t('ui.limitMb') }}</span>
                  <input v-model.number="scope.limitMB" class="entry settings-number-entry" type="number" min="0.01" step="1" spellcheck="false" />
                </label>
                <label class="settings-inline-field">
                  <span class="field-label">{{ t('ui.usageCounting') }}</span>
                  <select v-model="scope.meter" class="entry">
                    <option value="index_scope">{{ t('quotas.meterIndexScope') }}</option>
                    <option value="accounted">{{ t('quotas.meterAccounted') }}</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('general.groups') }}</h3>
        <p v-if="groupsLoading" class="settings-muted">{{ t('ui.loadingGroups') }}</p>
        <p v-else-if="!allGroups.length" class="settings-muted">{{ t('ui.noGroupsDefined') }}</p>
        <BoxedList v-else>
          <label v-for="group in allGroups" :key="group" class="settings-check-row">
            <input v-model="selectedGroups" type="checkbox" :value="group" spellcheck="false" />
            <span class="row-text"><span class="row-title">{{ group }}</span></span>
          </label>
        </BoxedList>
      </section>
    </div>
  </AdwDialog>

  <PasswordPrompt
    :open="passwordOpen"
    :busy="passwordBusy"
    :error="passwordError"
    :title="t('ui.confirmPassword')"
    :message="t('ui.confirmPasswordSaveUser')"
    @update:open="onPasswordOpenChange"
    @submit="submitPassword"
  />
</template>
