import { reactive } from 'vue'
import * as api from '../api/client.js'
import { setLocale, detectLocale, locales } from '../i18n/index.js'

function generateSessionId() {
  return Math.random().toString(36).slice(2, 10)
}

export const appState = reactive({
  sessionId: generateSessionId(),
  user: null,
  sources: {},
  sourcesLoaded: false,
  currentSource: '',
  currentPath: '/',
  currentTitle: '',
  currentIsFile: false,
  currentItem: null,
  bootstrapped: false,
  bootError: '',
  realtimeActive: false,
  realtimeDownCount: 0,
  realtimeEverConnected: false,
  previewDetailsOpen: false,
})

export function nextSessionId() {
  appState.sessionId = generateSessionId()
  return appState.sessionId
}

export function isAdmin() {
  return Boolean(appState.user?.permissions?.admin)
}

export function isLoggedIn() {
  return Boolean(appState.user?.username)
}

export function sourceNames() {
  return Object.keys(appState.sources || {})
}

export function defaultSource() {
  const names = sourceNames()
  if (!names.length) return ''
  return appState.currentSource && appState.sources[appState.currentSource]
    ? appState.currentSource
    : names[0]
}

export async function loadSources() {
  try {
    appState.sources = await api.getSources()
  } catch {
    appState.sources = {}
  }
  appState.sourcesLoaded = true
  const names = sourceNames()
  if (!appState.currentSource || !names.includes(appState.currentSource)) {
    appState.currentSource = names[0] || ''
  }
  return appState.sources
}

function initialLocale(user) {
  const candidate = user?.locale || (() => { try { return localStorage.getItem('userLocale') || '' } catch { return '' } })()
  const id = candidate && locales[candidate] ? candidate : detectLocale()
  void setLocale(id)
  return id
}

export async function refreshSelf() {
  const user = await api.getSelf()
  appState.user = user
  initialLocale(user)
  await loadSources()
  return user
}

export async function bootstrapSession() {
  if (appState.bootstrapped) return appState.user
  appState.bootError = ''
  try {
    await refreshSelf()
  } catch (err) {
    appState.user = null
    appState.bootError = err?.message || ''
  } finally {
    appState.bootstrapped = true
  }
  return appState.user
}

export async function loginUser(username, password) {
  await api.login(username, password)
  await refreshSelf()
  return appState.user
}

export async function logoutUser() {
  const result = await api.logout()
  appState.user = null
  appState.sources = {}
  appState.sourcesLoaded = false
  appState.currentSource = ''
  appState.currentPath = '/'
  appState.currentTitle = ''
  appState.currentIsFile = false
  appState.currentItem = null
  return result
}

export function setCurrentLocation({ source, path, title, isFile = false, item = null }) {
  if (source !== undefined) appState.currentSource = source
  if (path !== undefined) appState.currentPath = path
  if (title !== undefined) appState.currentTitle = title
  appState.currentIsFile = isFile
  appState.currentItem = item
}
