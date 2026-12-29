import { t } from '../../i18n/index.js'

export async function copyText(text) {
  const value = String(text ?? '')
  if (!value) return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // fall through to legacy fallback
  }
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

export function formatUnix(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return '—'
  return new Date(value * 1000).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatExpiry(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return t('general.permanent')
  return formatUnix(value)
}

export function isPasswordPromptError(err) {
  return err?.status === 401 && /X-Password/i.test(String(err?.message || ''))
}

export function cloneDeep(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value))
}
