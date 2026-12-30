<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import LoadingSpinner from './LoadingSpinner.vue'
import OfficeDebugDialog from './OfficeDebugDialog.vue'
import { fetchOfficeConfig, fetchWopiSession } from '../api/client.js'
import { fetchPublicOfficeConfig } from '../api/publicShare.js'
import { globalVars } from '../config.js'
import { appState } from '../store/app.js'
import { uid } from '../utils/id.js'
import { wopiEditorUrl } from '../utils/office.js'

const props = defineProps({
  kind: { type: String, required: true },
  item: { type: Object, required: true },
  publicHash: { type: String, default: '' },
  publicPassword: { type: String, default: '' },
})

const emit = defineEmits(['close'])

const { t } = useI18n()
const loading = ref(true)
const error = ref('')
const debugOpen = ref(false)
const debugConfig = ref(null)
const debugSteps = ref([])
const session = ref(null)
const wopiFormEl = ref(null)
const wopiFrameLoaded = ref(false)
const containerId = uid('office-editor')
const frameName = uid('wopi-frame')
let officeEditor = null
let disposed = false
let loadToken = 0

const debugEnabled = computed(() => Boolean(appState.user?.debugOffice))

const editorUrl = computed(() => {
  if (!session.value) return ''
  return wopiEditorUrl(session.value.actionUrl, session.value.product, isDarkMode())
})

function isDarkMode() {
  const explicit = document.documentElement.dataset.theme
  if (explicit === 'dark') return true
  if (explicit === 'light') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches || globalVars.darkMode === 'dark'
}

function postToEditor(messageId, values = {}) {
  try {
    const target = document.querySelector(`iframe[name="${frameName}"]`)?.contentWindow
    if (!target || !session.value?.actionUrl) return
    const origin = new URL(session.value.actionUrl).origin
    target.postMessage(JSON.stringify({
      MessageId: messageId,
      SendTime: Date.now(),
      Values: values,
    }), origin)
  } catch {
    /* ignore incompatible editor frames */
  }
}

function onMessage(event) {
  if (!session.value?.actionUrl) return
  let expectedOrigin = ''
  try {
    expectedOrigin = new URL(session.value.actionUrl).origin
  } catch {
    return
  }
  if (event.origin !== expectedOrigin) return
  let msg = event.data
  if (typeof msg === 'string') {
    try { msg = JSON.parse(msg) } catch { return }
  }
  if (msg?.MessageId === 'App_LoadingStatus') {
    const status = msg?.Values?.Status
    if (status === 'Frame_Ready' || status === 'Document_Loaded') {
      postToEditor('Host_PostmessageReady')
      loading.value = false
    }
  } else if (msg?.MessageId === 'UI_Close') {
    emit('close')
  }
}

function destroyOnlyOffice() {
  try {
    officeEditor?.destroyEditor?.()
  } catch {
    /* ignore */
  }
  officeEditor = null
}

async function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-office-sdk="${CSS.escape(src)}"]`)
    if (existing) {
      if (existing.dataset.loaded === 'true') return resolve()
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error(t('onlyoffice.setupError'))), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.dataset.officeSdk = src
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true'
      resolve()
    }, { once: true })
    script.addEventListener('error', () => reject(new Error(t('onlyoffice.setupError'))), { once: true })
    document.head.appendChild(script)
  })
}

async function loadWopi(token) {
  debugSteps.value = []
  debugSteps.value.push(`✅ ${t('onlyoffice.configCheck')}`)
  session.value = await fetchWopiSession(props.item)
  debugSteps.value.push(`✅ ${t('onlyoffice.serverConnection')}`)
  if (disposed || token !== loadToken) return
  loading.value = true
  error.value = ''
  await nextTick()
  wopiFormEl.value?.submit()
  setTimeout(() => {
    if (!disposed && token === loadToken && loading.value) loading.value = false
  }, 4000)
}

function onWopiFrameLoad() {
  wopiFrameLoaded.value = true
  loading.value = false
  const success = `✅ ${t('onlyoffice.editorSuccess')}`
  if (!debugSteps.value.includes(success)) debugSteps.value.push(success)
}

async function loadOnlyOffice(token) {
  debugSteps.value = []
  debugSteps.value.push(`✅ ${t('onlyoffice.configCheck')}`)
  const config = props.publicHash
    ? await fetchPublicOfficeConfig({
        hash: props.publicHash,
        path: props.item.path,
        password: props.publicPassword,
      })
    : await fetchOfficeConfig(props.item)
  if (disposed || token !== loadToken) return
  debugConfig.value = config
  debugSteps.value.push(`✅ ${t('onlyoffice.apiRequest')}`)
  config.type = window.innerWidth <= 700 ? 'mobile' : 'desktop'
  const serverUrl = String(globalVars.onlyOfficeUrl || '').replace(/\/+$/, '')
  if (!serverUrl) throw new Error(t('onlyoffice.setupError'))
  await loadScript(`${serverUrl}/web-apps/apps/api/documents/api.js`)
  if (disposed || token !== loadToken) return
  debugSteps.value.push(`✅ ${t('onlyoffice.serverConnection')}`)
  if (!window.DocsAPI?.DocEditor) throw new Error(t('onlyoffice.setupError'))
  destroyOnlyOffice()
  await nextTick()
  officeEditor = new window.DocsAPI.DocEditor(containerId, {
    ...config,
    documentServerUrl: `${serverUrl}/`,
    width: '100%',
    height: '100%',
  })
  loading.value = false
  debugSteps.value.push(`✅ ${t('onlyoffice.editorSuccess')}`)
}

async function load() {
  const token = ++loadToken
  loading.value = true
  error.value = ''
  session.value = null
  wopiFrameLoaded.value = false
  try {
    if (props.kind === 'wopi') await loadWopi(token)
    else await loadOnlyOffice(token)
  } catch (err) {
    if (!disposed && token === loadToken) {
      loading.value = false
      error.value = err?.message || t('ui.couldNotLoadFileContent')
      debugSteps.value.push(`❌ ${t('onlyoffice.setupError')}: ${error.value}`)
      if (debugEnabled.value) debugOpen.value = true
    }
  }
}

onMounted(() => {
  window.addEventListener('message', onMessage)
  if (debugEnabled.value) debugOpen.value = true
  load()
})

watch(() => [props.kind, props.item?.path, props.publicHash], () => {
  if (!disposed) load()
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('message', onMessage)
  destroyOnlyOffice()
})
</script>

<template>
  <div class="office-editor" :class="`office-editor--${kind}`">
    <template v-if="kind === 'wopi'">
      <form
        v-if="session"
        ref="wopiFormEl"
        :action="editorUrl"
        method="post"
        :target="frameName"
        class="office-wopi-form"
      >
        <input name="access_token" :value="session.accessToken" type="hidden" />
        <input name="access_token_ttl" :value="session.accessTokenTtl" type="hidden" />
      </form>
      <iframe
        v-if="session"
        :name="frameName"
        :title="item.name"
        class="office-editor-frame"
        allow="clipboard-read *; clipboard-write *; fullscreen"
        allowfullscreen
        @load="onWopiFrameLoad"
      ></iframe>
    </template>
    <div v-else :id="containerId" class="office-editor-container"></div>

    <button
      v-if="debugEnabled || error"
      type="button"
      class="btn flat office-debug-button"
      @click="debugOpen = true"
    >
      {{ t('onlyoffice.debug') }}
    </button>

    <div v-if="loading" class="office-editor-state">
      <LoadingSpinner size="small" />
      <span>{{ t('ui.loadingContent') }}</span>
    </div>
    <div v-else-if="error" class="office-editor-state error">
      <span>{{ error }}</span>
      <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
    </div>

    <OfficeDebugDialog
      v-model:open="debugOpen"
      :config="debugConfig"
      :item="item"
      :steps="debugSteps"
      :error="error"
      :public-hash="publicHash"
      :wopi-session="session"
    />
  </div>
</template>
