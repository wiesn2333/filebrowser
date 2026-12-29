import { createRouter, createWebHistory } from 'vue-router'
import { appState, bootstrapSession, isLoggedIn, loadSources, sourceNames, defaultSource } from '../store/app.js'
import { globalVars } from '../config.js'

// Route components are rendered by App.vue based on route.name; records exist
// for URL ownership, guards, history, and deep links.
const Empty = { name: 'RouteView', render: () => null }

const routes = [
  { path: '/login', name: 'login', component: Empty },
  { path: '/files/:path*', name: 'files', component: Empty },
  { path: '/settings', name: 'settings', component: Empty },
  { path: '/tools/:toolName?', redirect: '/files' },
  { path: '/:pathMatch(.*)*', redirect: '/files' },
]

export const router = createRouter({
  history: createWebHistory(globalVars.baseURL),
  routes,
})

function routeSegments(to) {
  const raw = to.params.path
  return (Array.isArray(raw) ? raw : raw ? [raw] : []).map((part) => String(part || ''))
}

router.beforeEach(async (to) => {
  if (!appState.bootstrapped) {
    await bootstrapSession()
  }

  if (to.name === 'login') {
    if (isLoggedIn()) return { name: 'files' }
    return true
  }

  if (!isLoggedIn()) {
    if (await bootstrapSession().then(() => isLoggedIn()).catch(() => false)) {
      // session restored
    } else {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
  }

  if (to.name === 'files') {
    if (!appState.sourcesLoaded) await loadSources()
    const names = sourceNames()
    if (names.length === 0) return true
    const segments = routeSegments(to)
    if (segments.length === 0) {
      return { name: 'files', params: { path: [defaultSource()] } }
    }
    const source = segments[0]
    if (!names.includes(source)) {
      return { name: 'files', params: { path: [defaultSource()] } }
    }
  }

  return true
})

router.afterEach((to) => {
  const appName = globalVars.name || 'FileBrowser'
  const label = to.name === 'login' ? 'Sign In'
    : to.name === 'settings' ? 'Settings'
    : to.name === 'tools' ? (to.params.toolName || 'Tools')
    : (appState.currentTitle || 'Files')
  document.title = `${appName} - ${label}`
})

export function filesRoute(source, path = '/', file = false) {
  const clean = String(path || '/').replace(/^\/+|\/+$/g, '')
  const parts = [String(source || ''), ...clean.split('/').filter(Boolean)]
  return { name: 'files', params: { path: parts } }
}
