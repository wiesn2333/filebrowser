<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import LoginOtpDialog from '../components/LoginOtpDialog.vue'
import LoginPasswordChangeDialog from '../components/LoginPasswordChangeDialog.vue'
import { login as apiLogin, beginPasskeyLogin, signup as apiSignup } from '../api/client.js'
import { refreshSelf } from '../store/app.js'
import { showToast } from '../composables/useToasts.js'
import { globalVars, apiPath } from '../config.js'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const iconFailed = ref(false)
const cacheVersion = encodeURIComponent(globalVars.version || '1')
const baseIconUrl = globalVars.loginIcon || `${globalVars.baseURL}public/static/app-icon.svg`
const appIconUrl = computed(() => {
  if (iconFailed.value) return `${globalVars.baseURL}public/static/favicon.svg?v=${cacheVersion}`
  const sep = baseIconUrl.includes('?') ? '&' : '?'
  return `${baseIconUrl}${sep}v=${cacheVersion}`
})
const appName = globalVars.name || 'FileBrowser'
const passwordAvailable = globalVars.passwordAvailable !== false || Boolean(globalVars.ldapAvailable)
const oidcRedirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
const oidcLoginUrl = `${apiPath('auth/oidc/login')}${oidcRedirect ? `?redirect=${encodeURIComponent(oidcRedirect)}` : ''}`
const oidcAvailable = Boolean(globalVars.oidcAvailable)
const signupAvailable = Boolean(globalVars.signup)
const recaptchaEnabled = Boolean(globalVars.recaptcha)

const username = ref('')
const password = ref('')
const passwordConfirm = ref('')
const showPassword = ref(false)
const createMode = ref(false)
const error = ref('')
const busy = ref(false)
const recaptchaReady = ref(false)
const recaptchaError = ref('')
const recaptchaContainer = ref(null)
let recaptchaId = null
let recaptchaTimer = null
let disposed = false

const otpDialogOpen = ref(false)
const otpDialogGenerate = ref(false)
const passwordChangeOpen = ref(false)
const lastRecaptcha = ref('')

const passwordMinLength = computed(() => {
  const value = Number(globalVars?.passwordMinLength)
  return Number.isFinite(value) && value >= 1 ? value : 5
})

const displayedError = computed(() => error.value || recaptchaError.value)

const passwordPolicy = computed(() => {
  const next = String(password.value || '')
  const confirm = String(passwordConfirm.value || '')
  const min = passwordMinLength.value
  const minLengthMet = next.length >= min
  const passwordsMatch = next.length > 0 && confirm.length > 0 && next === confirm
  return {
    minLength: min,
    minLengthMet,
    passwordsMatch,
    showMismatch: confirm.length > 0 && next !== confirm,
  }
})

const submitDisabled = computed(() => busy.value || (recaptchaEnabled && !recaptchaReady.value))

function safeRedirect(value) {
  const target = typeof value === 'string' ? value : ''
  return target.startsWith('/') && !target.startsWith('//') ? target : ''
}

function renderRecaptcha() {
  const container = recaptchaContainer.value
  if (!container || disposed) return
  if (typeof window.grecaptcha === 'undefined') return
  window.grecaptcha.ready(() => {
    if (disposed || !recaptchaContainer.value) return
    try {
      if (recaptchaId === null) {
        recaptchaId = window.grecaptcha.render(recaptchaContainer.value, {
          sitekey: globalVars.recaptchaKey,
        })
      }
      recaptchaReady.value = true
    } catch {
      recaptchaError.value = t('login.recaptchaLoadFailed')
    }
  })
}

function loadRecaptcha() {
  const host = globalVars.recaptchaHost
  if (typeof window.grecaptcha !== 'undefined') {
    renderRecaptcha()
    return
  }
  if (!host || !/^https:\/\//i.test(host)) {
    recaptchaError.value = t('login.recaptchaLoadFailed')
    return
  }
  const existing = document.querySelector(`script[src="${host}"]`)
  if (!existing) {
    const script = document.createElement('script')
    script.src = host
    script.async = true
    script.defer = true
    script.onerror = () => {
      if (!disposed) recaptchaError.value = t('login.recaptchaLoadFailed')
    }
    document.head.appendChild(script)
  }
  const startedAt = Date.now()
  const waitForRecaptcha = () => {
    if (disposed) return
    if (typeof window.grecaptcha !== 'undefined') {
      renderRecaptcha()
      return
    }
    if (Date.now() - startedAt > 15000) {
      recaptchaError.value = t('login.recaptchaLoadFailed')
      return
    }
    recaptchaTimer = setTimeout(waitForRecaptcha, 100)
  }
  waitForRecaptcha()
}

function getRecaptchaResponse() {
  if (!recaptchaEnabled) return ''
  if (!recaptchaReady.value) {
    error.value = recaptchaError.value || t('login.recaptchaRequired')
    return null
  }
  try {
    return window.grecaptcha.getResponse(recaptchaId) || ''
  } catch {
    return ''
  }
}

function resetRecaptcha() {
  if (!recaptchaEnabled || !recaptchaReady.value) return
  try {
    window.grecaptcha.reset(recaptchaId)
  } catch {
    recaptchaReady.value = false
    recaptchaId = null
    if (recaptchaContainer.value) recaptchaContainer.value.innerHTML = ''
    renderRecaptcha()
  }
}

onMounted(() => {
  if (recaptchaEnabled && passwordAvailable) loadRecaptcha()
})

onBeforeUnmount(() => {
  disposed = true
  if (recaptchaTimer) {
    clearTimeout(recaptchaTimer)
    recaptchaTimer = null
  }
})

function toggleMode() {
  createMode.value = !createMode.value
  passwordConfirm.value = ''
  error.value = ''
  resetRecaptcha()
}

function completeSignedIn(user) {
  busy.value = false
  otpDialogOpen.value = false
  passwordChangeOpen.value = false
  showToast({ title: t('ui.signedInAs', { username: user?.username || username.value.trim() }) })
  const redirect = safeRedirect(route.query.redirect)
  if (redirect) router.replace(redirect)
  else router.replace({ name: 'files' })
}

async function attemptPasskeyLogin() {
  busy.value = true
  error.value = ''
  try {
    await beginPasskeyLogin(username.value.trim(), password.value)
    const user = await refreshSelf()
    completeSignedIn(user)
  } catch (err) {
    error.value = err?.message || t('login.failedLogin')
    resetRecaptcha()
  } finally {
    busy.value = false
  }
}

async function handleAuthError(err) {
  const message = String(err?.message || '')
  if (message.includes('password change is required')) {
    error.value = ''
    passwordChangeOpen.value = true
    return true
  }
  if (message.includes('OTP is enforced, but user is not configured')) {
    error.value = ''
    otpDialogGenerate.value = true
    otpDialogOpen.value = true
    return true
  }
  if (message.includes('OTP authentication is enforced') || message.includes('OTP code is required')) {
    error.value = ''
    otpDialogGenerate.value = false
    otpDialogOpen.value = true
    return true
  }
  if (message.includes('passkey MFA is required')) {
    if (globalVars.passkeyAvailable) {
      await attemptPasskeyLogin()
    } else {
      error.value = message
      resetRecaptcha()
    }
    return true
  }
  return false
}

async function submit() {
  if (busy.value) return
  const trimmedUsername = username.value.trim()
  if (!trimmedUsername || !password.value) {
    error.value = t('ui.enterUsernamePassword')
    return
  }
  if (createMode.value) {
    if (password.value !== passwordConfirm.value) {
      error.value = t('login.passwordsDontMatch')
      return
    }
    if (password.value.length < passwordMinLength.value) {
      error.value = t('settings.passwordRequirementsMinLength', { min: passwordMinLength.value })
      return
    }
  }

  error.value = ''
  let captcha = ''
  if (recaptchaEnabled) {
    const response = getRecaptchaResponse()
    if (response === null) return
    captcha = response
    if (!captcha) {
      error.value = t('login.recaptchaRequired')
      return
    }
  }
  lastRecaptcha.value = captcha

  busy.value = true
  try {
    if (createMode.value) {
      await apiSignup(trimmedUsername, password.value)
    }
    await apiLogin(trimmedUsername, password.value, captcha)
    const user = await refreshSelf()
    completeSignedIn(user)
  } catch (err) {
    if (createMode.value && err?.status === 409) {
      error.value = t('login.usernameTaken')
      resetRecaptcha()
      return
    }
    if (createMode.value && String(err?.message || '').toLowerCase().includes('already exist')) {
      error.value = t('login.usernameTaken')
      resetRecaptcha()
      return
    }
    const handled = await handleAuthError(err)
    if (!handled) {
      error.value = err?.message || t('login.failedLogin')
      resetRecaptcha()
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="login-shell">
    <div class="login-card">
      <div class="login-brand">
        <img :src="appIconUrl" alt="" width="96" height="96" @error="iconFailed = true" />
        <h1 class="title-2">{{ appName }}</h1>
      </div>

      <p v-if="displayedError" class="login-error" role="alert">
        <AppIcon name="dialog-warning" />
        <span>{{ displayedError }}</span>
      </p>

      <form v-if="passwordAvailable" class="login-form" @submit.prevent="submit">
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('general.username') }}</span>
            <input
              v-model="username"
              class="entry"
              type="text"
              name="username"
              autocomplete="username"
              autocapitalize="off"
              spellcheck="false"
              :placeholder="t('general.username')"
              :aria-label="t('general.username')"
            />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('general.password') }}</span>
            <div class="slider-row">
              <input
                v-model="password"
                class="entry"
                :type="showPassword ? 'text' : 'password'"
                name="password"
                :autocomplete="createMode ? 'new-password' : 'current-password'"
                :placeholder="t('general.password')"
                :aria-label="t('general.password')" spellcheck="false" />
              <button
                type="button"
                class="icon-button password-toggle"
                :aria-label="showPassword ? t('ui.hidePassword') : t('ui.showPassword')"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <AppIcon :name="showPassword ? 'view-conceal' : 'view-reveal'" />
              </button>
            </div>
          </label>
          <label v-if="createMode" class="field-row">
            <span class="field-label">{{ t('login.passwordConfirm') }}</span>
            <input
              v-model="passwordConfirm"
              class="entry"
              :type="showPassword ? 'text' : 'password'"
              name="password-confirm"
              autocomplete="new-password"
              :placeholder="t('login.passwordConfirm')"
              :aria-label="t('login.passwordConfirm')" spellcheck="false" />
          </label>
        </BoxedList>

        <ul v-if="createMode && (password || passwordConfirm)" class="login-password-hints" aria-live="polite">
          <li :class="{ met: passwordPolicy.passwordsMatch, unmet: passwordPolicy.showMismatch }">
            <AppIcon :name="passwordPolicy.passwordsMatch ? 'check' : 'close'" :size="14" />
            <span>{{ t('settings.passwordRequirementsMatch') }}</span>
          </li>
          <li :class="{ met: passwordPolicy.minLengthMet, unmet: password && !passwordPolicy.minLengthMet }">
            <AppIcon :name="passwordPolicy.minLengthMet ? 'check' : 'close'" :size="14" />
            <span>{{ t('settings.passwordRequirementsMinLength', { min: passwordPolicy.minLength }) }}</span>
          </li>
        </ul>

        <div v-if="recaptchaEnabled" ref="recaptchaContainer" class="login-recaptcha"></div>

        <button type="submit" class="btn pill suggested" :disabled="submitDisabled">
          {{ busy ? t('ui.signingIn') : (createMode ? t('general.signup') : (globalVars.loginButtonText || t('ui.signIn'))) }}
        </button>

        <button
          v-if="signupAvailable"
          type="button"
          class="login-toggle"
          @click="toggleMode"
        >
          {{ createMode ? t('login.loginInstead') : t('login.createAnAccount') }}
        </button>
      </form>

      <template v-if="oidcAvailable">
        <div v-if="passwordAvailable" class="login-or">{{ t('general.or') }}</div>
        <a
          class="btn pill login-oidc"
          :href="oidcLoginUrl"
        >
          {{ globalVars.oidcLoginButtonText || t('ui.openIdConnect') }}
        </a>
      </template>
    </div>

    <LoginOtpDialog
      :open="otpDialogOpen"
      :username="username.trim()"
      :password="password"
      :recaptcha="lastRecaptcha"
      :generate="otpDialogGenerate"
      :passkey-available="Boolean(globalVars.passkeyAvailable)"
      @update:open="otpDialogOpen = $event"
      @authenticated="completeSignedIn"
    />

    <LoginPasswordChangeDialog
      :open="passwordChangeOpen"
      :username="username.trim()"
      :initial-password="password"
      :recaptcha="lastRecaptcha"
      @update:open="passwordChangeOpen = $event"
      @authenticated="completeSignedIn"
    />
  </div>
</template>

<style scoped>
.login-recaptcha {
  display: flex;
  justify-content: center;
  margin-top: 12px;
  max-width: 100%;
  overflow-x: auto;
}

.login-password-hints {
  display: flex;
  flex-direction: column;
  gap: 4px;
  list-style: none;
  margin: 10px 0 0;
  padding: 0 4px;
  font-size: 0.86em;
}

.login-password-hints li {
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: var(--dim-opacity);
}

.login-password-hints li.met {
  color: var(--success-color, #2e7d32);
  opacity: 1;
}

.login-password-hints li.unmet {
  color: var(--error-color);
  opacity: 1;
}

.login-toggle {
  display: block;
  width: 100%;
  margin-top: 10px;
  padding: 6px;
  border: none;
  background: transparent;
  color: var(--accent-color);
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
  text-align: center;
}

.login-toggle:hover {
  text-decoration: underline;
}

.login-oidc {
  width: 100%;
  justify-content: center;
}
</style>
