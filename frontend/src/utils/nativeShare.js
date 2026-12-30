import { getDownloadUrl } from '../api/client.js'
import { getPublicDownloadUrl } from '../api/publicShare.js'

export function canNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.isSecureContext
}

export async function nativeShareFile(item, { source, publicHash = '' } = {}) {
  if (!canNativeShare()) throw new Error('Sharing is not supported on this device')
  const filename = item?.name || String(item?.path || '').split('/').pop() || 'file'
  const url = publicHash
    ? getPublicDownloadUrl(publicHash, [item.path])
    : getDownloadUrl(source || item.source, [item.path])
  try {
    if (typeof navigator.canShare === 'function') {
      const response = await fetch(url, { credentials: 'same-origin' })
      if (!response.ok) throw new Error(`Download failed (${response.status})`)
      const blob = await response.blob()
      const file = new File([blob], filename, { type: blob.type || item?.type || 'application/octet-stream' })
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename })
        return
      }
    }
    await navigator.share({ url, title: filename })
  } catch (err) {
    if (err?.name === 'AbortError') return
    throw err
  }
}

export async function nativeShareLink({ title = '', text = '', url = '' } = {}) {
  if (!canNativeShare()) throw new Error('Sharing is not supported on this device')
  try {
    await navigator.share({ title, text, url })
  } catch (err) {
    if (err?.name !== 'AbortError') throw err
  }
}
