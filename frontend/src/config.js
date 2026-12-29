// Runtime configuration injected by the FileBrowser backend into #app-config.
// In standalone dev (Vite) we fall back to sensible defaults.
function loadGlobalVars() {
  try {
    const el = document.querySelector('#app-config')
    if (el?.textContent) return JSON.parse(el.textContent)
  } catch {
    // fall through
  }
  return window.globalVars || {}
}

const raw = loadGlobalVars()

function normalizeBase(value) {
  let base = typeof value === 'string' && value.trim() ? value.trim() : '/'
  if (!base.startsWith('/')) base = `/${base}`
  if (!base.endsWith('/')) base = `${base}/`
  return base
}

export const globalVars = {
  name: 'FileBrowser',
  baseURL: '/',
  passwordAvailable: true,
  signup: false,
  oidcAvailable: false,
  noAuth: false,
  darkMode: 'auto',
  loginIcon: '',
  ...raw,
}

globalVars.baseURL = normalizeBase(globalVars.baseURL)
if (typeof window !== 'undefined') window.globalVars = globalVars

export function apiPath(path) {
  const clean = String(path || '').replace(/^\/+/, '')
  return `${globalVars.baseURL}api/${clean}`
}

export function publicApiPath(path) {
  const clean = String(path || '').replace(/^\/+/, '')
  return `${globalVars.baseURL}public/api/${clean}`
}

export function publicPath(path) {
  return `${globalVars.baseURL}${String(path || '').replace(/^\/+/, '')}`
}
