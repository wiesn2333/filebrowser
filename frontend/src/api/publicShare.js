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
