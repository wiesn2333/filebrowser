import { request, getApiUrl } from './client.js'
import { appState } from '../store/app.js'

export function normalizeScopePath(path) {
  let value = String(path ?? '/').trim()
  if (!value) value = '/'
  if (!value.startsWith('/')) value = `/${value}`
  value = value.replace(/\/+/g, '/')
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

export function joinScopePath(scope, relative) {
  const base = normalizeScopePath(scope)
  const rel = String(relative ?? '').replace(/^\/+/, '').replace(/\/+$/, '')
  if (!rel) return base
  return base === '/' ? `/${rel}` : `${base}/${rel}`
}

function asList(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.results)) return data.results
  return []
}

// GET /api/tools/search — largest files/folders ("Size Analyzer")
export async function sizeAnalyzerSearch({ source, path = '/', minSizeMb = 100, includeFolders = true, signal } = {}) {
  const size = Math.max(0, Math.trunc(Number(minSizeMb) || 0))
  let query = `type:largerThan=${size}`
  if (!includeFolders) query += ' type:file'
  const scopePath = normalizeScopePath(path)
  const data = await request('tools/search', {
    params: {
      query,
      sources: source,
      scope: `${source}:${scopePath}`,
      largest: 'true',
    },
    signal,
  })
  return asList(data)
}

// GET /api/tools/search — advanced search with repeated terms and filters
export async function advancedSearch({
  terms = [],
  termJoin = 'or',
  query = '',
  sources = [],
  scopePath = '/',
  limit = '',
  signal,
} = {}) {
  const cleanTerms = (Array.isArray(terms) ? terms : [])
    .map((term) => String(term ?? '').trim())
    .filter(Boolean)
  const sourceList = (Array.isArray(sources) ? sources : [sources])
    .map((source) => String(source ?? '').trim())
    .filter(Boolean)

  const params = {}
  const prefixQuery = String(query ?? '').trim()
  if (cleanTerms.length > 0) {
    params.terms = cleanTerms
    if (termJoin === 'and') params.termJoin = 'and'
    if (prefixQuery) params.query = prefixQuery
  } else if (prefixQuery) {
    params.query = prefixQuery
  }

  if (sourceList.length > 0) params.sources = sourceList.join(',')

  const normalizedScope = normalizeScopePath(scopePath)
  if (normalizedScope !== '/' && sourceList.length > 0) {
    params.scope = sourceList.map((source) => `${source}:${normalizedScope}`)
  }

  const parsedLimit = Math.trunc(Number(limit))
  if (Number.isFinite(parsedLimit) && parsedLimit > 0) params.limit = String(parsedLimit)

  const data = await request('tools/search', { params, signal })
  return asList(data)
}

// GET /api/tools/duplicate-finder
export async function duplicateFinder({ source, scope = '/', minSizeMb = 1, signal } = {}) {
  const data = await request('tools/duplicate-finder', {
    params: {
      source,
      scope: normalizeScopePath(scope),
      minSizeMb: String(Math.max(0, Math.trunc(Number(minSizeMb) || 0))),
    },
    signal,
  })
  return {
    groups: Array.isArray(data?.groups) ? data.groups : [],
    incomplete: Boolean(data?.incomplete),
    reason: data?.reason || '',
  }
}

// GET /api/tools/file-watcher
export async function fileWatcher({ source, path, lines = 10, signal } = {}) {
  return request('tools/file-watcher', {
    params: {
      source,
      path: normalizeScopePath(path),
      lines: String(Math.min(50, Math.max(1, Math.trunc(Number(lines) || 10)))),
    },
    signal,
  })
}

// GET /api/tools/file-watcher/sse
export function fileWatcherSseUrl({ source, path, lines = 10, interval = 5 } = {}) {
  return getApiUrl('tools/file-watcher/sse', {
    source,
    path: normalizeScopePath(path),
    lines: String(Math.min(50, Math.max(1, Math.trunc(Number(lines) || 10)))),
    interval: String(Math.trunc(Number(interval) || 5)),
    sessionId: appState.sessionId,
  })
}

function buildActivityParams({
  from,
  to,
  scope,
  eventType,
  username,
  page,
  limit,
} = {}) {
  const params = {}
  if (from !== undefined && from !== null && from !== '') params.from = String(from)
  if (to !== undefined && to !== null && to !== '') params.to = String(to)
  if (scope) params.scope = String(scope)
  if (eventType) params.eventType = String(eventType)
  if (username) params.username = String(username)
  if (page !== undefined && page !== null) params.page = String(page)
  if (limit !== undefined && limit !== null) params.limit = String(limit)
  return params
}

// GET /api/tools/activity
export async function fetchActivity(options = {}, signal) {
  return request('tools/activity', {
    params: buildActivityParams(options),
    signal,
  })
}

// GET /api/tools/activity/export (returns URL for browser download)
export function activityExportUrl(options = {}) {
  return getApiUrl('tools/activity/export', buildActivityParams(options))
}
