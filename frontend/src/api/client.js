import { appState, nextSessionId } from '../store/app.js'
import { apiPath, globalVars } from '../config.js'
import { t } from '../i18n/index.js'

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
  if (!text) return res.statusText || t('ui.requestFailed', { status: res.status })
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
    throw new ApiError(t('ui.failedToConnectToServer'), 0)
  }

  if (res.status === 401) {
    if (String(path) !== 'auth/login') appState.user = null
    const message = await parseError(res)
    throw new ApiError(message || (String(path) === 'auth/login' ? t('ui.invalidCredentials') : t('ui.sessionExpired')), 401)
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

export async function login(username, password, recaptcha = '', otp = '') {
  if (!recaptcha) recaptcha = ''
  if (!otp) otp = ''
  if (!password) password = ''
  return request('auth/login', {
    method: 'POST',
    params: { username, recaptcha },
    headers: {
      'X-Password': encodeURIComponent(password),
      'X-Secret': otp,
    },
    rawBody: true,
    body: '',
  })
}

export async function signup(username, password, otp = '') {
  const body = { username, password }
  if (otp) body.otp = otp
  return request('auth/signup', {
    method: 'POST',
    body,
  })
}

export async function generateOTP(username, password) {
  return request('auth/otp/generate', {
    method: 'POST',
    params: { username },
    headers: {
      'X-Password': encodeURIComponent(password || ''),
    },
  })
}

export async function verifyOTP(username, password, otp) {
  return request('auth/otp/verify', {
    method: 'POST',
    params: { username },
    headers: {
      'X-Password': encodeURIComponent(password || ''),
      'X-Secret': otp || '',
    },
  })
}

export async function changeRequiredPassword(username, currentPassword, newPassword, otp = '') {
  return request('auth/password/change-required', {
    method: 'POST',
    params: { username },
    headers: {
      'X-Password': encodeURIComponent(currentPassword || ''),
      'X-Secret': otp || '',
    },
    body: {
      password: newPassword,
      passwordConfirm: newPassword,
    },
  })
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function base64ToArrayBuffer(base64url) {
  let base64 = String(base64url).replace(/-/g, '+').replace(/_/g, '/')
  while (base64.length % 4) base64 += '='
  const binary = atob(base64)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return bytes.buffer
}

function preprocessPublicKeyOptions(options) {
  const opts = { ...options }
  if (typeof opts.challenge === 'string') opts.challenge = base64ToArrayBuffer(opts.challenge)
  if (opts.user && typeof opts.user.id === 'string') {
    opts.user = { ...opts.user, id: base64ToArrayBuffer(opts.user.id) }
  }
  if (Array.isArray(opts.allowCredentials)) {
    opts.allowCredentials = opts.allowCredentials.map((c) => ({
      ...c,
      id: typeof c.id === 'string' ? base64ToArrayBuffer(c.id) : c.id,
    }))
  }
  if (Array.isArray(opts.excludeCredentials)) {
    opts.excludeCredentials = opts.excludeCredentials.map((c) => ({
      ...c,
      id: typeof c.id === 'string' ? base64ToArrayBuffer(c.id) : c.id,
    }))
  }
  return opts
}

function formatCredentialResponse(cred) {
  return {
    id: cred.id,
    rawId: arrayBufferToBase64(cred.rawId),
    type: cred.type,
    response: {
      clientDataJSON: arrayBufferToBase64(cred.response.clientDataJSON),
      authenticatorData: arrayBufferToBase64(cred.response.authenticatorData),
      signature: arrayBufferToBase64(cred.response.signature),
      userHandle: cred.response.userHandle ? arrayBufferToBase64(cred.response.userHandle) : null,
    },
  }
}

export async function beginPasskeyLogin(username, password) {
  if (typeof navigator === 'undefined' || !navigator.credentials?.get) {
    throw new ApiError(t('login.failedLogin'), 0)
  }
  const body = await request('auth/webauthn/begin-login', {
    method: 'POST',
    params: { username },
    headers: {
      'X-Password': encodeURIComponent(password || ''),
    },
  })
  if (!body?.publicKey) throw new ApiError(t('login.failedLogin'), 500)
  const credential = await navigator.credentials.get({ publicKey: preprocessPublicKeyOptions(body.publicKey) })
  if (!credential) throw new ApiError(t('login.failedLogin'), 0)
  const formatted = formatCredentialResponse(credential)
  return request('auth/webauthn/finish-login', {
    method: 'POST',
    params: { session_id: body.sessionID },
    body: formatted,
  })
}

function formatAttestationResponse(cred) {
  return {
    id: cred.id,
    rawId: arrayBufferToBase64(cred.rawId),
    type: cred.type,
    response: {
      clientDataJSON: arrayBufferToBase64(cred.response.clientDataJSON),
      attestationObject: arrayBufferToBase64(cred.response.attestationObject),
      transports: typeof cred.response.getTransports === 'function' ? cred.response.getTransports() : [],
    },
  }
}

function passkeyUnsupportedError() {
  const err = new Error('Passkeys are not supported by this browser or device')
  err.name = 'NotSupportedError'
  return err
}

function passkeyActorPasswordHeaders(actorPassword) {
  if (actorPassword === undefined || actorPassword === null || actorPassword === '') {
    return {}
  }
  return { 'X-Password': encodeURIComponent(actorPassword) }
}

export async function beginPasskeyRegistration({ name = 'Passkey', actorPassword } = {}) {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !window.PublicKeyCredential ||
    !navigator.credentials?.create
  ) {
    throw passkeyUnsupportedError()
  }
  const headers = passkeyActorPasswordHeaders(actorPassword)
  const body = await request('auth/webauthn/begin-register', {
    method: 'POST',
    headers,
  })
  if (!body?.publicKey) throw new ApiError(t('profileSettings.passkeyAddFailed'), 500)
  const credential = await navigator.credentials.create({
    publicKey: preprocessPublicKeyOptions(body.publicKey),
  })
  if (!credential) {
    const err = new Error('Passkey registration was cancelled')
    err.name = 'NotAllowedError'
    throw err
  }
  const formatted = formatAttestationResponse(credential)
  return request('auth/webauthn/finish-register', {
    method: 'POST',
    params: { session_id: body.sessionID, name: name || 'Passkey' },
    headers,
    body: formatted,
  })
}

export async function deletePasskeyCredential(credentialId, actorPassword) {
  const headers = passkeyActorPasswordHeaders(actorPassword)
  return request(`auth/webauthn/${encodeURIComponent(credentialId)}`, {
    method: 'DELETE',
    headers,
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
      const name = entry.name || entry.source || entry.path || t('ui.sourceNumber', { number: Object.keys(map).length + 1 })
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
    throw new ApiError(t('ui.unexpectedResponse'), 500)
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

export async function putResource(source, path, content = '') {
  await request('resources', {
    method: 'PUT',
    params: { source, path },
    rawBody: true,
    body: content,
  })
}

export async function fetchOfficeConfig(item, { signal } = {}) {
  return request('office/config', {
    params: { source: item?.source, path: item?.path },
    signal,
  })
}

export async function fetchWopiSession(item, { signal } = {}) {
  return request('wopi/session', {
    params: { source: item?.source, path: item?.path },
    signal,
  })
}

export async function createFile(source, parent, name, content = '') {
  return putResource(source, joinPath(parent, name), content)
}

export function newUploadSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function xhrErrorMessage(xhr) {
  const fallback = xhr.statusText || t('ui.requestFailed', { status: xhr.status })
  if (!xhr.responseText) return fallback
  try {
    const data = JSON.parse(xhr.responseText)
    return data.message || data.error || fallback
  } catch {
    return xhr.responseText
  }
}

/**
 * Uploads bytes with XMLHttpRequest so chunk progress and abort are available.
 * The returned promise has an `abort()` method that rejects with AbortError.
 */
export function uploadResource(source, targetPath, body, { overwrite = false, headers = {}, onProgress } = {}) {
  let xhr = null
  const params = { source, path: targetPath }
  if (overwrite) params.override = 'true'
  const url = buildUrl('resources', params)
  const promise = new Promise((resolve, reject) => {
    xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    xhr.withCredentials = true
    xhr.setRequestHeader('sessionId', appState.sessionId)
    for (const [header, value] of Object.entries(headers)) {
      if (value !== undefined && value !== null) xhr.setRequestHeader(header, String(value))
    }
    if (typeof onProgress === 'function') {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(event.loaded / event.total)
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        let data = null
        if (xhr.responseText) {
          try {
            data = JSON.parse(xhr.responseText)
          } catch {
            data = xhr.responseText
          }
        }
        resolve(data)
        return
      }
      const error = new ApiError(
        xhr.status === 409 ? 'conflict' : xhrErrorMessage(xhr),
        xhr.status,
      )
      reject(error)
    }
    xhr.onerror = () => reject(new ApiError(t('ui.failedToConnectToServer'), 0))
    xhr.onabort = () => {
      const error = new Error('Upload aborted')
      error.name = 'AbortError'
      reject(error)
    }
    xhr.send(body)
  })
  promise.abort = () => {
    if (xhr && xhr.readyState !== XMLHttpRequest.DONE) xhr.abort()
  }
  return promise
}

export async function signalUploadPause(source, path) {
  return request('resources/pause', {
    method: 'POST',
    params: { source, path },
    rawBody: true,
    body: '',
  })
}

export async function uploadFile(source, dir, file, onProgress) {
  const target = joinPath(dir, file.name)
  await uploadResource(source, target, file, {
    overwrite: true,
    headers: {
      'X-File-Upload-Session': newUploadSessionId(),
      'X-File-Total-Size': String(file.size ?? 0),
    },
    onProgress: onProgress ? (fraction) => onProgress(Math.round(fraction * 100)) : undefined,
  })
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

export function getPreviewUrl(source, path, modified = '', size = 'small', atPercentage = null) {
  return buildUrl('resources/preview', {
    source,
    path,
    size,
    inline: 'true',
    key: modified ? Date.parse(modified) : undefined,
    atPercentage: atPercentage === null || atPercentage === undefined ? undefined : atPercentage,
  })
}

export async function fetchTextPreview(source, path, { signal } = {}) {
  return request('resources/preview/text', {
    params: { source, path },
    signal,
  })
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

export async function searchResources(query, sources, options = {}) {
  const sourceList = Array.isArray(sources) ? sources : [sources]
  const isSignal = typeof AbortSignal !== 'undefined' && options instanceof AbortSignal
  const opts = isSignal ? { signal: options } : (options || {})
  const params = {
    query,
    sources: sourceList.join(','),
    olderThan: opts.olderThan,
    newerThan: opts.newerThan,
    useWildcard: opts.useWildcard ? 'true' : undefined,
    scope: opts.scope,
  }
  const data = await request('tools/search', {
    params,
    signal: opts.signal,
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
