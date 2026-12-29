<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import InputDialog from '../../components/InputDialog.vue'
import PasswordPrompt from './PasswordPrompt.vue'
import { appState, isAdmin } from '../../store/app.js'
import { getSelf, updateSelf } from '../../api/admin.js'
import {
  generateOTP,
  verifyOTP,
  beginPasskeyRegistration,
  deletePasskeyCredential,
} from '../../api/accountSecurity.js'
import { copyText, formatUnix } from './helpers.js'

const emit = defineEmits(['toast', 'logout'])
const { t } = useI18n()

const user = ref({ ...(appState.user || {}) })
const loading = ref(false)
const changingPassword = ref(false)
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')

// ---- Two-factor authentication (TOTP) ------------------------------------
const otpBusy = ref(false)
const otpError = ref('')
const otpSetupUrl = ref('')
const otpCode = ref('')
const disableOtpOpen = ref(false)

// ---- Passkeys -------------------------------------------------------------
const addingPasskey = ref(false)
const deletingPasskeyId = ref('')
const passkeyNameOpen = ref(false)
const deletePasskeyOpen = ref(false)
const deletePasskeyTarget = ref(null)

// ---- Password confirmation prompt ----------------------------------------
const passwordOpen = ref(false)
const passwordBusy = ref(false)
const passwordError = ref('')
const passwordMessage = ref('')
let pendingPasswordAction = null

const displayName = computed(() => user.value.username || t('ui.account'))
const role = computed(() => (user.value.permissions?.admin || isAdmin() ? t('settings.permissions.admin') : t('general.user')))
const scopes = computed(() => (Array.isArray(user.value.scopes) ? user.value.scopes : []))
const canChangePassword = computed(
  () => (user.value.loginMethod || 'password') === 'password' && !user.value.lockPassword,
)
const otpEnabled = computed(() => Boolean(user.value.otpEnabled))
const otpSetupSecret = computed(() => extractTotpSecret(otpSetupUrl.value))
const passkeys = computed(() =>
  Array.isArray(user.value.passkeyCredentials) ? user.value.passkeyCredentials : [],
)

function extractTotpSecret(url) {
  const raw = String(url || '')
  if (!raw) return ''
  try {
    const parsed = new URL(raw)
    const secret = parsed.searchParams.get('secret')
    if (secret) return secret
  } catch {
    // fall through to regex parsing
  }
  const match = /[?&]secret=([^&#]+)/.exec(raw)
  return match ? decodeURIComponent(match[1]) : ''
}

function isPasswordAuthError(err) {
  return err?.status === 401 && /X-Password|password/i.test(String(err?.message || ''))
}

function showError(message) {
  emit('toast', message || t('ui.actionFailed'))
}

function mergeUser(fresh) {
  appState.user = { ...(appState.user || {}), ...fresh }
  user.value = { ...fresh }
}

async function refreshUserState() {
  const fresh = await getSelf()
  mergeUser(fresh)
}

async function load() {
  loading.value = true
  try {
    await refreshUserState()
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToLoadAccount'))
  } finally {
    loading.value = false
  }
}

function askPassword(action, message) {
  pendingPasswordAction = action
  passwordMessage.value = message
  passwordError.value = ''
  passwordOpen.value = true
}

function cancelPassword() {
  if (passwordBusy.value) return
  pendingPasswordAction = null
  passwordError.value = ''
  passwordOpen.value = false
}

function onPasswordOpenChange(open) {
  if (!open) cancelPassword()
}

async function submitPassword(password) {
  if (!pendingPasswordAction || passwordBusy.value) return
  if (!password) {
    passwordError.value = t('ui.enterCurrentPassword')
    return
  }
  passwordBusy.value = true
  passwordError.value = ''
  const savedUser = appState.user
  try {
    const action = pendingPasswordAction
    await action(password)
    pendingPasswordAction = null
    passwordOpen.value = false
  } catch (err) {
    if (!appState.user && savedUser) appState.user = savedUser
    if (isPasswordAuthError(err)) {
      passwordError.value = t('ui.incorrectPasswordTryAgain')
    } else {
      pendingPasswordAction = null
      passwordOpen.value = false
      showError(err?.message || t('ui.actionFailed'))
    }
  } finally {
    passwordBusy.value = false
  }
}

async function runWithPasswordOrPrompt(action, { promptFirst = false, message = '', fallback = '' } = {}) {
  const savedUser = appState.user
  const run = async (password) => {
    try {
      await action(password)
    } catch (err) {
      if (!appState.user && savedUser) appState.user = savedUser
      throw err
    }
  }
  if (promptFirst) {
    askPassword(run, message)
    return
  }
  try {
    await run('')
  } catch (err) {
    if (!appState.user && savedUser) appState.user = savedUser
    if (isPasswordAuthError(err)) {
      askPassword(run, message)
      return
    }
    showError(err?.message || fallback)
  }
}

// ---- TOTP ----------------------------------------------------------------

async function generateOtpWithPassword(password) {
  if (otpBusy.value) return
  otpBusy.value = true
  otpError.value = ''
  try {
    const response = await generateOTP(user.value.username, password)
    const url = response?.url || ''
    if (!url) throw new Error(t('otp.generationFailed'))
    otpSetupUrl.value = url
    otpCode.value = ''
  } catch (err) {
    if (!isPasswordAuthError(err)) {
      const message = err?.message || t('otp.generationFailed')
      otpError.value = message
      throw Object.assign(new Error(message), { status: err?.status })
    }
    throw err
  } finally {
    otpBusy.value = false
  }
}

function startOtpSetup() {
  if (otpBusy.value) return
  otpError.value = ''
  otpCode.value = ''
  otpSetupUrl.value = ''
  void runWithPasswordOrPrompt((password) => generateOtpWithPassword(password), {
    promptFirst: user.value.loginMethod === 'password',
    message: t('ui.confirmPasswordOtp'),
    fallback: t('otp.generationFailed'),
  })
}

async function verifyOtpWithPassword(password) {
  if (otpBusy.value) return
  const code = otpCode.value.trim()
  if (!/^\d{6}$/.test(code)) {
    otpError.value = t('otp.invalidCodeType')
    throw new Error(otpError.value)
  }
  otpBusy.value = true
  otpError.value = ''
  try {
    await verifyOTP(user.value.username, password, code)
    await refreshUserState()
    otpSetupUrl.value = ''
    otpCode.value = ''
    emit('toast', t('otp.verificationSucceed'))
  } catch (err) {
    if (!isPasswordAuthError(err)) {
      const message = t('otp.verificationFailed')
      otpError.value = message
      throw new Error(message)
    }
    throw err
  } finally {
    otpBusy.value = false
  }
}

function startVerifyOtp() {
  if (otpBusy.value) return
  const code = otpCode.value.trim()
  if (!/^\d{6}$/.test(code)) {
    otpError.value = t('otp.invalidCodeType')
    emit('toast', otpError.value)
    return
  }
  otpError.value = ''
  void runWithPasswordOrPrompt((password) => verifyOtpWithPassword(password), {
    promptFirst: user.value.loginMethod === 'password',
    message: t('ui.confirmPasswordOtp'),
    fallback: t('otp.verificationFailed'),
  })
}

function cancelOtpSetup() {
  if (otpBusy.value) return
  otpSetupUrl.value = ''
  otpCode.value = ''
  otpError.value = ''
}

function openDisableOtp() {
  if (otpBusy.value) return
  disableOtpOpen.value = true
}

async function disableOtpWithPassword(password) {
  if (otpBusy.value) return
  otpBusy.value = true
  otpError.value = ''
  try {
    await updateSelf(['otpEnabled'], { otpEnabled: false }, password)
    await refreshUserState()
    otpSetupUrl.value = ''
    otpCode.value = ''
    emit('toast', t('ui.otpDisabled'))
  } catch (err) {
    if (isPasswordAuthError(err)) throw err
    const message = err?.message || t('ui.actionFailed')
    throw Object.assign(new Error(message), { status: err?.status })
  } finally {
    otpBusy.value = false
  }
}

function confirmDisableOtp() {
  disableOtpOpen.value = false
  void runWithPasswordOrPrompt((password) => disableOtpWithPassword(password), {
    promptFirst: user.value.loginMethod === 'password',
    message: t('ui.confirmPasswordOtp'),
    fallback: t('ui.actionFailed'),
  })
}

async function copyOtpValue(value, successMessage) {
  if (!value) return
  const ok = await copyText(value)
  emit('toast', ok ? successMessage : t('buttons.copyFailed'))
}

// ---- Passkeys -------------------------------------------------------------

function passkeyErrorMessage(err, fallbackKey = 'profileSettings.passkeyAddFailed') {
  if (!err) return t(fallbackKey)
  const raw = String(err.message || '')
  if (err.status === 403 && /not enabled/i.test(raw)) return t('ui.passkeyNotEnabled')
  if (err.name === 'NotSupportedError') return t('ui.passkeyUnsupported')
  if (err.name === 'NotAllowedError' || err.name === 'AbortError') return t('ui.passkeyCancelled')
  if (err.name === 'InvalidStateError') return t('ui.passkeyAlreadyRegistered')
  if (err.name === 'SecurityError') return t('ui.passkeySecurityError')
  return raw || t(fallbackKey)
}

function passkeyFriendlyError(err, fallbackKey) {
  if (isPasswordAuthError(err)) return err
  const friendly = passkeyErrorMessage(err, fallbackKey)
  return Object.assign(new Error(friendly), {
    name: err?.name || 'Error',
    status: err?.status,
  })
}

async function registerPasskey(name, password) {
  addingPasskey.value = true
  try {
    await beginPasskeyRegistration({ name, actorPassword: password || undefined })
    await refreshUserState()
    emit('toast', t('profileSettings.passkeyAdded'))
  } catch (err) {
    throw passkeyFriendlyError(err, 'profileSettings.passkeyAddFailed')
  } finally {
    addingPasskey.value = false
  }
}

function startAddPasskey() {
  if (addingPasskey.value) return
  passkeyNameOpen.value = true
}

async function submitPasskeyName(name) {
  const finalName = String(name || '').trim() || t('profileSettings.passkeyDefaultName')
  passkeyNameOpen.value = false
  const action = (password) => registerPasskey(finalName, password)
  const promptFirst =
    user.value.loginMethod === 'password' && passkeys.value.length > 0
  await runWithPasswordOrPrompt(action, {
    promptFirst,
    message: t('ui.confirmPasswordPasskey'),
    fallback: t('profileSettings.passkeyAddFailed'),
  })
}

function requestDeletePasskey(credential) {
  if (deletingPasskeyId.value) return
  deletePasskeyTarget.value = credential
  deletePasskeyOpen.value = true
}

function passkeyDisplayName(credential) {
  return credential?.name || t('profileSettings.passkeyDefaultName')
}

async function deletePasskey(id, password) {
  deletingPasskeyId.value = String(id)
  try {
    await deletePasskeyCredential(id, password || undefined)
    await refreshUserState()
    emit('toast', t('profileSettings.passkeyDeleted'))
  } catch (err) {
    throw passkeyFriendlyError(err, 'profileSettings.passkeyDeleteFailed')
  } finally {
    deletingPasskeyId.value = ''
  }
}

async function confirmDeletePasskey() {
  const target = deletePasskeyTarget.value
  deletePasskeyOpen.value = false
  deletePasskeyTarget.value = null
  if (!target?.id) return
  const action = (password) => deletePasskey(target.id, password)
  await runWithPasswordOrPrompt(action, {
    promptFirst: user.value.loginMethod === 'password',
    message: t('ui.confirmPasswordPasskey'),
    fallback: t('profileSettings.passkeyDeleteFailed'),
  })
}

// ---- Password -------------------------------------------------------------

async function changePassword() {
  if (changingPassword.value) return
  if (!currentPassword.value) {
    emit('toast', t('ui.enterCurrentPassword'))
    return
  }
  if (!newPassword.value) {
    emit('toast', t('ui.enterNewPassword'))
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    emit('toast', t('login.passwordsDontMatch'))
    return
  }
  changingPassword.value = true
  const savedUser = appState.user
  try {
    await updateSelf(['password'], { password: newPassword.value }, currentPassword.value)
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    emit('toast', t('ui.passwordUpdated'))
  } catch (err) {
    if (!appState.user && savedUser) appState.user = savedUser
    emit('toast', err?.message || t('ui.failedToUpdatePassword'))
  } finally {
    changingPassword.value = false
  }
}

function logout() {
  emit('logout')
}

onMounted(load)
</script>

<template>
  <div class="prefs-page" id="main-view" role="tabpanel" :aria-label="t('ui.accountSettings')">
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="account-profile-title">
        <div class="prefs-group-header">
          <h2 id="account-profile-title" class="heading prefs-group-title">{{ t('ui.account') }}</h2>
        </div>
        <BoxedList>
          <div class="row">
            <span class="file-icon">
              <AppIcon name="avatar-default" :size="22" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ displayName }}</span>
              <span class="row-subtitle">{{ role }} · {{ user.loginMethod || 'password' }}</span>
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('general.username') }}</span>
              <span class="row-subtitle">{{ user.username || '—' }}</span>
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('settings.loginMethod') }}</span>
              <span class="row-subtitle">{{ user.loginMethod || 'password' }}</span>
            </span>
          </div>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.sourceAccess') }}</span>
              <span class="row-subtitle">
                <template v-if="scopes.length">
                  <span v-for="scope in scopes" :key="`${scope.name}:${scope.scope}`" class="settings-badge">
                    {{ scope.name }}{{ scope.scope && scope.scope !== '/' ? ` ${scope.scope}` : '' }}
                  </span>
                </template>
                <template v-else>{{ t('ui.noSourceAccess') }}</template>
              </span>
            </span>
          </div>
          <div v-if="loading" class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.refreshingAccount') }}</span></span>
          </div>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="account-security-title">
        <div class="prefs-group-header">
          <h2 id="account-security-title" class="heading prefs-group-title">{{ t('otp.name') }}</h2>
          <p class="prefs-group-desc">{{ t('ui.twoFactorAuthenticationDescription') }}</p>
        </div>
        <BoxedList>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.twoFactorStatus') }}</span>
              <span class="row-subtitle">
                {{ otpEnabled ? t('ui.twoFactorEnabledDescription') : t('ui.twoFactorDisabledDescription') }}
              </span>
            </span>
            <span class="row-suffix">
              <span class="settings-badge" :class="{ 'settings-badge-allow': otpEnabled }">
                {{ otpEnabled ? t('general.enabled') : t('general.disabled') }}
              </span>
            </span>
          </div>

          <template v-if="!otpEnabled && otpSetupUrl">
            <div class="row">
              <span class="row-text">
                <span class="row-title">{{ t('otp.secret') }}</span>
                <span class="row-subtitle settings-mono settings-token-value">{{ otpSetupSecret || '—' }}</span>
              </span>
              <span class="row-suffix settings-row-actions">
                <button
                  type="button"
                  class="btn flat settings-btn-compact"
                  :disabled="!otpSetupSecret"
                  @click="copyOtpValue(otpSetupSecret, t('ui.otpSecretCopied'))"
                >
                  {{ t('general.copy') }}
                </button>
              </span>
            </div>
            <div class="row">
              <span class="row-text">
                <span class="row-title">{{ t('otp.uri') }}</span>
                <span class="row-subtitle settings-mono settings-token-value">{{ otpSetupUrl }}</span>
              </span>
              <span class="row-suffix settings-row-actions">
                <button
                  type="button"
                  class="btn flat settings-btn-compact"
                  @click="copyOtpValue(otpSetupUrl, t('ui.otpUriCopied'))"
                >
                  {{ t('general.copy') }}
                </button>
              </span>
            </div>
            <div class="row">
              <span class="row-text">
                <span class="row-subtitle">{{ t('ui.otpSetupInstructions') }}</span>
              </span>
            </div>
            <label class="field-row">
              <span class="field-label">{{ t('otp.verifyInstructions') }}</span>
              <input
                v-model="otpCode"
                class="entry"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                :placeholder="t('otp.codeInputPlaceholder')"
                :aria-label="t('otp.codeInputPlaceholder')"
                @keydown.enter.prevent="startVerifyOtp" spellcheck="false" />
            </label>
            <div v-if="otpError" class="row">
              <span class="row-text"><span class="row-subtitle settings-error" role="alert">{{ otpError }}</span></span>
            </div>
            <div class="row">
              <span class="row-text">
                <span class="row-title">{{ t('otp.name') }}</span>
                <span class="row-subtitle">{{ t('ui.verifyOtpToFinish') }}</span>
              </span>
              <span class="row-suffix settings-row-actions">
                <button type="button" class="btn flat" :disabled="otpBusy" @click="cancelOtpSetup">
                  {{ t('general.cancel') }}
                </button>
                <button
                  type="button"
                  class="btn suggested"
                  :disabled="otpBusy || !otpCode.trim()"
                  @click="startVerifyOtp"
                >
                  {{ otpBusy ? t('ui.verifyingOtp') : t('general.verify') }}
                </button>
              </span>
            </div>
          </template>

          <template v-else-if="!otpEnabled">
            <div v-if="otpError" class="row">
              <span class="row-text"><span class="row-subtitle settings-error" role="alert">{{ otpError }}</span></span>
            </div>
            <button type="button" class="row action-row" :disabled="otpBusy" @click="startOtpSetup">
              <span class="file-icon"><AppIcon name="emblem-system" :size="20" /></span>
              <span class="row-text">
                <span class="row-title">{{ otpBusy ? t('ui.generatingOtp') : t('ui.enableTwoFactor') }}</span>
                <span class="row-subtitle">{{ t('ui.enableTwoFactorDescription') }}</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
          </template>

          <template v-else>
            <div class="row">
              <span class="row-text">
                <span class="row-title">{{ t('ui.disableTwoFactor') }}</span>
                <span class="row-subtitle">{{ t('ui.disableTwoFactorDescription') }}</span>
              </span>
              <span class="row-suffix">
                <button type="button" class="btn destructive" :disabled="otpBusy" @click="openDisableOtp">
                  {{ t('ui.disableTwoFactor') }}
                </button>
              </span>
            </div>
          </template>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="account-passkeys-title">
        <div class="prefs-group-header">
          <h2 id="account-passkeys-title" class="heading prefs-group-title">
            {{ t('profileSettings.passkeys') }}
          </h2>
          <p class="prefs-group-desc">{{ t('profileSettings.passkeysDescription') }}</p>
        </div>
        <BoxedList>
          <div v-if="!passkeys.length" class="row">
            <span class="row-text">
              <span class="row-subtitle">{{ t('profileSettings.noPasskeys') }}</span>
            </span>
          </div>
          <div v-for="credential in passkeys" :key="credential.id" class="row">
            <span class="file-icon"><AppIcon name="emblem-system" :size="20" /></span>
            <span class="row-text">
              <span class="row-title">{{ passkeyDisplayName(credential) }}</span>
              <span class="row-subtitle">
                {{ t('profileSettings.created') }} {{ formatUnix(credential.createdAt) }}
                <template v-if="Number(credential.lastUsedAt) > 0">
                  · {{ t('profileSettings.lastUsed') }} {{ formatUnix(credential.lastUsedAt) }}
                </template>
              </span>
            </span>
            <span class="row-suffix">
              <button
                type="button"
                class="btn destructive settings-btn-compact"
                :disabled="deletingPasskeyId === String(credential.id)"
                @click="requestDeletePasskey(credential)"
              >
                {{ deletingPasskeyId === String(credential.id) ? t('ui.deletingPasskey') : t('general.delete') }}
              </button>
            </span>
          </div>
          <button type="button" class="row action-row" :disabled="addingPasskey" @click="startAddPasskey">
            <span class="file-icon"><AppIcon name="add" :size="20" /></span>
            <span class="row-text">
              <span class="row-title">
                {{ addingPasskey ? t('profileSettings.addingPasskey') : t('profileSettings.addPasskey') }}
              </span>
              <span class="row-subtitle">{{ t('ui.addPasskeyDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
        </BoxedList>
      </section>

      <section v-if="canChangePassword" class="prefs-group" aria-labelledby="account-password-title">
        <div class="prefs-group-header">
          <h2 id="account-password-title" class="heading prefs-group-title">{{ t('ui.changePassword') }}</h2>
        </div>
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('login.currentPassword') }}</span>
            <input
              v-model="currentPassword"
              class="entry"
              type="password"
              autocomplete="current-password"
              :placeholder="t('ui.enterCurrentPassword')" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('login.newPassword') }}</span>
            <input
              v-model="newPassword"
              class="entry"
              type="password"
              autocomplete="new-password"
              :placeholder="t('ui.enterNewPassword')" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('ui.confirmNewPassword') }}</span>
            <input
              v-model="confirmPassword"
              class="entry"
              type="password"
              autocomplete="new-password"
              :placeholder="t('ui.repeatNewPassword')"
              @keydown.enter.prevent="changePassword" spellcheck="false" />
          </label>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.updatePassword') }}</span>
              <span class="row-subtitle">{{ t('ui.updatePasswordDescription') }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn suggested" :disabled="changingPassword" @click="changePassword">
                {{ changingPassword ? t('ui.updating') : t('general.update') }}
              </button>
            </span>
          </div>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="account-session-title">
        <div class="prefs-group-header">
          <h2 id="account-session-title" class="heading prefs-group-title">{{ t('ui.session') }}</h2>
        </div>
        <BoxedList>
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.signOut') }}</span>
              <span class="row-subtitle">{{ t('ui.signOutDescription') }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn destructive" @click="logout">{{ t('ui.signOut') }}</button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>

    <PasswordPrompt
      :open="passwordOpen"
      :busy="passwordBusy"
      :error="passwordError"
      :title="t('ui.confirmPassword')"
      :message="passwordMessage"
      @update:open="onPasswordOpenChange"
      @submit="submitPassword"
    />

    <AlertDialog
      :open="disableOtpOpen"
      :heading="t('ui.disableTwoFactorConfirmTitle')"
      :body="t('ui.disableTwoFactorConfirmBody')"
      :confirm-label="t('ui.disableTwoFactor')"
      destructive
      @update:open="disableOtpOpen = $event"
      @confirm="confirmDisableOtp"
    />

    <InputDialog
      :open="passkeyNameOpen"
      :title="t('profileSettings.addPasskey')"
      :label="t('ui.passkeyName')"
      :placeholder="t('ui.passkeyNamePlaceholder')"
      :initial-value="t('profileSettings.passkeyDefaultName')"
      :confirm-label="t('general.add')"
      @update:open="passkeyNameOpen = $event"
      @submit="submitPasskeyName"
    />

    <AlertDialog
      :open="deletePasskeyOpen"
      :heading="t('ui.deletePasskeyConfirmTitle')"
      :body="deletePasskeyTarget ? t('ui.deletePasskeyConfirmBody', { name: passkeyDisplayName(deletePasskeyTarget) }) : ''"
      :confirm-label="t('general.delete')"
      destructive
      @update:open="deletePasskeyOpen = $event"
      @confirm="confirmDeletePasskey"
    />
  </div>
</template>
