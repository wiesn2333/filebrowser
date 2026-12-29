import { appState, nextSessionId } from '../store/app.js'
import { apiPath, globalVars } from '../config.js'

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function buildUrl(path, params = {}) {
  let url = apiPath(String(path).replace(/^\//, ''))
  const query = []
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry === undefined || entry === null || entry === '') continue
        query.push(`${encodeURIComponent(key)}=${encodeURIComponent(entry)}`)
      }
    } else {
      query.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    }
  }
  if (query.length) url += `?${query.join('&')}`
  return url
}

async function parseError(res) {
  let text = ''
  try {
    text = await res.text()
  } catch {
    // ignore
  }
  if (!text) return res.statusText || `Request failed (${res.status})`
  try {
    const data = JSON.parse(text)
    return data.message || data.error || text
  } catch {
    return text
  }
}

export async function request(path, { params, method = 'GET', body, headers = {}, signal, rawBody = false } = {}) {
  const opts = {
    method,
    credentials: 'same-origin',
    headers: {
      sessionId: appState.sessionId,
      ...headers,
    },
    signal,
  }
  if (body !== undefined) {
    if (rawBody || body instanceof FormData || body instanceof Blob || body instanceof ArrayBuffer || typeof body === 'string') {
      opts.body = body
    } else {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
  }

  let res
  try {
    res = await fetch(buildUrl(path, params), opts)
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new ApiError('Failed to connect to the server', 0)
  }

  if (res.status === 401) {
    if (String(path) !== 'auth/login') appState.user = null
    const message = await parseError(res)
    throw new ApiError(message || (String(path) === 'auth/login' ? 'Invalid credentials' : 'Session expired. Sign in again.'), 401)
  }
  if (!res.ok) {
    throw new ApiError(await parseError(res), res.status)
  }
  if (res.status === 204) return null
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('application/json')) return res.json()
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export function getApiUrl(path, params = {}) {
  return buildUrl(path, params)
}

// ---- Auth ---------------------------------------------------------------

export async function login(username, password, otp = '') {
  return request('auth/login', {
    method: 'POST',
    params: { username },
    headers: {
      'X-Password': encodeURIComponent(password),
      'X-Secret': otp,
    },
    rawBody: true,
    body: '',
  })
}

export async function logout() {
  let result = null
  try {
    result = await request('auth/logout', { method: 'POST', rawBody: true, body: '' })
  } catch {
    // ignore logout network errors
  }
  nextSessionId()
  return result
}

export async function getSelf() {
  return request('users', { params: { username: 'self' } })
}

// ---- Settings / sources ------------------------------------------------

export async function getSources() {
  const data = await request('settings/sources')
  return normalizeSources(data)
}

function normalizeSources(data) {
  if (!data) return {}
  if (Array.isArray(data)) {
    const map = {}
    for (const entry of data) {
      if (!entry) continue
      const name = entry.name || entry.source || entry.path || `Source ${Object.keys(map).length + 1}`
      map[name] = {
        name,
        ...entry,
        status: entry.status || 'ready',
        used: entry.used ?? 0,
        total: entry.total ?? 0,
      }
    }
    return map
  }
  const map = {}
  for (const [name, entry] of Object.entries(data)) {
    map[name] = {
      name,
      ...(entry && typeof entry === 'object' ? entry : {}),
      status: entry?.status || 'ready',
    }
  }
  return map
}

// ---- Resources ---------------------------------------------------------

export function splitPathSegments(path) {
  return String(path || '').split('/').filter(Boolean).map((segment) => decodeURIComponent(segment))
}

export function encodePath(path) {
  return splitPathSegments(path).map((segment) => encodeURIComponent(segment)).join('/')
}

export function joinPath(base, ...parts) {
  const cleaned = [base, ...parts].filter((part) => part !== undefined && part !== null && part !== '')
  const joined = cleaned.join('/').replace(/\/+/g, '/')
  return joined.startsWith('/') ? joined : `/${joined}`
}

export function parentPath(path) {
  const normalized = String(path || '/').replace(/\/+$/, '')
  if (!normalized || normalized === '/') return '/'
  const index = normalized.lastIndexOf('/')
  return index <= 0 ? '/' : normalized.slice(0, index)
}

export function baseName(path) {
  const normalized = String(path || '').replace(/\/+$/, '')
  const index = normalized.lastIndexOf('/')
  return index === -1 ? normalized : normalized.slice(index + 1)
}

function guessMime(name) {
  const ext = String(name || '').toLowerCase().split('.').pop()
  const map = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', heic: 'image/heic',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska',
    mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', m4a: 'audio/mp4',
    pdf: 'application/pdf', epub: 'application/epub+zip', zip: 'application/zip',
    txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', json: 'application/json', html: 'text/html', css: 'text/css', js: 'text/javascript', ts: 'text/typescript', yml: 'text/yaml', yaml: 'text/yaml', xml: 'application/xml',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  }
  return map[ext] || 'application/octet-stream'
}

function normalizeItem(raw, source, parent) {
  const name = raw.name || baseName(raw.path)
  const isDir = raw.type === 'directory' || raw.isDir === true || raw.isDir === 'true'
  const path = raw.path || joinPath(parent, name) + (isDir ? '/' : '')
  return {
    ...raw,
    name,
    source: raw.source || source,
    path: path.startsWith('/') ? path : `/${path}`,
    type: isDir ? 'directory' : (raw.type || guessMime(name)),
    isDir,
    size: raw.size ?? 0,
    modified: raw.modified || raw.modifiedAt || raw.modifiedTime || '',
    created: raw.created || raw.createdAt || '',
    isShared: Boolean(raw.isShared),
  }
}

export function normalizeResource(data, source, path) {
  if (!data || typeof data !== 'object') {
    throw new ApiError('Unexpected response from server', 500)
  }
  if (data.type === 'directory') {
    const rawItems = Array.isArray(data.items)
      ? data.items
      : [...(data.folders || []), ...(data.files || [])]
    const items = rawItems.map((item) => normalizeItem(item, data.source || source, data.path || path))
    const pinned = new Set(data.pinnedItems || [])
    for (const item of items) item.pinned = pinned.has(item.name)
    items.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    })
    return {
      ...data,
      type: 'directory',
      source: data.source || source,
      path: data.path || path || '/',
      name: data.name || baseName(data.path || path) || source,
      items,
    }
  }
  const normalized = normalizeItem(data, source, parentPath(path))
  return {
    ...normalized,
    type: data.type || guessMime(normalized.name),
  }
}

export async function fetchResource(source, path, { content = false, signal } = {}) {
  const params = { source, path: path || '/' }
  if (content) params.content = 'true'
  const data = await request('resources', { params, signal })
  return normalizeResource(data, source, path || '/')
}

export async function fetchTextContent(source, path, signal) {
  const data = await request('resources', { params: { source, path, content: 'true' }, signal })
  if (data && typeof data === 'object' && 'content' in data) return data.content ?? ''
  if (typeof data === 'string') return data
  return ''
}

export async function createFolder(source, parent, name) {
  const target = joinPath(parent, name)
  await request('resources', {
    method: 'POST',
    params: { source, path: target, isDir: 'true' },
    rawBody: true,
    body: '',
  })
}

export async function uploadFile(source, dir, file, onProgress) {
  const target = joinPath(dir, file.name)
  if (typeof XMLHttpRequest !== 'undefined' && onProgress) {
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${buildUrl('resources', { source, path: target, override: 'true' })}`, true)
      xhr.withCredentials = true
      xhr.setRequestHeader('sessionId', appState.sessionId)
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve()
        else reject(new ApiError(xhr.responseText || xhr.statusText || 'Upload failed', xhr.status))
      }
      xhr.onerror = () => reject(new ApiError('Upload failed', 0))
      xhr.send(file)
    })
  } else {
    await request('resources', {
      method: 'POST',
      params: { source, path: target, override: 'true' },
      body: file,
      rawBody: true,
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
      },
    })
  }
}

export async function deleteItems(items) {
  const payload = items.map((item) => ({ source: item.source, path: item.path }))
  return request('resources/bulk', {
    method: 'DELETE',
    body: payload,
    rawBody: false,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function moveCopyItems({ items, action, destDir }) {
  const body = {
    items: items.map((item) => ({
      fromSource: item.source,
      fromPath: item.path,
      toSource: item.source,
      toPath: joinPath(destDir, item.name),
    })),
    action,
    overwrite: false,
    rename: false,
  }
  return request('resources', {
    method: 'PATCH',
    body,
    rawBody: false,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function renameItem(item, newName) {
  const newPath = joinPath(parentPath(item.path), newName)
  return request('resources', {
    method: 'PATCH',
    body: {
      items: [{
        fromSource: item.source,
        fromPath: item.path,
        toSource: item.source,
        toPath: newPath,
      }],
      action: 'rename',
      overwrite: false,
      rename: false,
    },
    rawBody: false,
    headers: { 'Content-Type': 'application/json' },
  })
}

function mediaIsStreamFile(item) {
  const type = String(item?.type || '').toLowerCase()
  const name = String(item?.name || item?.path || '').toLowerCase()
  return type.startsWith('audio/') || type.startsWith('video/') || /\.(mp3|wav|ogg|flac|m4a|aac|mp4|webm|mkv|mov|avi)$/.test(name)
}

export function getInlineUrl(source, path) {
  return buildUrl('resources/download', {
    source,
    file: path,
    inline: 'true',
  })
}

export function getRawViewUrl(source, path, viewToken) {
  const params = { source, file: path }
  if (viewToken) params.viewToken = viewToken
  return buildUrl('resources/view', params)
}

export function getMediaStreamUrl(source, path, viewToken) {
  const params = { source, file: path }
  if (viewToken) params.viewToken = viewToken
  return buildUrl('media/stream', params)
}

export function getItemViewUrl(item) {
  if (mediaIsStreamFile(item) && item?.viewToken) {
    return getMediaStreamUrl(item.source, item.path, item.viewToken)
  }
  if (item?.viewToken && !mediaIsStreamFile(item)) {
    return getRawViewUrl(item.source, item.path, item.viewToken)
  }
  return getInlineUrl(item.source, item.path)
}

export function getDownloadUrl(source, paths) {
  return buildUrl('resources/download', {
    source,
    file: paths,
    algo: 'zip',
    sessionId: appState.sessionId,
  })
}

export function triggerDownload(source, paths) {
  const link = document.createElement('a')
  link.href = getDownloadUrl(source, paths)
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  setTimeout(() => link.remove(), 100)
}

// ---- Search ------------------------------------------------------------

export async function searchResources(query, sources, signal) {
  const sourceList = Array.isArray(sources) ? sources : [sources]
  const data = await request('tools/search', {
    params: { query, sources: sourceList.join(',') },
    signal,
  })
  const list = Array.isArray(data) ? data : (data?.items || data?.results || [])
  return list.map((raw) => normalizeItem(raw, raw.source || sourceList[0], '/'))
}

// ---- Shares ------------------------------------------------------------

export async function createShare({ source, path, title, password = '', allowModify = false, allowDelete = false, allowCreate = false }) {
  const payload = {
    path,
    source,
    expires: '',
    unit: 'hours',
    shareType: 'normal',
    title: title || baseName(path),
    description: '',
    password,
    disableAnonymous: false,
    disableDownload: false,
    disableFileViewer: false,
    allowModify,
    allowDelete,
    allowCreate,
    allowReplacements: false,
    maxBandwidth: 0,
    downloadsLimit: 0,
    keepAfterExpiration: false,
    showHidden: false,
    hash: '',
  }
  return request('share', { method: 'POST', body: payload, rawBody: false, headers: { 'Content-Type': 'application/json' } })
}

export async function listShares() {
  return request('share/list')
}

export function shareUrl(hash) {
  const origin = (globalVars.externalUrl || window.location.origin).replace(/\/+$/, '')
  return `${origin}${globalVars.baseURL}public/share/${hash}`
}
