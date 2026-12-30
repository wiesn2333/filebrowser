import hljs from 'highlight.js/lib/common'
import katex from 'katex'
import 'katex/dist/katex.min.css'

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function safeUrl(url) {
  const value = String(url || '').trim()
  if (/^(https?:|mailto:|\/|#)/i.test(value)) return escapeHtml(value)
  return '#'
}

function renderInline(text) {
  let out = escapeHtml(text)
  const stash = []
  const hold = (html) => {
    const token = `\u0000MATH_CODE_${stash.length}\u0000`
    stash.push(html)
    return token
  }
  out = out.replace(/`([^`]+)`/g, (_m, code) => hold(`<code>${code}</code>`))
  out = out.replace(/\$([^$\n]+)\$/g, (match, expression) => {
    try {
      return hold(katex.renderToString(expression, { throwOnError: false, displayMode: false }))
    } catch {
      return match
    }
  })
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) => `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`)
  for (let i = 0; i < stash.length; i += 1) {
    out = out.split(`\u0000MATH_CODE_${i}\u0000`).join(stash[i])
  }
  return out
}

function highlightCode(code, language) {
  const lang = String(language || '').toLowerCase()
  if (lang && hljs.getLanguage(lang)) {
    try {
      return `<code class="hljs language-${escapeHtml(lang)}">${hljs.highlight(code, { language: lang, ignoreIllegals: true }).value}</code>`
    } catch { /* fall back */ }
  }
  return `<code>${escapeHtml(code)}</code>`
}

export function renderMarkdown(source) {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n')
  const html = []
  let paragraph = []
  let listType = ''
  let inCode = false
  let codeLanguage = ''
  let codeLines = []
  let inMath = false
  let mathLines = []

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${paragraph.map(renderInline).join('<br>')}</p>`)
      paragraph = []
    }
  }
  const closeList = () => {
    if (listType) {
      html.push(listType === 'ul' ? '</ul>' : '</ol>')
      listType = ''
    }
  }
  const flushMath = () => {
    if (mathLines.length) {
      try {
        html.push(`<div class="markdown-math-block">${katex.renderToString(mathLines.join('\n'), { throwOnError: false, displayMode: true })}</div>`)
      } catch {
        html.push(`<pre>${escapeHtml(mathLines.join('\n'))}</pre>`)
      }
    }
    mathLines = []
  }

  for (const line of lines) {
    if (inMath) {
      if (line.trim() === '$$') {
        inMath = false
        flushMath()
      } else {
        mathLines.push(line)
      }
      continue
    }
    const trimmed = line.trim()
    if (!inCode && trimmed === '$$') {
      flushParagraph(); closeList()
      inMath = true
      mathLines = []
      continue
    }
    if (!inCode) {
      const singleMath = trimmed.match(/^\$\$(.+)\$\$$/)
      if (singleMath) {
        flushParagraph(); closeList()
        try {
          html.push(`<div class="markdown-math-block">${katex.renderToString(singleMath[1], { throwOnError: false, displayMode: true })}</div>`)
        } catch {
          html.push(`<pre>${escapeHtml(singleMath[1])}</pre>`)
        }
        continue
      }
    }
    const fence = trimmed.match(/^```(.*)$/)
    if (fence) {
      if (inCode) {
        html.push(`<pre>${highlightCode(codeLines.join('\n'), codeLanguage)}</pre>`)
        codeLines = []
        codeLanguage = ''
        inCode = false
      } else {
        flushParagraph(); closeList()
        inCode = true
        codeLanguage = fence[1].trim().split(/\s+/)[0] || ''
      }
      continue
    }
    if (inCode) {
      codeLines.push(line)
      continue
    }
    if (!trimmed) {
      flushParagraph(); closeList()
      continue
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      flushParagraph(); closeList()
      const level = heading[1].length
      html.push(`<h${level}>${renderInline(heading[2])}</h${level}>`)
      continue
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph(); closeList()
      html.push('<hr>')
      continue
    }
    if (/^>\s?/.test(line)) {
      flushParagraph(); closeList()
      html.push(`<blockquote>${renderInline(line.replace(/^>\s?/, ''))}</blockquote>`)
      continue
    }
    const ul = line.match(/^\s*[-*+]\s+(.*)$/)
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (ul || ol) {
      flushParagraph()
      const type = ul ? 'ul' : 'ol'
      if (listType !== type) {
        closeList()
        html.push(type === 'ul' ? '<ul>' : '<ol>')
        listType = type
      }
      html.push(`<li>${renderInline((ul || ol)[1])}</li>`)
      continue
    }
    paragraph.push(trimmed)
  }
  if (inCode) html.push(`<pre>${highlightCode(codeLines.join('\n'), codeLanguage)}</pre>`)
  if (inMath) flushMath()
  flushParagraph(); closeList()
  return html.join('\n')
}
