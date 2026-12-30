import { t, currentLocale, toStandardLocale } from '../i18n/index.js'

export function formatBytes(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units = ['B', 'kB', 'MB', 'GB', 'TB']
  let size = value
  let index = 0
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024
    index += 1
  }
  const digits = size >= 10 || index === 0 ? 0 : 1
  return `${size.toFixed(digits)} ${units[index]}`
}

export function formatModified(value, exact = false) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const now = Date.now()
  const diff = now - date.getTime()
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff >= 0 && diff < minute) return t('ui.justNow')
  if (diff >= 0 && diff < hour) return t('ui.minutesAgo', { count: Math.floor(diff / minute) })
  if (diff >= 0 && diff < day) return t('ui.hoursAgo', { count: Math.floor(diff / hour) })
  if (diff >= 0 && diff < 7 * day) return t('ui.daysAgo', { count: Math.floor(diff / day) })
  if (exact) {
    const pad = (n) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  return date.toLocaleDateString(toStandardLocale(currentLocale()), { year: 'numeric', month: 'short', day: 'numeric' })
}

export function iconForItem(item) {
  if (item.isDir || item.type === 'directory') return 'folder'
  const type = String(item.type || '').toLowerCase()
  const name = String(item.name || '').toLowerCase()
  if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|heic|heif|raw)$/.test(name)) return 'image-x-generic'
  if (type.startsWith('video/') || /\.(mp4|webm|mkv|mov|avi)$/.test(name)) return 'video-x-generic'
  if (type.startsWith('audio/') || /\.(mp3|wav|flac|ogg|m4a|aac)$/.test(name)) return 'audio-x-generic'
  if (type.includes('pdf') || name.endsWith('.pdf')) return 'text-x-generic'
  if (/\.(zip|tar|gz|7z|rar|bz2|xz)$/.test(name)) return 'folder-saved-search'
  if (name.endsWith('.glb') || name.endsWith('.gltf') || name.endsWith('.obj') || name.endsWith('.stl')) return 'applications-system'
  return 'text-x-generic'
}

export function isImageItem(item) {
  const type = String(item?.type || '').toLowerCase()
  return type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(item?.name || '')
}

export function isVideoItem(item) {
  const type = String(item?.type || '').toLowerCase()
  return type.startsWith('video/') || /\.(mp4|webm|ogv|mov|mkv)$/i.test(item?.name || '')
}

export function isAudioItem(item) {
  const type = String(item?.type || '').toLowerCase()
  return type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a|aac)$/i.test(item?.name || '')
}

export function isPdfItem(item) {
  const type = String(item?.type || '').toLowerCase()
  return type.includes('pdf') || /\.pdf$/i.test(item?.name || '')
}

export function isTextItem(item) {
  const type = String(item?.type || '').toLowerCase()
  return type.startsWith('text/') || type.includes('json') || type.includes('xml') || type.includes('yaml') ||
    /\.(txt|md|markdown|json|ya?ml|xml|csv|log|ini|conf|js|ts|css|html|htm|sh|py|go|rs|c|cpp|h)$/i.test(item?.name || '')
}
