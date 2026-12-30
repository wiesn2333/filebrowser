import { globalVars } from '../config.js'
import { appState } from '../store/app.js'

function extensionOf(item) {
  const name = String(item?.name || item?.path || '')
  const index = name.lastIndexOf('.')
  return index === -1 ? '' : name.slice(index + 1).toLowerCase()
}

export function officeViewingDisabled(item) {
  const disabled = String(appState.user?.disableOnlyOfficeExt || '').trim()
  if (!disabled) return false
  if (disabled === '*') return true
  const ext = extensionOf(item)
  if (!ext) return false
  return disabled.toLowerCase().split(/[\s,]+/).some((entry) => entry.replace(/^\./, '') === ext)
}

export function officeViewerKind(item, publicHash = '') {
  if (!item || item.isDir || item.type === 'directory') return ''
  if (officeViewingDisabled(item)) return ''
  const ext = extensionOf(item)
  const product = String(globalVars.officeProduct || '').toLowerCase()
  const extensions = globalVars.officeExtensions || {}
  if (product === 'collabora' && !publicHash && ext && Object.prototype.hasOwnProperty.call(extensions, ext)) {
    return 'wopi'
  }
  if (item.onlyOfficeId) return 'onlyoffice'
  return ''
}

export function wopiEditorUrl(actionUrl, product, dark) {
  if (product !== 'collabora') return actionUrl
  try {
    const url = new URL(actionUrl)
    url.searchParams.set('ui_defaults', `UITheme=${dark ? 'dark' : 'light'}`)
    return url.toString()
  } catch {
    return actionUrl
  }
}
