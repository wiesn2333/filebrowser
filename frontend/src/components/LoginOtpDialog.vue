<script setup>
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'
import { beginPasskeyLogin, generateOTP, login, verifyOTP } from '../api/client.js'
import { refreshSelf } from '../store/app.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  username: { type: String, default: '' },
  password: { type: String, default: '' },
  recaptcha: { type: String, default: '' },
  generate: { type: Boolean, default: false },
  passkeyAvailable: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'authenticated'])
const { t } = useI18n()
const headingId = uid('login-otp-heading')
const dialogRef = ref(null)
const codeInput = ref(null)
const code = ref('')
const error = ref('')
const busy = ref(false)
const loadingGenerate = ref(false)
const otpUrl = ref('')
const otpSecret = ref('')

function extractSecret(uri) {
  if (!uri) return ''
  try {
    return new URL(uri).searchParams.get('secret') || ''
  } catch {
    const match = String(uri).match(/[?&]secret=([^&]+)/)
    if (!match) return ''
    try {
      return decodeURIComponent(match[1])
    } catch {
      return match[1]
    }
  }
}

function close() {
  emit('update:open', false)
}

async function requestNewOtp() {
  if (String(props.password ?? '').trim() === '') {
    error.value = t('otp.passwordRequiredForGeneration')
    return
  }
  loadingGenerate.value = true
  try {
    const resp = await generateOTP(props.username, props.password)
    otpUrl.value = resp?.url || ''
    otpSecret.value = resp?.secret || extractSecret(otpUrl.value)
  } catch (err) {
    error.value = err?.message || t('otp.generationFailed')
  } finally {
    loadingGenerate.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      code.value = ''
      error.value = ''
      busy.value = false
      otpUrl.value = ''
      otpSecret.value = ''
      dialogRef.value?.show()
      if (props.generate) {
        await requestNewOtp()
      }
      await nextTick()
      codeInput.value?.focus()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

async function submit() {
  if (busy.value) return
  const value = code.value.trim()
  if (!value) {
    error.value = t('otp.invalidCodeType')
    return
  }
  if (String(props.password ?? '').trim() === '') {
    error.value = t('otp.passwordRequiredForGeneration')
    return
  }
  busy.value = true
  error.value = ''
  try {
    if (props.generate) {
      await verifyOTP(props.username, props.password, value)
    }
    await login(props.username, props.password, props.recaptcha, value)
    const user = await refreshSelf()
    close()
    emit('authenticated', user)
  } catch (err) {
    error.value = err?.message || t('otp.verificationFailed')
    codeInput.value?.focus()
  } finally {
    busy.value = false
  }
}

async function usePasskey() {
  if (busy.value) return
  if (String(props.password ?? '').trim() === '') {
    error.value = t('otp.passwordRequiredForGeneration')
    return
  }
  busy.value = true
  error.value = ''
  try {
    await beginPasskeyLogin(props.username, props.password)
    const user = await refreshSelf()
    close()
    emit('authenticated', user)
  } catch (err) {
    error.value = err?.message || t('login.failedLogin')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="small" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('otp.name') }}</span>
      </template>
      <template #end>
        <button
          type="button"
          class="btn flat suggested"
          :disabled="busy || loadingGenerate"
          @click="submit"
        >
          {{ t('general.verify') }}
        </button>
      </template>
    </HeaderBar>

    <div class="login-dialog-content">
      <p v-if="error" class="login-error login-dialog-error" role="alert">
        <AppIcon name="dialog-warning" />
        <span>{{ error }}</span>
      </p>

      <div v-if="generate" class="otp-setup">
        <p class="login-dialog-hint">
          {{ loadingGenerate ? t('ui.loadingContent') : t('otp.generate') }}
        </p>
        <template v-if="otpUrl">
          <div class="otp-value">
            <span class="field-label">{{ t('otp.uri') }}</span>
            <code>{{ otpUrl }}</code>
          </div>
          <div v-if="otpSecret" class="otp-value">
            <span class="field-label">{{ t('otp.secret') }}</span>
            <code>{{ otpSecret }}</code>
          </div>
        </template>
      </div>

      <p class="login-dialog-hint">{{ t('otp.verifyInstructions') }}</p>

      <form @submit.prevent="submit">
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('otp.codeInputPlaceholder') }}</span>
            <input
              ref="codeInput"
              v-model="code"
              class="entry"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              :placeholder="t('otp.codeInputPlaceholder')"
              :aria-label="t('otp.codeInputPlaceholder')"
              :disabled="busy" spellcheck="false" />
          </label>
        </BoxedList>
      </form>

      <button
        v-if="passkeyAvailable"
        type="button"
        class="btn pill"
        :disabled="busy"
        @click="usePasskey"
      >
        {{ t('login.passkeyLogin') }}
      </button>
    </div>
  </AdwDialog>
</template>

<style scoped>
.login-dialog-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 6px 12px 16px;
  overflow-y: auto;
}

.login-dialog-error {
  justify-content: center;
}

.login-dialog-hint {
  margin: 0;
  font-size: 0.9em;
  opacity: var(--dim-opacity);
  text-align: center;
}

.otp-setup {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 10px;
  background: var(--view-bg-color);
}

.otp-value {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.otp-value code {
  display: block;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--button-bg);
  font-size: 0.82em;
  word-break: break-all;
  user-select: all;
}

.btn.pill {
  width: 100%;
}
</style>
