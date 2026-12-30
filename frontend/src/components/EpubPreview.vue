<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import LoadingSpinner from './LoadingSpinner.vue'

const props = defineProps({
  url: { type: String, required: true },
  title: { type: String, default: '' },
})

const { t } = useI18n()
const viewerEl = ref(null)
const loading = ref(true)
const error = ref('')
const ready = ref(false)
const tocOpen = ref(false)
const tocItems = ref([])
let book = null
let rendition = null
let resizeObserver = null
let resizeTimer = null
let hashTimer = null
let disposed = false

function parseCfiFromHash() {
  const hash = window.location.hash || ''
  if (!hash.startsWith('#epubcfi=')) return ''
  try { return decodeURIComponent(hash.slice('#epubcfi='.length)) } catch { return '' }
}

function writeCfiToHash(cfi) {
  if (!cfi) return
  const next = `#epubcfi=${encodeURIComponent(cfi)}`
  if (window.location.hash === next) return
  history.replaceState(null, '', `${window.location.pathname}${window.location.search}${next}`)
}

function flattenToc(items, depth = 0, out = []) {
  for (const item of items || []) {
    if (item?.href) out.push({ label: item.label || item.href, href: item.href, depth })
    if (Array.isArray(item?.subitems) && item.subitems.length) flattenToc(item.subitems, depth + 1, out)
  }
  return out
}

async function goToToc(item) {
  if (!rendition || !item?.href) return
  try {
    await rendition.display(item.href)
    tocOpen.value = false
  } catch { /* ignore invalid toc target */ }
}

function applyTheme() {
  if (!rendition) return
  const root = getComputedStyle(document.documentElement)
  const background = root.getPropertyValue('--window-bg-color').trim() || '#ffffff'
  const text = root.getPropertyValue('--window-fg-color').trim() || '#1e1e1e'
  const link = root.getPropertyValue('--accent-color').trim() || '#3584e4'
  rendition.themes.default({
    'html, body': { background: `${background} !important`, color: `${text} !important` },
    'body *': { color: `${text} !important` },
    'body a, body a *': { color: `${link} !important` },
  })
}

function prevPage() {
  rendition?.prev?.()
}

function nextPage() {
  rendition?.next?.()
}

function onKeydown(event) {
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select, button')) return
  if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
    event.preventDefault()
    prevPage()
  } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
    event.preventDefault()
    nextPage()
  }
}

function onRelocated(location) {
  const cfi = location?.start?.cfi
  if (!cfi) return
  if (hashTimer) clearTimeout(hashTimer)
  hashTimer = setTimeout(() => {
    hashTimer = null
    writeCfiToHash(String(cfi))
  }, 200)
}

onMounted(async () => {
  try {
    const module = await import('@likecoin/epub-ts')
    if (disposed) return
    const ePub = module.default
    book = ePub(props.url, { openAs: 'epub' })
    rendition = book.renderTo(viewerEl.value, {
      width: '100%',
      height: '100%',
      spread: 'auto',
      flow: 'paginated',
    })
    const initialCfi = parseCfiFromHash()
    try {
      if (initialCfi) await rendition.display(initialCfi)
      else await rendition.display()
    } catch {
      await rendition.display()
    }
    if (disposed) return
    applyTheme()
    loading.value = false
    ready.value = true
    rendition.on('relocated', onRelocated)
    window.addEventListener('keydown', onKeydown)
    book.loaded.navigation.then((navigation) => {
      if (!disposed) tocItems.value = flattenToc(navigation?.toc || [])
    }).catch(() => {})
    resizeObserver = new ResizeObserver(() => {
      if (!viewerEl.value) return
      if (resizeTimer) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        resizeTimer = null
        if (viewerEl.value && rendition) rendition.resize(viewerEl.value.clientWidth, viewerEl.value.clientHeight)
      }, 100)
    })
    resizeObserver.observe(viewerEl.value)
  } catch (err) {
    if (!disposed) {
      loading.value = false
      error.value = err?.message || t('ui.couldNotLoadFileContent')
    }
  }
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('keydown', onKeydown)
  if (resizeTimer) clearTimeout(resizeTimer)
  if (hashTimer) clearTimeout(hashTimer)
  resizeObserver?.disconnect()
  resizeObserver = null
  try { book?.destroy?.() } catch { /* ignore */ }
  rendition = null
  book = null
})
</script>

<template>
  <div class="epub-viewer">
    <div ref="viewerEl" class="epub-viewer-stage" :class="{ ready }"></div>
    <div v-if="loading" class="epub-viewer-state">
      <LoadingSpinner size="small" />
      <span>{{ t('ui.loadingContent') }}</span>
    </div>
    <div v-else-if="error" class="epub-viewer-state error">{{ error }}</div>

    <aside v-if="ready && tocOpen" class="epub-toc-panel">
      <div class="epub-toc-title">{{ t('ui.tableOfContents') }}</div>
      <div class="epub-toc-list">
        <button
          v-for="(item, index) in tocItems"
          :key="`${item.href}:${index}`"
          type="button"
          class="epub-toc-item"
          :style="{ paddingInlineStart: `${12 + item.depth * 14}px` }"
          @click="goToToc(item)"
        >
          {{ item.label }}
        </button>
      </div>
    </aside>

    <div v-if="ready" class="epub-viewer-nav" role="toolbar">
      <button
        v-if="tocItems.length"
        type="button"
        class="btn flat"
        :aria-pressed="tocOpen"
        @click="tocOpen = !tocOpen"
      >
        {{ t('ui.tableOfContents') }}
      </button>
      <button type="button" class="btn flat" :aria-label="t('general.previous')" @click="prevPage">
        <AppIcon name="go-previous" />
      </button>
      <button type="button" class="btn flat" :aria-label="t('general.next')" @click="nextPage">
        <AppIcon name="go-next" />
      </button>
    </div>
  </div>
</template>
