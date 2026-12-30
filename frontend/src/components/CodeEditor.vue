<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { editorConfig } from '../utils/editorConfig.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  filename: { type: String, default: '' },
  ariaLabel: { type: String, default: 'Editor' },
})

const emit = defineEmits(['update:modelValue', 'scroll'])

const editorEl = ref(null)
let ace = null
let editor = null
let applyingExternal = false
let resizeObserver = null
let themeObserver = null

const MODE_LOADERS = {
  javascript: () => import('ace-builds/src-noconflict/mode-javascript.js'),
  typescript: () => import('ace-builds/src-noconflict/mode-typescript.js'),
  json: () => import('ace-builds/src-noconflict/mode-json.js'),
  markdown: () => import('ace-builds/src-noconflict/mode-markdown.js'),
  html: () => import('ace-builds/src-noconflict/mode-html.js'),
  xml: () => import('ace-builds/src-noconflict/mode-xml.js'),
  css: () => import('ace-builds/src-noconflict/mode-css.js'),
  yaml: () => import('ace-builds/src-noconflict/mode-yaml.js'),
  python: () => import('ace-builds/src-noconflict/mode-python.js'),
  golang: () => import('ace-builds/src-noconflict/mode-golang.js'),
  sh: () => import('ace-builds/src-noconflict/mode-sh.js'),
  sql: () => import('ace-builds/src-noconflict/mode-sql.js'),
  c_cpp: () => import('ace-builds/src-noconflict/mode-c_cpp.js'),
  java: () => import('ace-builds/src-noconflict/mode-java.js'),
  rust: () => import('ace-builds/src-noconflict/mode-rust.js'),
  ini: () => import('ace-builds/src-noconflict/mode-ini.js'),
  text: () => import('ace-builds/src-noconflict/mode-text.js'),
}

function modeForFilename(filename) {
  const name = String(filename || '').toLowerCase()
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  if (['js', 'jsx', 'mjs', 'cjs', 'tsx'].includes(ext)) return 'javascript'
  if (['ts'].includes(ext)) return 'typescript'
  if (['json'].includes(ext)) return 'json'
  if (['md', 'markdown'].includes(ext)) return 'markdown'
  if (['html', 'htm', 'xhtml'].includes(ext)) return 'html'
  if (['xml', 'svg'].includes(ext)) return 'xml'
  if (['css', 'scss'].includes(ext)) return 'css'
  if (['yaml', 'yml'].includes(ext)) return 'yaml'
  if (['py'].includes(ext)) return 'python'
  if (['go'].includes(ext)) return 'golang'
  if (['sh', 'bash', 'zsh'].includes(ext)) return 'sh'
  if (['sql'].includes(ext)) return 'sql'
  if (['c', 'h', 'cc', 'cpp', 'hpp'].includes(ext)) return 'c_cpp'
  if (['java'].includes(ext)) return 'java'
  if (['rs'].includes(ext)) return 'rust'
  if (['ini', 'conf', 'cfg', 'toml'].includes(ext)) return 'ini'
  if (['txt', 'csv', 'tsv', 'log'].includes(ext)) return 'text'
  return 'text'
}

function isDarkTheme() {
  const explicit = document.documentElement.dataset.theme
  if (explicit === 'dark') return true
  if (explicit === 'light') return false
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches)
}

async function applyTheme() {
  if (!ace || !editor) return
  const dark = isDarkTheme()
  if (dark) await import('ace-builds/src-noconflict/theme-tomorrow_night.js')
  else await import('ace-builds/src-noconflict/theme-textmate.js')
  if (!editor) return
  editor.setTheme(dark ? 'ace/theme/tomorrow_night' : 'ace/theme/textmate')
}

function applyConfig() {
  if (!editor) return
  const cfg = editorConfig
  editor.setOptions({
    tabSize: Number(cfg.tabSize) || 2,
    useSoftTabs: true,
    showGutter: Boolean(cfg.showGutter),
    showLineNumbers: Boolean(cfg.showLineNumbers),
    relativeLineNumbers: Boolean(cfg.relativeLineNumbers),
    displayIndentGuides: Boolean(cfg.showIndentGuides),
    fixedWidthGutter: Boolean(cfg.fixedGutterWidth),
    wrap: Boolean(cfg.wrapEditorContent),
    indentedSoftWrap: cfg.wrapIndent !== 'none',
    customScrollbar: Boolean(cfg.customScrollbar),
    scrollPastEnd: Number(cfg.overscroll) || 0,
    showPrintMargin: false,
    enableBasicAutocompletion: Boolean(cfg.enableAutocompletion),
    enableLiveAutocompletion: Boolean(cfg.liveAutocompletion),
    enableSnippets: Boolean(cfg.enableAutocompletion),
    fontSize: '13px',
  })
  editor.session.setUseWrapMode(Boolean(cfg.wrapEditorContent))
  const keybinding = cfg.keybinding && cfg.keybinding !== 'ace' ? `ace/keyboard/${cfg.keybinding}` : null
  editor.setKeyboardHandler(keybinding)
}

async function applyMode(filename) {
  if (!ace || !editor) return
  const mode = modeForFilename(filename)
  try {
    await MODE_LOADERS[mode]?.()
  } catch {
    /* fall back to text */
  }
  if (editor && !editor.destroyed) editor.session.setMode(`ace/mode/${mode}`)
}

onMounted(async () => {
  const mod = await import('ace-builds/src-noconflict/ace.js')
  ace = mod.default || mod
  ace.config.set('useWorker', false)
  editor = ace.edit(editorEl.value, {
    value: props.modelValue || '',
    mode: 'ace/mode/text',
    theme: 'ace/theme/textmate',
    fontSize: '13px',
    showPrintMargin: false,
    highlightActiveLine: true,
    highlightSelectedWord: true,
    behavioursEnabled: true,
    wrap: false,
    tabSize: 2,
    useSoftTabs: true,
  })
  editor.session.setUseWorker(false)
  editor.textInput.getElement().setAttribute('aria-label', props.ariaLabel)
  editor.session.on('change', () => {
    if (applyingExternal) return
    emit('update:modelValue', editor.getValue())
  })
  editor.session.on('changeScrollTop', (scrollTop) => {
    const max = editor.session.getScrollHeight() - editor.session.getScreenHeight()
    emit('scroll', max > 0 ? Math.min(1, Math.max(0, scrollTop / max)) : 0)
  })
  applyConfig()
  applyMode(props.filename)
  applyTheme()
  resizeObserver = new ResizeObserver(() => editor?.resize())
  resizeObserver.observe(editorEl.value)
  themeObserver = new MutationObserver(applyTheme)
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
})

function wrapSelection(before, after = '', placeholder = '') {
  if (!editor) return
  const range = editor.getSelectionRange()
  const selected = editor.session.getTextRange(range)
  const text = selected || placeholder
  editor.session.replace(range, `${before}${text}${after}`)
  editor.focus()
}

function prefixLines(prefixFactory) {
  if (!editor || !ace) return
  const Range = ace.require('ace/range').Range
  const range = editor.getSelectionRange()
  const startRow = range.start.row
  const endRow = range.end.row
  const lines = []
  for (let row = startRow; row <= endRow; row += 1) lines.push(editor.session.getLine(row))
  const replaced = lines.map((line, index) => `${prefixFactory(index)}${line}`).join('\n')
  const replaceRange = new Range(startRow, 0, endRow, editor.session.getLine(endRow).length)
  editor.session.replace(replaceRange, replaced)
  editor.focus()
}

function insertSnippet(snippet) {
  if (!editor) return
  editor.insert(snippet)
  editor.focus()
}

function undo() {
  editor?.undo?.()
  editor?.focus?.()
}

function redo() {
  editor?.redo?.()
  editor?.focus?.()
}

defineExpose({ wrapSelection, prefixLines, insertSnippet, undo, redo })

watch(() => props.modelValue, (value) => {
  if (!editor || editor.getValue() === (value ?? '')) return
  applyingExternal = true
  const cursor = editor.getCursorPosition()
  editor.setValue(value ?? '', -1)
  editor.moveCursorToPosition(cursor)
  applyingExternal = false
})

watch(() => props.filename, (filename) => applyMode(filename))
watch(editorConfig, applyConfig, { deep: true })

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  themeObserver?.disconnect()
  themeObserver = null
  try { editor?.destroy?.() } catch { /* ignore */ }
  editor = null
  ace = null
})
</script>

<template>
  <div ref="editorEl" class="code-editor"></div>
</template>
