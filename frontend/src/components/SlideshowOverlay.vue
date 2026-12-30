<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import CheckButton from './CheckButton.vue'
import { getItemViewUrl, searchResources } from '../api/client.js'
import { isImageItem, isVideoItem } from '../utils/format.js'
import { showToast } from '../composables/useToasts.js'

const props = defineProps({
  items: { type: Array, default: () => [] },
  source: { type: String, default: '' },
  folderPath: { type: String, default: '/' },
  startName: { type: String, default: '' },
})

const emit = defineEmits(['close'])

const OPTIONS_KEY = 'filebrowser:slideshow-options'
const defaults = {
  duration: 5,
  shuffle: false,
  loop: true,
  showFilename: true,
  includeVideos: true,
  fitToScreen: true,
  kenBurns: false,
  playVideosToEnd: true,
  includeSubfolders: false,
  maxItems: 100,
  startFullscreen: true,
  enlargeToFill: true,
}

function loadOptions() {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY)
    if (raw) return { ...defaults, ...JSON.parse(raw) }
  } catch {
    /* storage unavailable */
  }
  return { ...defaults }
}

const { t } = useI18n()
const rootEl = ref(null)
const stageEl = ref(null)
const videoEl = ref(null)
const options = reactive(loadOptions())
const optionsOpen = ref(false)
const index = ref(0)
const paused = ref(false)
const chromeVisible = ref(true)
const isFullscreen = ref(false)
const shuffleKeys = ref([])
const touchStartX = ref(null)
const kenBurnsStyle = ref({})
const slideLayers = reactive([
  { key: 0, item: null, visible: false },
  { key: 0, item: null, visible: false },
])
let activeLayerIndex = 0
let layerSeq = 0
let layerHideTimer = null
const recursiveItems = ref([])
const recursiveLoaded = ref(false)
let recursiveFailed = false
let recursionGen = 0
let advanceTimer = null
let chromeTimer = null
let wakeLock = null

function mediaKey(item) {
  return `${item.source || ''}\u0000${item.path}`
}

function regenerateShuffle() {
  const keys = availableSlides.value.map(mediaKey)
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[keys[i], keys[j]] = [keys[j], keys[i]]
  }
  shuffleKeys.value = keys
}

const availableSlides = computed(() => {
  const base = options.includeSubfolders && props.source && recursiveLoaded.value && !recursiveFailed
    ? recursiveItems.value
    : props.items
  return base.filter((item) => {
    if (isImageItem(item)) return true
    return options.includeVideos && isVideoItem(item)
  })
})

function normalizeFolderPath(path) {
  let value = String(path || '/').replace(/\/+/g, '/')
  if (!value.startsWith('/')) value = `/${value}`
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function combineSearchPath(baseFolder, resultPath) {
  const base = normalizeFolderPath(baseFolder)
  const clean = String(resultPath || '').replace(/^\/+/, '')
  if (base === '/') return `/${clean}`
  const baseNoSlash = base.slice(1)
  if (clean.startsWith(`${baseNoSlash}/`)) return `/${clean}`
  return `${base}/${clean}`
}

async function loadRecursiveSlides() {
  const gen = ++recursionGen
  recursiveFailed = false
  if (!options.includeSubfolders || !props.source) {
    recursiveItems.value = []
    recursiveLoaded.value = false
    regenerateShuffle()
    index.value = 0
    nextTick(() => {
      resetVideoPlayback()
      scheduleAdvance()
    })
    return
  }
  const scope = `${props.source}:${normalizeFolderPath(props.folderPath)}`
  const queries = options.includeVideos ? ['type:image', 'type:video'] : ['type:image']
  const max = Math.max(1, Math.min(5000, Number(options.maxItems) || defaults.maxItems))
  try {
    const responses = await Promise.all(queries.map((query) => searchResources(query, [props.source], { scope })))
    if (gen !== recursionGen) return
    const seen = new Set()
    const merged = []
    let truncated = false
    for (const list of responses) {
      if (Array.isArray(list) && list.length >= max) truncated = true
      for (const item of list || []) {
        const fullPath = combineSearchPath(props.folderPath, item.path)
        const source = item.source || props.source
        const key = `${source}\u0000${fullPath}`
        if (seen.has(key)) continue
        seen.add(key)
        merged.push({ ...item, source, path: fullPath, name: item.name || fullPath.split('/').filter(Boolean).pop() || '' })
      }
    }
    if (merged.length > max) truncated = true
    recursiveItems.value = merged.slice(0, max)
    recursiveLoaded.value = true
    regenerateShuffle()
    if (!applyStartName()) index.value = 0
    paused.value = false
    if (truncated) showToast({ title: t('slideshow.truncated', { max }) })
    nextTick(() => {
      resetVideoPlayback()
      scheduleAdvance()
    })
  } catch {
    if (gen !== recursionGen) return
    recursiveFailed = true
    recursiveLoaded.value = false
    recursiveItems.value = []
    showToast({ title: t('slideshow.searchFailed') })
    regenerateShuffle()
    if (!applyStartName()) index.value = 0
    nextTick(() => {
      resetVideoPlayback()
      scheduleAdvance()
    })
  }
}

const slides = computed(() => {
  if (!options.shuffle) return availableSlides.value
  const byKey = new Map(availableSlides.value.map((item) => [mediaKey(item), item]))
  const ordered = []
  for (const key of shuffleKeys.value) {
    if (byKey.has(key)) {
      ordered.push(byKey.get(key))
      byKey.delete(key)
    }
  }
  ordered.push(...byKey.values())
  return ordered
})

const current = computed(() => slides.value[index.value] || null)
const currentIsVideo = computed(() => Boolean(current.value && isVideoItem(current.value)))
const currentUrl = computed(() => {
  if (!current.value) return ''
  return getItemViewUrl({ ...current.value, source: current.value.source })
})

function clampIndex() {
  if (!slides.value.length) {
    index.value = 0
  } else if (index.value >= slides.value.length) {
    index.value = slides.value.length - 1
  }
}

function clearAdvanceTimer() {
  if (advanceTimer) clearTimeout(advanceTimer)
  advanceTimer = null
}

function scheduleAdvance() {
  clearAdvanceTimer()
  if (paused.value || !slides.value.length) return
  if (currentIsVideo.value && options.playVideosToEnd) return
  const seconds = Math.max(1, Number(options.duration) || defaults.duration)
  advanceTimer = setTimeout(() => {
    advanceTimer = null
    advance()
  }, seconds * 1000)
}

function applyStartName() {
  if (!props.startName) return false
  const target = slides.value.findIndex((item) => item.name === props.startName || item.path === props.startName)
  if (target >= 0) {
    index.value = target
    return true
  }
  return false
}

function slideUrl(item) {
  if (!item) return ''
  return getItemViewUrl({ ...item, source: item.source || props.source })
}

function showCurrentSlide(next) {
  if (layerHideTimer) clearTimeout(layerHideTimer)
  layerHideTimer = null
  if (!next || isVideoItem(next)) {
    for (const layer of slideLayers) layer.visible = false
    return
  }
  const nextIndex = activeLayerIndex === 0 ? 1 : 0
  const oldIndex = activeLayerIndex
  const hadOld = Boolean(slideLayers[oldIndex].visible)
  layerSeq += 1
  Object.assign(slideLayers[nextIndex], { key: layerSeq, item: next, visible: true })
  activeLayerIndex = nextIndex
  if (hadOld) {
    layerHideTimer = setTimeout(() => {
      layerHideTimer = null
      if (activeLayerIndex === nextIndex) slideLayers[oldIndex].visible = false
    }, 460)
  } else {
    slideLayers[oldIndex].visible = false
  }
}

function randomKenBurns() {
  const rand = (min, max) => min + Math.random() * (max - min)
  return {
    '--kb-x': `${rand(-3, 3).toFixed(2)}%`,
    '--kb-y': `${rand(-2, 2).toFixed(2)}%`,
    '--kb-scale': rand(1.05, 1.15).toFixed(3),
    '--kb-duration': `${Math.max(4, Number(options.duration) || 5)}s`,
  }
}

function showChrome() {
  chromeVisible.value = true
  if (chromeTimer) clearTimeout(chromeTimer)
  chromeTimer = setTimeout(() => {
    chromeTimer = null
    if (!optionsOpen.value) chromeVisible.value = false
  }, 3000)
}

function resetVideoPlayback() {
  if (!videoEl.value) return
  if (paused.value) videoEl.value.pause()
  else videoEl.value.play().catch(() => {})
}

function goTo(nextIndex) {
  if (!slides.value.length) return
  index.value = nextIndex
  clearAdvanceTimer()
  nextTick(() => {
    resetVideoPlayback()
    scheduleAdvance()
    preloadNextSlide()
  })
}

function advance() {
  if (!slides.value.length) return
  const last = index.value >= slides.value.length - 1
  if (last && !options.loop) {
    paused.value = true
    clearAdvanceTimer()
    return
  }
  goTo((index.value + 1) % slides.value.length)
}

function goPrev() {
  if (!slides.value.length) return
  goTo((index.value - 1 + slides.value.length) % slides.value.length)
}

function goNext() {
  advance()
}

function togglePause() {
  paused.value = !paused.value
  resetVideoPlayback()
  scheduleAdvance()
}

function onVideoEnded() {
  if (!paused.value) advance()
}

function onStageClick() {
  if (!chromeVisible.value) showChrome()
}

function toggleOptions() {
  optionsOpen.value = !optionsOpen.value
  if (optionsOpen.value) {
    chromeVisible.value = true
    if (chromeTimer) clearTimeout(chromeTimer)
  } else {
    showChrome()
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await rootEl.value?.requestFullscreen?.()
  } catch {
    /* fullscreen unavailable */
  }
}

function onFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

function close() {
  clearAdvanceTimer()
  if (chromeTimer) clearTimeout(chromeTimer)
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  releaseWakeLock()
  emit('close')
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (optionsOpen.value) optionsOpen.value = false
    else close()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    goPrev()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    goNext()
  } else if (event.key === ' ') {
    event.preventDefault()
    togglePause()
  } else if (event.key.toLowerCase() === 'f') {
    event.preventDefault()
    toggleFullscreen()
  }
}

function onTouchStart(event) {
  touchStartX.value = event.touches?.[0]?.clientX ?? null
}

function onTouchEnd(event) {
  if (touchStartX.value === null) return
  const endX = event.changedTouches?.[0]?.clientX ?? touchStartX.value
  const delta = endX - touchStartX.value
  touchStartX.value = null
  if (Math.abs(delta) < 50) return
  if (delta < 0) goNext()
  else goPrev()
}

function preloadNextSlide() {
  if (!slides.value.length) return
  const nextIndex = index.value + 1 < slides.value.length ? index.value + 1 : options.loop ? 0 : -1
  const next = nextIndex >= 0 ? slides.value[nextIndex] : null
  if (next && isImageItem(next)) {
    const img = new Image()
    img.src = getItemViewUrl({ ...next, source: next.source || props.source })
  }
}

async function acquireWakeLock() {
  try {
    if (!navigator.wakeLock?.request || wakeLock) return
    wakeLock = await navigator.wakeLock.request('screen')
    wakeLock.addEventListener?.('release', () => { wakeLock = null })
  } catch {
    wakeLock = null
  }
}

async function releaseWakeLock() {
  try { await wakeLock?.release?.() } catch { /* ignore */ }
  wakeLock = null
}

function onVisibilityChange() {
  if (!document.hidden && !paused.value) acquireWakeLock()
}

watch(() => props.items, () => {
  regenerateShuffle()
  index.value = 0
  paused.value = false
  nextTick(scheduleAdvance)
}, { deep: false })

watch(() => options.shuffle, (enabled) => {
  if (enabled) regenerateShuffle()
  index.value = 0
  nextTick(() => {
    resetVideoPlayback()
    scheduleAdvance()
  })
})

watch(() => options.playVideosToEnd, () => scheduleAdvance())

watch(() => options.includeVideos, () => {
  if (options.includeSubfolders) {
    loadRecursiveSlides()
    return
  }
  regenerateShuffle()
  clampIndex()
  nextTick(() => {
    resetVideoPlayback()
    scheduleAdvance()
  })
})

watch(() => options.includeSubfolders, () => loadRecursiveSlides())

watch(() => options.maxItems, () => {
  if (options.includeSubfolders) loadRecursiveSlides()
})

watch(() => options.duration, () => scheduleAdvance())

watch(options, () => {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)) } catch { /* ignore */ }
}, { deep: true })

watch(current, (next) => {
  kenBurnsStyle.value = options.kenBurns ? randomKenBurns() : {}
  showCurrentSlide(next)
  paused.value = false
  nextTick(() => {
    resetVideoPlayback()
    scheduleAdvance()
  })
})

watch(paused, () => scheduleAdvance())

onMounted(() => {
  regenerateShuffle()
  applyStartName()
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  showChrome()
  scheduleAdvance()
  preloadNextSlide()
  showCurrentSlide(current.value)
  acquireWakeLock()
  if (options.startFullscreen) toggleFullscreen()
})

onBeforeUnmount(() => {
  clearAdvanceTimer()
  if (layerHideTimer) clearTimeout(layerHideTimer)
  if (chromeTimer) clearTimeout(chromeTimer)
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  releaseWakeLock()
})
</script>

<template>
  <div
    ref="rootEl"
    class="slideshow-overlay"
    :class="{ 'chrome-visible': chromeVisible || optionsOpen, 'is-paused': paused, 'fit-contain': options.fitToScreen, 'fit-cover': !options.fitToScreen, 'no-enlarge': !options.enlargeToFill }"
    @mousemove="showChrome"
    @touchstart.passive="onTouchStart"
    @touchend.passive="onTouchEnd"
  >
    <div ref="stageEl" class="slideshow-stage" @click="onStageClick">
      <template v-if="current">
        <video
          v-if="currentIsVideo"
          :key="`v:${current.path}`"
          ref="videoEl"
          class="slideshow-media"
          :src="currentUrl"
          muted
          playsinline
          autoplay
          @ended="onVideoEnded"
          @loadeddata="resetVideoPlayback"
          @click.stop="togglePause"
        ></video>
        <template v-else>
          <template v-for="(layer, layerIndex) in slideLayers" :key="`${layerIndex}:${layer.key}`">
            <img
              v-if="layer.item && layer.visible"
              class="slideshow-media slideshow-layer"
              :class="{ active: layer.visible, 'slideshow-kenburns': options.kenBurns }"
              :style="kenBurnsStyle"
              :src="slideUrl(layer.item)"
              :alt="layer.item.name"
              @load="scheduleAdvance"
            />
          </template>
        </template>
      </template>
      <div v-else class="slideshow-empty">
        <p>{{ t('slideshow.empty') }}</p>
        <button type="button" class="btn" @click.stop="close">{{ t('general.close') }}</button>
      </div>
    </div>

    <div v-if="slides.length" class="slideshow-counter">
      {{ index + 1 }} / {{ slides.length }}
    </div>
    <div v-if="current && options.showFilename" class="slideshow-filename">{{ current.name }}</div>

    <div v-if="optionsOpen" class="slideshow-options" @click.stop>
      <div class="slideshow-options-title">{{ t('slideshow.title') }}</div>
      <label class="slideshow-option-row">
        <span>{{ t('slideshow.duration') }}</span>
        <input
          v-model.number="options.duration"
          class="entry slideshow-duration"
          type="number"
          min="1"
          max="120"
          :aria-label="t('slideshow.duration')"
        />
      </label>
      <CheckButton v-model="options.fitToScreen" :label="t('slideshow.fitToScreen')" row />
      <CheckButton v-model="options.enlargeToFill" :label="t('slideshow.enlargeToFill')" row />
      <CheckButton v-model="options.startFullscreen" :label="t('player.startFullscreen')" row />
      <CheckButton v-model="options.includeVideos" :label="t('slideshow.includeVideos')" row />
      <CheckButton v-model="options.playVideosToEnd" :label="t('slideshow.playVideosToEnd')" row />
      <CheckButton v-model="options.kenBurns" :label="t('slideshow.kenBurns')" row />
      <CheckButton v-model="options.shuffle" :label="t('slideshow.shuffle')" row />
      <CheckButton v-model="options.loop" :label="t('slideshow.loop')" row />
      <CheckButton v-model="options.showFilename" :label="t('slideshow.showFilename')" row />
      <CheckButton v-model="options.includeSubfolders" :label="t('slideshow.includeSubfolders')" row />
      <label v-if="options.includeSubfolders" class="slideshow-option-row">
        <span>{{ t('slideshow.maxItems') }}</span>
        <input
          v-model.number="options.maxItems"
          class="entry slideshow-duration"
          type="number"
          min="1"
          max="5000"
          :aria-label="t('slideshow.maxItems')"
        />
      </label>
    </div>

    <div v-if="slides.length" class="slideshow-controls" role="toolbar" @click.stop>
      <button type="button" class="slideshow-control" :aria-label="t('general.close')" @click="close">
        <AppIcon name="window-close" />
      </button>
      <button type="button" class="slideshow-control" :aria-label="t('general.previous')" @click="goPrev">
        <AppIcon name="go-previous" />
      </button>
      <button type="button" class="slideshow-control" :aria-label="paused ? t('general.resume') : t('general.pause')" @click="togglePause">
        <AppIcon :name="paused ? 'media-playback-start' : 'media-playback-pause'" />
      </button>
      <button type="button" class="slideshow-control" :aria-label="t('general.next')" @click="goNext">
        <AppIcon name="go-next" />
      </button>
      <button type="button" class="slideshow-control" :aria-label="t('slideshow.title')" :aria-pressed="optionsOpen" @click="toggleOptions">
        <AppIcon name="preferences" />
      </button>
      <button type="button" class="slideshow-control slideshow-control-text" @click="toggleFullscreen">
        {{ isFullscreen ? t('player.exitFullscreen') : t('player.fullscreen') }}
      </button>
    </div>
  </div>
</template>
