<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import { loginUser } from '../store/app.js'
import { showToast } from '../composables/useToasts.js'
import { globalVars, apiPath } from '../config.js'

const route = useRoute()
const router = useRouter()

const appIconUrl = globalVars.loginIcon || `${globalVars.baseURL}app-icon.svg`
const appName = globalVars.name || 'FileBrowser'
const passwordAvailable = globalVars.passwordAvailable !== false || Boolean(globalVars.ldapAvailable)
const oidcRedirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
const oidcLoginUrl = `${apiPath('auth/oidc/login')}${oidcRedirect ? `?redirect=${encodeURIComponent(oidcRedirect)}` : ''}`
const oidcAvailable = Boolean(globalVars.oidcAvailable)
const username = ref('')
const password = ref('')
const showPassword = ref(false)
const error = ref('')
const busy = ref(false)

function safeRedirect(value) {
  const target = typeof value === 'string' ? value : ''
  return target.startsWith('/') && !target.startsWith('//') ? target : ''
}

async function submit() {
  if (!username.value.trim() || !password.value) {
    error.value = 'Enter a username and password.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const user = await loginUser(username.value.trim(), password.value)
    showToast({ title: `Signed in as ${user.username || username.value.trim()}` })
    const redirect = safeRedirect(route.query.redirect)
    if (redirect) router.replace(redirect)
    else router.replace({ name: 'files' })
  } catch (err) {
    error.value = err?.message || 'Sign in failed.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="login-shell">
    <div class="login-card">
      <div class="login-brand">
        <img :src="appIconUrl" alt="" width="96" height="96" />
        <h1 class="title-2">{{ appName }}</h1>
      </div>

      <p v-if="error" class="login-error" role="alert">
        <AppIcon name="dialog-warning" />
        <span>{{ error }}</span>
      </p>

      <form v-if="passwordAvailable" class="login-form" @submit.prevent="submit">
        <BoxedList>
          <label class="field-row">
            <span class="field-label">Username</span>
            <input
              v-model="username"
              class="entry"
              type="text"
              name="username"
              autocomplete="username"
              placeholder="Username"
              aria-label="Username"
            />
          </label>
          <label class="field-row">
            <span class="field-label">Password</span>
            <div class="slider-row">
              <input
                v-model="password"
                class="entry"
                :type="showPassword ? 'text' : 'password'"
                name="password"
                autocomplete="current-password"
                placeholder="Password"
                aria-label="Password"
              />
              <button
                type="button"
                class="icon-button password-toggle"
                :aria-label="showPassword ? 'Hide Password' : 'Show Password'"
                :data-tooltip="showPassword ? 'Hide Password' : 'Show Password'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <AppIcon :name="showPassword ? 'view-conceal' : 'view-reveal'" />
              </button>
            </div>
          </label>
        </BoxedList>

        <button type="submit" class="btn pill suggested" :disabled="busy">
          {{ busy ? 'Signing In…' : (globalVars.loginButtonText || 'Sign In') }}
        </button>
      </form>
      <a
        v-if="oidcAvailable"
        class="btn pill"
        :href="oidcLoginUrl"
      >
        {{ globalVars.oidcLoginButtonText || 'OpenID Connect' }}
      </a>
    </div>
  </div>
</template>
