<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { fetchTextPreview } from '../api/client.js'
import hljs from 'highlight.js/lib/common'
import { renderMarkdown } from '../utils/markdown.js'

const props = defineProps({
  item: { type: Object, required: true },
  source: { type: String, default: '' },
})

const rootEl = ref(null)
const content = ref('')
const loaded = ref(false)
const failed = ref(false)
let observer = null
let controller = null
let started = false

const extension = computed(() => {
  const name = String(props.item?.name || '')
  return name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : ''
})

const isMarkdown = computed(() => ['md', 'markdown'].includes(extension.value))
const isHtml = computed(() => ['html', 'htm', 'xhtml'].includes(extension.value))
const languageMap = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
  ts: 'typescript', tsx: 'typescript', json: 'json', css: 'css', scss: 'scss',
  html: 'xml', htm: 'xml', xhtml: 'xml', xml: 'xml', svg: 'xml',
  yaml: 'yaml', yml: 'yaml', py: 'python', go: 'go', sh: 'bash', bash: 'bash',
  sql: 'sql', c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', hpp: 'cpp',
  java: 'java', rs: 'rust',
}
const highlightLanguage = computed(() => languageMap[extension.value] || '')
const highlightedHtml = computed(() => {
  if (!loaded.value || !highlightLanguage.value) return ''
  if (!hljs.getLanguage(highlightLanguage.value)) return ''
  try {
    return hljs.highlight(content.value, { language: highlightLanguage.value, ignoreIllegals: true }).value
  } catch {
    return ''
  }
})
const renderedMarkdown = computed(() => (isMarkdown.value ? renderMarkdown(content.value) : ''))
const plainText = computed(() => {
  if (!isHtml.value) return content.value
  try {
    const doc = new DOMParser().parseFromString(content.value, 'text/html')
    doc.querySelectorAll('script, style').forEach((node) => node.remove())
    return doc.body.textContent || ''
  } catch {
    return content.value
  }
})

async function load() {
  if (started) return
  started = true
  controller = new AbortController()
  try {
    const data = await fetchTextPreview(props.source, props.item.path, { signal: controller.signal })
    content.value = String(data?.content || '')
    loaded.value = true
  } catch (err) {
    if (err?.name !== 'AbortError') failed.value = true
  }
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') {
    load()
    return
  }
  observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer?.disconnect()
      observer = null
      load()
    }
  }, { rootMargin: '120px' })
  if (rootEl.value) observer.observe(rootEl.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  controller?.abort()
})
</script>

<template>
  <div ref="rootEl" class="file-card-text-preview" aria-hidden="true">
    <template v-if="loaded">
      <div v-if="isMarkdown" class="file-card-text-markdown" v-html="renderedMarkdown"></div>
      <pre v-else-if="highlightedHtml" class="file-card-text-content hljs" v-html="highlightedHtml"></pre>
      <pre v-else class="file-card-text-content">{{ plainText }}</pre>
    </template>
    <span v-else-if="failed" class="file-card-text-empty">—</span>
  </div>
</template>
