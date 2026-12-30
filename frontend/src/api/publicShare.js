import { globalVars } from '../config.js'
import { normalizeResource, ApiError } from './client.js'

function buildPublicUrl(path, params = {}) {
  let url = `${globalVars.baseURL}public/api/${String(path).replace(/^\/+/, '')}`
  const query = []
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const entry of value) query.push(`${encodeURIComponent(key)}=${encodeURIComponent(entry)}`)
    } else {
      query.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    }
  }
  if (query.length) url += `?${query.join('&')}`
  return url
}

async function parseError(res) {
  let text = ''
  try { text = await res.text() } catch { /* ignore */ }
  if (!text) return res.statusText || `Request failed (${res.status})`
  try {
    const data = JSON.parse(text)
    return data.message || data.error || text
  } catch {
    return text
  }
}

async function publicRequest(path, { params = {}, method = 'GET', body, password = '', headers = {}, signal } = {}) {
  const opts = {
    method,
    credentials: 'same-origin',
    headers: { ...headers },
    signal,
  }
  if (password) opts.headers['X-SHARE-PASSWORD'] = encodeURIComponent(password)
  if (body !== undefined) {
    if (typeof body === 'string' || body instanceof Blob || body instanceof FormData) {
      opts.body = body
    } else {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
  }
  let res
  try {
    res = await fetch(buildPublicUrl(path, params), opts)
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new ApiError('Failed to connect to the server', 0)
  }
  if (!res.ok) throw new ApiError(await parseError(res), res.status)
  const ct = res.headers.get('content-type') || ''
  if (res.status === 204) return null
  if (ct.includes('application/json')) return res.json()
  const text = await res.text()
  if (!text) return null
  try { return JSON.parse(text) } catch { return text }
}

export async function fetchPublicShareInfo(hash, password = '', signal) {
  return publicRequest('share/info', { params: { hash }, password, signal })
}

export async function fetchPublicResource({ hash, path = '/', password = '', content = false, signal }) {
  const params = { hash, path: path || '/' }
  if (content) params.content = 'true'
  const data = await publicRequest('resources', { params, password, signal })
  const resource = normalizeResource(data, `share:${hash}`, path || '/')
  // Keep source marker for public preview URL resolution
  resource.source = `share:${hash}`
  if (resource.items) {
    for (const item of resource.items) item.source = `share:${hash}`
  }
  return resource
}

export async function fetchPublicOfficeConfig({ hash, path, password = '', signal }) {
  return publicRequest('office/config', {
    params: { hash, path },
    password: password || '',
    signal,
  })
}

export async function fetchPublicTextContent({ hash, path, password = '', signal }) {
  const data = await publicRequest('resources', {
    params: { hash, path, content: 'true' },
    password,
    signal,
  })
  if (data && typeof data === 'object' && 'content' in data) return data.content ?? ''
  if (typeof data === 'string') return data
  return ''
}

function isMedia(item) {
  const type = String(item?.type || '').toLowerCase()
  const name = String(item?.name || item?.path || '').toLowerCase()
  return type.startsWith('audio/') || type.startsWith('video/') || /\.(mp3|wav|ogg|flac|m4a|aac|mp4|webm|mkv|mov|avi)$/.test(name)
}

export function getPublicItemViewUrl(item, hash) {
  if (item?.viewToken) {
    const path = isMedia(item) ? 'media/stream' : 'resources/view'
    return buildPublicUrl(path, { hash, file: item.path, viewToken: item.viewToken })
  }
  return buildPublicUrl('resources/download', { hash, file: item.path, inline: 'true' })
}

export function getPublicDownloadUrl(hash, paths) {
  return buildPublicUrl('resources/download', { hash, file: paths, algo: 'zip' })
}

export function triggerPublicDownload(hash, paths) {
  const link = document.createElement('a')
  link.href = getPublicDownloadUrl(hash, paths)
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  setTimeout(() => link.remove(), 100)
}

// ---- Public share write operations --------------------------------------

function publicUploadSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `share-upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function xhrPublicUpload({ hash, path, body, password = '', overwrite = false, headers = {}, onProgress }) {
  const params = { hash, path, override: overwrite ? 'true' : undefined }
  const url = buildPublicUrl('resources', params)
  let xhr = null
  const promise = new Promise((resolve, reject) => {
    xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    xhr.withCredentials = true
    if (password) xhr.setRequestHeader('X-SHARE-PASSWORD', encodeURIComponent(password))
    for (const [key, value] of Object.entries(headers)) {
      if (value !== undefined && value !== null) xhr.setRequestHeader(key, String(value))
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
          try { data = JSON.parse(xhr.responseText) } catch { data = xhr.responseText }
        }
        resolve(data)
        return
      }
      let message = xhr.statusText || `Request failed (${xhr.status})`
      try {
        const parsed = JSON.parse(xhr.responseText)
        message = parsed.message || parsed.error || message
      } catch {
        if (xhr.responseText) message = xhr.responseText
      }
      const error = new ApiError(xhr.status === 409 ? 'conflict' : message, xhr.status)
      reject(error)
    }
    xhr.onerror = () => reject(new ApiError('Failed to connect to the server', 0))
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

export async function uploadPublicFile({ hash, dir = '/', file, name, password = '', overwrite = false, onProgress }) {
  const finalName = name || file.name
  const target = `${String(dir || '/').replace(/\/+$/, '')}/${finalName}`.replace(/\/+/g, '/')
  const chunkSize = 5 * 1024 * 1024
  if (file.size === 0 || file.size <= chunkSize) {
    await xhrPublicUpload({ hash, path: target, body: file, password, overwrite, headers: {
      'X-File-Upload-Session': publicUploadSessionId(),
      'X-File-Total-Size': String(file.size || 0),
    }, onProgress })
    return target
  }
  const sessionId = publicUploadSessionId()
  let offset = 0
  while (offset < file.size) {
    const end = Math.min(offset + chunkSize, file.size)
    const chunk = file.slice(offset, end)
    await xhrPublicUpload({ hash, path: target, body: chunk, password, overwrite, headers: {
      'X-File-Upload-Session': sessionId,
      'X-File-Chunk-Offset': String(offset),
      'X-File-Total-Size': String(file.size),
    }, onProgress: (fraction) => {
      if (typeof onProgress === 'function') {
        const sent = Math.min(1, offset / file.size + (chunk.size / file.size) * Math.min(1, Math.max(0, fraction || 0)))
        onProgress(sent)
      }
    } })
    offset = end
    if (typeof onProgress === 'function') onProgress(offset / file.size)
  }
  return target
}

export async function createPublicFolder({ hash, parent = '/', name, password = '', overwrite = false }) {
  const target = `${String(parent || '/').replace(/\/+$/, '')}/${name}`.replace(/\/+/g, '/')
  return publicRequest('resources', {
    method: 'POST',
    params: { hash, path: target, isDir: 'true', override: overwrite ? 'true' : undefined },
    body: '',
    password,
  })
}

export async function deletePublicItems({ hash, items, password = '' }) {
  const payload = items.map((item) => ({ source: item.source || '', path: item.path }))
  return publicRequest('resources/bulk', {
    method: 'DELETE',
    params: { hash },
    body: payload,
    password,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function renamePublicItem({ hash, item, newName, password = '', overwrite = false }) {
  const dir = String(item.path || '/').replace(/\/+$/, '')
  const idx = dir.lastIndexOf('/')
  const parent = idx <= 0 ? '' : dir.slice(0, idx)
  const toPath = `${parent}/${newName}`.replace(/\/+/g, '/')
  return publicRequest('resources', {
    method: 'PATCH',
    params: { hash },
    password,
    body: {
      items: [{ fromPath: item.path, toPath }],
      action: 'rename',
      overwrite,
      rename: false,
    },
  })
}
