import { t } from '../../i18n/index.js'
import { ref } from 'vue'
import { appState } from '../../store/app.js'
import { isPasswordPromptError } from './helpers.js'

/**
 * Runs an admin action that may require the actor's password via X-Password.
 * On a 401 X-Password error the provided action is retried with the entered password.
 */
export function useProtectedAction(showError) {
  const passwordOpen = ref(false)
  const passwordBusy = ref(false)
  const passwordError = ref('')
  let pendingAction = null

  function restoreUser(savedUser) {
    // client.js clears appState.user on any 401; a password confirmation failure
    // must not sign the administrator out of the current session UI.
    if (!appState.user && savedUser) appState.user = savedUser
  }

  async function run(action) {
    if (appState.user?.loginMethod === 'password') {
      pendingAction = action
      passwordError.value = ''
      passwordOpen.value = true
      return undefined
    }
    const savedUser = appState.user
    try {
      return await action('')
    } catch (err) {
      restoreUser(savedUser)
      if (isPasswordPromptError(err)) {
        pendingAction = action
        passwordError.value = ''
        passwordOpen.value = true
        return undefined
      }
      throw err
    }
  }

  async function submitPassword(password) {
    if (!pendingAction || passwordBusy.value) return
    passwordBusy.value = true
    passwordError.value = ''
    const savedUser = appState.user
    try {
      const action = pendingAction
      await action(password)
      pendingAction = null
      passwordOpen.value = false
    } catch (err) {
      restoreUser(savedUser)
      if (err?.status === 401) {
        passwordError.value = t('ui.incorrectPasswordTryAgain')
      } else {
        pendingAction = null
        passwordOpen.value = false
        showError?.(err?.message || t('ui.actionFailed'))
      }
    } finally {
      passwordBusy.value = false
    }
  }

  function cancelPassword() {
    if (passwordBusy.value) return
    pendingAction = null
    passwordError.value = ''
    passwordOpen.value = false
  }

  return {
    passwordOpen,
    passwordBusy,
    passwordError,
    run,
    submitPassword,
    cancelPassword,
  }
}
