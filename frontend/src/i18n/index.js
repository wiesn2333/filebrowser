import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import { locales } from './locales.js'

export { locales }

export const rtlLanguages = ['ar', 'he']
export const toStandardLocale = (id) => locales[id]?.tag ?? id

function idByTag(tag) {
  return Object.keys(locales).find((id) => locales[id]?.tag === tag)
}

function detectLocaleFromTag(browserLocale) {
  const normalized = String(browserLocale || '').toLowerCase()
  if (!normalized) return undefined
  if (normalized === 'zh-hk') return 'zhTW'
  const prefix = normalized.split('-')[0]
  return (
    idByTag(normalized) ||
    idByTag(prefix) ||
    Object.keys(locales).find((id) => locales[id]?.tag?.startsWith(`${prefix}-`))
  )
}

export function detectLocale() {
  const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean)
  for (const candidate of candidates) {
    const id = detectLocaleFromTag(candidate)
    if (id) return id
  }
  return 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en },
})

const localeModules = import.meta.glob('./locales/*.json')

function applyDocumentLocale(locale) {
  const tag = toStandardLocale(locale)
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('lang', tag)
    document.documentElement.setAttribute('dir', rtlLanguages.includes(locale) ? 'rtl' : 'ltr')
  }
}

export async function setLocale(locale) {
  let target = locales[locale] ? locale : 'en'
  if (target !== 'en' && !i18n.global.availableLocales.includes(target)) {
    const loader = localeModules[`./locales/${locales[target].file}.json`]
    if (!loader) {
      target = 'en'
    } else {
      try {
        const messages = (await loader()).default
        i18n.global.setLocaleMessage(target, messages)
      } catch (err) {
        console.error('Failed to load locale', locale, err)
        target = 'en'
      }
    }
  }
  i18n.global.locale.value = target
  applyDocumentLocale(target)
  return target
}

export function currentLocale() {
  return i18n.global.locale.value
}

export function t(key, params) {
  return params === undefined ? i18n.global.t(key) : i18n.global.t(key, params)
}

applyDocumentLocale('en')

export default i18n
