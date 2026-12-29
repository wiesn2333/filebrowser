<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'
import { changeRequiredPassword, login } from '../api/client.js'
import { refreshSelf } from '../store/app.js'
import { globalVars } from '../config.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  username: { type: String, default: '' },
  initialPassword: { type: String, default: '' },
  recaptcha: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'authenticated'])
const { t } = useI18n()
const headingId = uid('login-password-change-heading')
const dialogRef = ref(null)
const currentInput = ref(null)
const currentPassword = ref('')
const newPassword = ref('')
const passwordConfirm = ref('')
const otp = ref('')
const error = ref('')
const busy = ref(false)

const passwordMinLength = computed(() => {
  const value = Number(globalVars?.passwordMinLength)
  return Number.isFinite(value) && value >= 1 ? value : 5
})

const policy = computed(() => {
  const next = String(newPassword.value || '')
  const confirm = String(passwordConfirm.value || '')
  const minLengthMet = next.length >= passwordMinLength.value
  const passwordsMatch = next.length > 0 && confirm.length > 0 && next === confirm
  return {
    minLength: passwordMinLength.value,
    minLengthMet,
    passwordsMatch,
    valid: minLengthMet && passwordsMatch,
    showMismatch: confirm.length > 0 && next !== confirm,
  }
})

function close() {
  emit('update:open', false)
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      currentPassword.value = props.initialPassword || ''
      newPassword.value = ''
      passwordConfirm.value = ''
      otp.value = ''
      error.value = ''
      busy.value = false
      dialogRef.value?.show()
      await nextTick()
      currentInput.value?.focus()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

async function submit() {
  if (busy.value) return
  const current = currentPassword.value
  if (!current) {
    error.value = t('settings.enterPassword')
    return
  }
  if (!newPassword.value || !policy.value.minLengthMet) {
    error.value = t('settings.passwordRequirementsMinLength', { min: passwordMinLength.value })
    return
  }
  if (passwordConfirm.value !== newPassword.value) {
    error.value = t('login.passwordsDontMatch')
    return
  }
  if (newPassword.value === current) {
    error.value = t('login.requirePasswordChangeMustDiffer')
    return
  }

  busy.value = true
  error.value = ''
  try {
    await changeRequiredPassword(props.username, current, newPassword.value, otp.value.trim())
    let loginError = null
    try {
      await login(props.username, newPassword.value, props.recaptcha, otp.value.trim())
    } catch (err) {
      loginError = err
    }
    let user
    try {
      user = await refreshSelf()
    } catch (err) {
      throw loginError || err
    }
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
        <span :id="headingId">{{ t('login.requirePasswordChangeTitle') }}</span>
      </template>
      <template #end>
        <button
          type="button"
          class="btn flat suggested"
          :disabled="busy"
          @click="submit"
        >
          {{ t('general.update') }}
        </button>
      </template>
    </HeaderBar>

    <div class="login-dialog-content">
      <p v-if="error" class="login-error login-dialog-error" role="alert">
        <AppIcon name="dialog-warning" />
        <span>{{ error }}</span>
      </p>

      <p class="login-dialog-hint">{{ t('login.requirePasswordChangeInstructions') }}</p>

      <form @submit.prevent="submit">
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('login.currentPassword') }}</span>
            <input
              ref="currentInput"
              v-model="currentPassword"
              class="entry"
              type="password"
              autocomplete="current-password"
              :placeholder="t('settings.enterPassword')"
              :aria-label="t('login.currentPassword')"
              :disabled="busy" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('login.newPassword') }}</span>
            <input
              v-model="newPassword"
              class="entry"
              type="password"
              autocomplete="new-password"
              :placeholder="t('settings.enterPassword')"
              :aria-label="t('login.newPassword')"
              :disabled="busy" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('login.passwordConfirm') }}</span>
            <input
              v-model="passwordConfirm"
              class="entry"
              type="password"
              autocomplete="new-password"
              :placeholder="t('settings.enterPasswordAgain')"
              :aria-label="t('login.passwordConfirm')"
              :disabled="busy" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('otp.codeInputPlaceholder') }}</span>
            <input
              v-model="otp"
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

      <ul v-if="newPassword || passwordConfirm" class="login-password-hints" aria-live="polite">
        <li :class="{ met: policy.passwordsMatch, unmet: policy.showMismatch }">
          <AppIcon :name="policy.passwordsMatch ? 'check' : 'close'" :size="14" />
          <span>{{ t('settings.passwordRequirementsMatch') }}</span>
        </li>
        <li :class="{ met: policy.minLengthMet, unmet: newPassword && !policy.minLengthMet }">
          <AppIcon :name="policy.minLengthMet ? 'check' : 'close'" :size="14" />
          <span>{{ t('settings.passwordRequirementsMinLength', { min: policy.minLength }) }}</span>
        </li>
      </ul>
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

.login-password-hints {
  display: flex;
  flex-direction: column;
  gap: 4px;
  list-style: none;
  margin: 0;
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
</style>
