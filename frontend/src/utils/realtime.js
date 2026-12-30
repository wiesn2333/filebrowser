import { appState } from '../store/app.js'
import { apiPath } from '../config.js'
import { showToast } from '../composables/useToasts.js'
import { t } from '../i18n/index.js'

let source = null
let reconnectTimer = null
let manualClose = false
let authFailed = false

export function stopRealtime() {
  manualClose = true
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = null
  if (source) {
    try { source.close() } catch { /* ignore */ }
    source = null
  }
  appState.realtimeActive = false
}

function scheduleReconnect() {
  if (manualClose || authFailed) return
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connectRealtime()
  }, 5000)
}

function handleEvent(eventType, message) {
  if (eventType === 'heartbeat') return
  if (eventType === 'notification') {
    if (message === 'the server is shutting down') {
      showToast({ title: t('events.serverShutdown') })
      appState.realtimeActive = false
    }
    return
  }
  if (eventType === 'acknowledge') {
    appState.realtimeActive = true
    return
  }
  if (eventType === 'sourceUpdate') {
    window.dispatchEvent(new CustomEvent('sourceUpdateEvent', { detail: message }))
    return
  }
  if (eventType === 'fileWatch') {
    let detail = message
    if (typeof detail === 'string') { try { detail = JSON.parse(detail) } catch { /* ignore */ } }
    window.dispatchEvent(new CustomEvent('fileWatchEvent', { detail }))
    return
  }
  if (eventType === 'onlyOfficeLog') {
    window.dispatchEvent(new CustomEvent('onlyOfficeLogEvent', { detail: message }))
    return
  }
  window.dispatchEvent(new CustomEvent('fbRealtimeEvent', { detail: { eventType, message } }))
}

export function connectRealtime() {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return
  if (!appState.user?.username) return
  if (source) return
  manualClose = false
  const sessionId = encodeURIComponent(appState.sessionId || '')
  const url = apiPath(`events?sessionId=${sessionId}`)
  try {
    source = new EventSource(url)
  } catch {
    appState.realtimeActive = false
    scheduleReconnect()
    return
  }
  source.onopen = () => {
    appState.realtimeActive = true
    appState.realtimeDownCount = 0
    if (!appState.realtimeEverConnected) {
      appState.realtimeEverConnected = true
    } else if (!manualClose) {
      showToast({ title: t('events.reconnected') })
    }
  }
  source.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      handleEvent(data?.eventType, data?.message)
    } catch { /* ignore malformed events */ }
  }
  source.onerror = () => {
    try { source?.close() } catch { /* ignore */ }
    source = null
    appState.realtimeActive = false
    if (source === null) appState.realtimeDownCount = (appState.realtimeDownCount || 0) + 1
    if (appState.realtimeDownCount === 2 && !manualClose) showToast({ title: t('events.connectionLost') })
    scheduleReconnect()
  }
}

export function startRealtime() {
  manualClose = false
  authFailed = false
  appState.realtimeDownCount = 0
  connectRealtime()
}
