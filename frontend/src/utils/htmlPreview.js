import { getInlineUrl } from '../api/client.js'
import { getPublicItemViewUrl } from '../api/publicShare.js'

const BLOCKED_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'BASE', 'META', 'FRAME', 'FRAMESET'])
const URL_ATTRS = {
  IMG: ['src'],
  VIDEO: ['src', 'poster'],
  AUDIO: ['src'],
  SOURCE: ['src'],
  TRACK: ['src'],
  LINK: ['href'],
  IMAGE: ['href', 'xlink:href'],
  USE: ['href', 'xlink:href'],
}

function isRelativeReference(value) {
  const trimmed = String(value || '').trim()
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return false
  return !/^[a-z][a-z0-9+.-]*:/i.test(trimmed)
}

function resolveRelativePath(baseFilePath, reference) {
  const cleanRef = String(reference || '').split(/[?#]/)[0].trim()
  if (!cleanRef) return baseFilePath
  const baseParts = String(baseFilePath || '/').split('/').filter(Boolean)
  baseParts.pop()
  let ref = cleanRef
  if (ref.startsWith('/')) {
    baseParts.length = 0
    ref = ref.slice(1)
  }
  for (const part of ref.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') baseParts.pop()
    else baseParts.push(part)
  }
  return `/${baseParts.join('/')}`
}

function resourceUrl(item, source, publicHash, path) {
  if (publicHash) return getPublicItemViewUrl({ path }, publicHash)
  return getInlineUrl(source, path)
}

function rewriteCss(css, { item, source, publicHash }) {
  return String(css || '').replace(/url\(\s*(?:(['"])([^'"]+)\1|([^'")\s]+))\s*\)/gi, (match, quote, quoted, bare) => {
    const value = quoted ?? bare ?? ''
    if (!isRelativeReference(value)) return match
    const url = resourceUrl(item, source, publicHash, resolveRelativePath(item.path, value))
    return `url(${quote || ''}${url}${quote || ''})`
  })
}

export function sanitizeHtmlPreview(html, { item, source = '', publicHash = '' } = {}) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html')
  const walk = (node) => {
    for (const child of [...node.children]) {
      if (BLOCKED_TAGS.has(child.tagName)) {
        child.remove()
        continue
      }
      for (const attr of [...child.attributes]) {
        const name = attr.name.toLowerCase()
        const value = String(attr.value || '')
        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
          child.removeAttribute(attr.name)
          continue
        }
        if ((name === 'href' || name === 'src' || name === 'xlink:href') && /^\s*javascript:/i.test(value)) {
          child.removeAttribute(attr.name)
          continue
        }
        if (name === 'style') child.setAttribute('style', rewriteCss(value, { item, source, publicHash }))
      }
      const attrs = URL_ATTRS[child.tagName] || []
      for (const attrName of attrs) {
        const value = child.getAttribute(attrName)
        if (!value || !isRelativeReference(value)) continue
        if (child.tagName === 'A') continue
        const target = resourceUrl(item, source, publicHash, resolveRelativePath(item.path, value))
        child.setAttribute(attrName, target)
      }
      if (child.tagName === 'STYLE') child.textContent = rewriteCss(child.textContent, { item, source, publicHash })
      walk(child)
    }
  }
  walk(doc.documentElement)

  const csp = "default-src 'none'; script-src 'none'; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; style-src 'self' https: 'unsafe-inline' data:; font-src 'self' https: data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'"
  const head = `<meta http-equiv="Content-Security-Policy" content="${csp}">${doc.head?.innerHTML || ''}`
  return `<!doctype html><html><head>${head}</head><body>${doc.body?.innerHTML || ''}</body></html>`
}
