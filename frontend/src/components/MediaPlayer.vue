<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AdwDropdown from './AdwDropdown.vue'
import CheckButton from './CheckButton.vue'
import FileIcon from './FileIcon.vue'
import { getPreviewUrl, request } from '../api/client.js'
import { apiPath, globalVars } from '../config.js'
import { appState } from '../store/app.js'
import { showToast } from '../composables/useToasts.js'
import { filesRoute } from '../router/index.js'

const props = defineProps({
  kind: { type: String, default: 'video' },
  item: { type: Object, required: true },
  src: { type: String, required: true },
  publicHash: { type: String, default: '' },
  publicPassword: { type: String, default: '' },
  queue: { type: Array, default: () => [] },
})

const { t } = useI18n()
const router = useRouter()
const mediaEl = ref(null)
const mode = ref('native')
const transcodeProfiles = ref([])
const transcodeEnabled = ref(false)
const startingTranscode = ref(false)
const transcodeError = ref('')
const lyrics = ref('')
const showLyrics = ref(false)
const localQueue = ref(Array.isArray(props.queue) ? [...props.queue] : [])
const draggedQueueIndex = ref(-1)
const playbackMode = ref('play-all-once')
const queueOpen = ref(false)
const currentLyricIndex = ref(-1)
const currentTimeSec = ref(0)
const showVisualizer = ref(false)
const visualizerCanvas = ref(null)
const visualizerSupported = typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext)
const gestureIndicator = ref('')
const scrubPreview = reactive({ active: false, percent: 0, url: '', time: '' })
let gestureState = null
let gestureLongPressTimer = null
let gestureLongPressActive = false
let gestureIndicatorTimer = null
let gestureTimer = null
let scrubbing = false
let audioContext = null
let analyser = null
let analyserL = null
let analyserR = null
let channelSplitter = null
let mediaSource = null
let visualizerRaf = 0
const EQ_STORAGE_KEY = 'filebrowser:audio-eq'
const eqBands = [
  { freq: 60, label: '60 Hz' },
  { freq: 230, label: '230 Hz' },
  { freq: 910, label: '910 Hz' },
  { freq: 3600, label: '3.6 kHz' },
  { freq: 14000, label: '14 kHz' },
]
function loadEqGains() {
  try {
    const raw = localStorage.getItem(EQ_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed) && parsed.length === eqBands.length) {
      return parsed.map((value) => Math.max(-12, Math.min(12, Number(value) || 0)))
    }
  } catch { /* ignore */ }
  return [0, 0, 0, 0, 0]
}
const EQ_PRESETS = [
  { id: 'flat', gains: [0, 0, 0, 0, 0] },
  { id: 'bass', gains: [7, 4, 1, 1, 2] },
  { id: 'vocal', gains: [-2, -1, 3, 4, 2] },
  { id: 'treble', gains: [0, 1, 2, 4, 6] },
]
const eqGains = reactive(loadEqGains())
const eqOpen = ref(false)
const lockLyrics = ref(false)
let eqFilters = []
const SPEED_OPTIONS = [
  { value: '0.5', label: '0.5×' },
  { value: '0.75', label: '0.75×' },
  { value: '1', label: '1×' },
  { value: '1.25', label: '1.25×' },
  { value: '1.5', label: '1.5×' },
  { value: '2', label: '2×' },
]
const playbackSpeed = ref('1')
const subtitleTracks = ref([])
const selectedSubtitleIndex = ref(-1)
const captionSizeOptions = [
  { value: 'small', label: 'S' },
  { value: 'medium', label: 'M' },
  { value: 'large', label: 'L' },
  { value: 'xlarge', label: 'XL' },
]
const captionSize = ref((() => { try { return localStorage.getItem('filebrowser:caption-size') || 'medium' } catch { return 'medium' } })())
const CAPTION_STYLE_KEY = 'filebrowser:caption-style'
const captionStyle = ref((() => { try { return localStorage.getItem(CAPTION_STYLE_KEY) || 'dark' } catch { return 'dark' } })())
const captionStyleOptions = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'none', label: 'None' },
]
const captionFont = ref((() => { try { return localStorage.getItem('filebrowser:caption-font') || 'sans' } catch { return 'sans' } })())
const captionMargin = ref((() => { try { return localStorage.getItem('filebrowser:caption-margin') || 'medium' } catch { return 'medium' } })())
const captionFontOptions = [
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Mono' },
]
const captionMarginOptions = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]
const LYRICS_STYLE_KEY = 'filebrowser:lyrics-style'
function loadLyricsStyle() {
  try {
    const raw = localStorage.getItem(LYRICS_STYLE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return { size: 'medium', offset: 0 }
}
const lyricsStyle = reactive(loadLyricsStyle())
const lyricsSizeOptions = [
  { value: 'small', label: 'S' },
  { value: 'medium', label: 'M' },
  { value: 'large', label: 'L' },
  { value: 'xlarge', label: 'XL' },
]
const visualizerConfigOpen = ref(false)
const VISUALIZER_STORAGE_KEY = 'filebrowser:visualizer'
const DEFAULT_VISUALIZER = {
  barCount: 32,
  fftSize: '256',
  minFrequency: 20,
  maxFrequency: 16000,
  smoothing: 0.8,
  showPeaks: false,
  showScales: false,
  color: 'accent',
  channels: 'mono',
}
function loadVisualizerConfig() {
  try {
    const raw = localStorage.getItem(VISUALIZER_STORAGE_KEY)
    if (raw) return { ...DEFAULT_VISUALIZER, ...JSON.parse(raw) }
  } catch { /* ignore */ }
  return { ...DEFAULT_VISUALIZER }
}
const visualizerConfig = reactive(loadVisualizerConfig())
const fftSizeOptions = ['64', '128', '256', '512', '1024', '2048'].map((value) => ({ value, label: value }))
const visualizerColorOptions = ['accent', 'blue', 'green', 'orange', 'purple', 'rainbow'].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))
const visualizerChannelOptions = [
  { value: 'mono', label: 'Mono' },
  { value: 'stereo', label: 'Stereo' },
]
const VISUALIZER_PALETTES = {
  blue: ['#3584e4', '#2190a4'],
  green: ['#3a944a', '#c88800'],
  orange: ['#ed5b00', '#d56199'],
  purple: ['#9141ac', '#3584e4'],
}
let peakValues = []
let peakValuesL = []
let peakValuesR = []
let subtitleObjectUrls = []
const clientId = `${appState.sessionId || 'client'}-${Math.random().toString(36).slice(2, 8)}`
let hls = null
let session = null
let heartbeatTimer = null
let disposed = false

const profileLabels = {
  quality: () => t('general.quality', { suffix: '' }),
  balanced: () => t('general.balanced', { suffix: '' }),
  datasaver: () => t('general.dataSaver', { suffix: '' }),
}

const playbackOptions = computed(() => [
  { value: 'native', label: t('general.default', { suffix: '' }) },
  ...transcodeProfiles.value.map((id) => ({ value: id, label: profileLabels[id]?.() || id })),
])
const playbackModeOptions = computed(() => [
  { value: 'play-all-once', label: t('player.PlayAllOncePlayback') },
  { value: 'play-all-looped', label: t('player.PlayAllLoopedPlayback') },
  { value: 'shuffle-all', label: t('player.ShuffleAllPlayback') },
  { value: 'loop-single', label: t('player.LoopSingle') },
])
const loopEnabled = computed(() => playbackMode.value === 'loop-single')
const subtitleOptions = computed(() => [
  { value: 'off', label: t('general.off', { suffix: '' }) },
  ...subtitleTracks.value.map((track, index) => ({ value: String(index), label: track.label || track.name })),
])

const autoplayEnabled = computed(() => appState.user?.preview?.autoplayMedia !== false)
const canUseTranscode = computed(() => props.kind === 'video' && !props.publicHash && transcodeEnabled.value && transcodeProfiles.value.length > 0 && Boolean(props.item?.source) && Boolean(props.item?.path))
const activeSrc = computed(() => (mode.value === 'native' ? props.src : undefined))
const queueItems = computed(() => localQueue.value.filter((entry) => entry && entry.path))
const parsedLyrics = computed(() => parseLrc(lyrics.value))
const hasSyncedLyrics = computed(() => Array.isArray(parsedLyrics.value) && parsedLyrics.value.length > 0)

function parseLrc(text) {
  const raw = String(text || '')
  if (!raw.trim()) return null
  const lines = []
  let hasTimestamp = false
  for (const line of raw.split(/\r?\n/)) {
    const times = [...line.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.,]\d{1,3})?)\]/g)]
    const content = line.replace(/\[[^\]]+\]/g, '').trim()
    if (!times.length) {
      if (content) lines.push({ time: null, text: content })
      continue
    }
    hasTimestamp = true
    for (const match of times) {
      const minutes = Number(match[1]) || 0
      const seconds = Number(String(match[2]).replace(',', '.')) || 0
      lines.push({ time: minutes * 60 + seconds, text: content })
    }
  }
  if (!hasTimestamp) return null
  const timed = lines.filter((line) => line.time !== null).sort((a, b) => a.time - b.time)
  const parseClock = (minutes, seconds) => (Number(minutes) || 0) * 60 + (Number(String(seconds).replace(',', '.')) || 0)
  for (let i = 0; i < timed.length; i += 1) {
    const line = timed[i]
    const lineEnd = timed[i + 1]?.time ?? line.time + Math.max(1, line.text.length * 0.08)
    const words = []
    const enhanced = [...line.text.matchAll(/<(\d{1,3}):(\d{1,2}(?:[.,]\d{1,3})?)>/g)]
    if (enhanced.length) {
      for (let j = 0; j < enhanced.length; j += 1) {
        const match = enhanced[j]
        const segmentStart = parseClock(match[1], match[2])
        const segmentTextStart = match.index + match[0].length
        const nextMatch = enhanced[j + 1]
        const segmentEnd = nextMatch ? parseClock(nextMatch[1], nextMatch[2]) : lineEnd
        const segmentText = line.text.slice(segmentTextStart, nextMatch ? nextMatch.index : line.text.length)
        const tokens = segmentText.match(/\S+\s*/g) || []
        if (!tokens.length) continue
        const span = Math.max(0.05, segmentEnd - segmentStart)
        tokens.forEach((token, tokenIndex) => {
          words.push({ text: token, time: segmentStart + (span * tokenIndex) / tokens.length })
        })
      }
    } else {
      const tokens = line.text.match(/\S+\s*/g) || []
      if (tokens.length) {
        const span = Math.max(0.2, lineEnd - line.time)
        tokens.forEach((token, tokenIndex) => {
          words.push({ text: token, time: line.time + (span * tokenIndex) / tokens.length })
        })
      }
    }
    line.words = words
  }
  return timed
}
function onMediaTimeUpdate() {
  const el = mediaEl.value
  if (!el || !hasSyncedLyrics.value) return
  const rawTime = Number(el.currentTime) || 0
  const time = Math.max(0, rawTime + (Number(lyricsStyle.offset) || 0))
  currentTimeSec.value = time
  let active = -1
  for (let i = 0; i < parsedLyrics.value.length; i += 1) {
    if (parsedLyrics.value[i].time <= time + 0.05) active = i
    else break
  }
  currentLyricIndex.value = active
}

function toggleLyricsPanel() {
  showLyrics.value = !showLyrics.value
  if (showLyrics.value) nextTick(() => onMediaTimeUpdate())
}

function isCurrentWord(line, index) {
  const word = line?.words?.[index]
  if (!word) return false
  const nextWord = line.words[index + 1]
  let endTime = nextWord?.time
  if (endTime === undefined) {
    const lineIndex = parsedLyrics.value?.indexOf(line) ?? -1
    endTime = parsedLyrics.value?.[lineIndex + 1]?.time ?? word.time + 0.6
  }
  return currentTimeSec.value >= word.time && currentTimeSec.value < endTime
}

function seekToLyric(line) {
  if (!line || line.time === null || !mediaEl.value) return
  mediaEl.value.currentTime = line.time
  currentLyricIndex.value = parsedLyrics.value.indexOf(line)
}

function goToQueueItem(item) {
  queueOpen.value = false
  const target = item || props.item
  router.push(filesRoute(target.source || props.item.source, target.path, true))
}

function showGestureIndicator(text) {
  gestureIndicator.value = text
  if (gestureIndicatorTimer) clearTimeout(gestureIndicatorTimer)
  gestureIndicatorTimer = setTimeout(() => {
    gestureIndicator.value = ''
    gestureIndicatorTimer = null
  }, 700)
}

function formatClock(seconds) {
  const value = Math.max(0, Number(seconds) || 0)
  const m = Math.floor(value / 60)
  const s = Math.floor(value % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function onMediaEnded() {
  if (playbackMode.value === 'loop-single') return
  const queue = queueItems.value
  if (queue.length <= 1) return
  const currentIndex = queue.findIndex((entry) => entry.path === props.item.path && (entry.source || props.item.source) === props.item.source)
  let nextIndex = -1
  if (playbackMode.value === 'shuffle-all') {
    if (queue.length > 1) {
      do { nextIndex = Math.floor(Math.random() * queue.length) } while (nextIndex === currentIndex)
    }
  } else {
    if (currentIndex < 0) nextIndex = 0
    else if (currentIndex + 1 < queue.length) nextIndex = currentIndex + 1
    else if (playbackMode.value === 'play-all-looped') nextIndex = 0
  }
  if (nextIndex >= 0 && queue[nextIndex]) goToQueueItem(queue[nextIndex])
}

function gestureZone(clientX, rect) {
  const x = clientX - rect.left
  if (x < rect.width / 3) return 'left'
  if (x > (rect.width * 2) / 3) return 'right'
  return 'center'
}

function updateScrubPreview(clientX, rect, el) {
  const percent = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)))
  scrubPreview.percent = percent
  const duration = Number(el.duration) || 0
  scrubPreview.time = formatClock(duration > 0 ? (percent / 100) * duration : 0)
  if (props.item?.hasPreview && !props.publicHash && appState.user?.preview?.video !== false) {
    scrubPreview.url = getPreviewUrl(props.item.source, props.item.path, props.item.modified, 'large', percent)
  } else {
    scrubPreview.url = ''
  }
}

function onGesturePointerDown(event) {
  const el = mediaEl.value
  if (!el || (event.button !== undefined && event.button !== 0)) return
  const rect = event.currentTarget.getBoundingClientRect()
  gestureState = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    rect,
    zone: gestureZone(event.clientX, rect),
  }
  scrubbing = false
  gestureLongPressActive = false
  if (event.pointerType === 'touch') {
    if (gestureLongPressTimer) clearTimeout(gestureLongPressTimer)
    gestureLongPressTimer = setTimeout(() => {
      gestureLongPressTimer = null
      const media = mediaEl.value
      if (!media || !gestureState) return
      gestureLongPressActive = true
      media.playbackRate = 2
      showGestureIndicator('2×')
    }, 500)
  }
  try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* pointer capture unavailable */ }
}

function onGesturePointerMove(event) {
  if (!gestureState || event.pointerId !== gestureState.pointerId) return
  const el = mediaEl.value
  if (!el) return
  const dx = event.clientX - gestureState.startX
  const dy = event.clientY - gestureState.startY
  if (gestureLongPressTimer && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
    clearTimeout(gestureLongPressTimer)
    gestureLongPressTimer = null
  }
  if (!scrubbing && Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy)) {
    scrubbing = true
    scrubPreview.active = true
    el.pause?.()
  }
  if (scrubbing) updateScrubPreview(event.clientX, gestureState.rect, el)
}

function onGesturePointerUp(event) {
  if (!gestureState || event.pointerId !== gestureState.pointerId) return
  const el = mediaEl.value
  const state = gestureState
  gestureState = null
  if (gestureLongPressTimer) clearTimeout(gestureLongPressTimer)
  gestureLongPressTimer = null
  try { event.currentTarget.releasePointerCapture?.(event.pointerId) } catch { /* pointer capture unavailable */ }
  if (!el) return
  if (gestureLongPressActive) {
    gestureLongPressActive = false
    el.playbackRate = Number(playbackSpeed.value) || 1
    return
  }
  if (scrubbing) {
    scrubbing = false
    const duration = Number(el.duration) || 0
    if (duration > 0) {
      el.currentTime = (scrubPreview.percent / 100) * duration
      showGestureIndicator(formatClock(el.currentTime))
    }
    scrubPreview.active = false
    return
  }
  if (state.zone === 'left' || state.zone === 'right') {
    const delta = state.zone === 'left' ? -10 : 10
    const duration = Number(el.duration) || 0
    const next = Math.max(0, Math.min(duration || (el.currentTime + delta), el.currentTime + delta))
    el.currentTime = next
    showGestureIndicator(`${delta > 0 ? '+' : '-'}10s`)
  } else {
    if (el.paused) el.play?.().catch(() => {})
    else el.pause?.()
    showGestureIndicator(el.paused ? '❚❚' : '▶')
  }
}

function onGesturePointerCancel() {
  if (gestureLongPressTimer) clearTimeout(gestureLongPressTimer)
  gestureLongPressTimer = null
  if (gestureLongPressActive) { gestureLongPressActive = false; if (mediaEl.value) mediaEl.value.playbackRate = Number(playbackSpeed.value) || 1 }
  gestureState = null
  scrubbing = false
  scrubPreview.active = false
}

function applyEq() {
  eqFilters.forEach((filter, index) => {
    if (filter) filter.gain.value = Number(eqGains[index]) || 0
  })
}

async function ensureAudioGraph() {
  const el = mediaEl.value
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext
  if (!el || !AudioContextCtor) throw new Error('AudioContext unavailable')
  if (!audioContext) {
    audioContext = new AudioContextCtor()
    analyser = audioContext.createAnalyser()
    analyser.fftSize = Number(visualizerConfig.fftSize) || 256
    analyser.smoothingTimeConstant = Number(visualizerConfig.smoothing) || 0.8
    mediaSource = audioContext.createMediaElementSource(el)
    eqFilters = eqBands.map((band) => {
      const filter = audioContext.createBiquadFilter()
      filter.type = 'peaking'
      filter.frequency.value = band.freq
      filter.Q.value = 1.1
      filter.gain.value = 0
      return filter
    })
    let node = mediaSource
    for (const filter of eqFilters) {
      node.connect(filter)
      node = filter
    }
    node.connect(analyser)
    analyser.connect(audioContext.destination)
    channelSplitter = audioContext.createChannelSplitter(2)
    analyserL = audioContext.createAnalyser()
    analyserR = audioContext.createAnalyser()
    node.connect(channelSplitter)
    channelSplitter.connect(analyserL, 0)
    channelSplitter.connect(analyserR, 1)
  }
  applyVisualizerConfig()
  applyEq()
  await audioContext.resume?.()
}

function stopVisualizer() {
  if (visualizerRaf) cancelAnimationFrame(visualizerRaf)
  visualizerRaf = 0
  showVisualizer.value = false
}

function destroyAudioGraph() {
  stopVisualizer()
  try { mediaSource?.disconnect?.() } catch { /* ignore */ }
  try { analyser?.disconnect?.() } catch { /* ignore */ }
  for (const filter of eqFilters) {
    try { filter?.disconnect?.() } catch { /* ignore */ }
  }
  eqFilters = []
  mediaSource = null
  analyser = null
  analyserL = null
  analyserR = null
  channelSplitter = null
  try { audioContext?.close?.() } catch { /* ignore */ }
  audioContext = null
}

function visualizerColors() {
  if (visualizerConfig.color === 'rainbow') return ['rainbow', 'rainbow']
  if (visualizerConfig.color === 'accent') {
    const styles = getComputedStyle(document.documentElement)
    return [styles.getPropertyValue('--accent-color').trim() || '#3584e4', '#d56199']
  }
  return VISUALIZER_PALETTES[visualizerConfig.color] || ['#3584e4', '#2190a4']
}

function drawBarSet(ctx, data, xStart, width, height, ratio, color, bars, peakStore) {
  if (peakStore.length !== bars) peakStore.length = bars
  const barWidth = width / bars
  for (let i = 0; i < bars; i += 1) {
    const startBin = Math.floor((data.length * i) / bars)
    const endBin = Math.max(startBin + 1, Math.floor((data.length * (i + 1)) / bars))
    let peak = 0
    for (let j = startBin; j < endBin && j < data.length; j += 1) peak = Math.max(peak, data[j] || 0)
    const value = peak / 255
    const barHeight = Math.max(2 * ratio, value * (height - 4 * ratio))
    const x = xStart + i * barWidth + barWidth * 0.15
    const w = Math.max(1, barWidth * 0.7)
    const y = height - barHeight - 2 * ratio
    ctx.globalAlpha = 0.55 + value * 0.45
    ctx.fillStyle = color === 'rainbow' ? `hsl(${Math.round((i / bars) * 300)} 78% 58%)` : color
    ctx.fillRect(x, y, w, barHeight)
    if (visualizerConfig.showPeaks) {
      peakStore[i] = Math.max(barHeight, (peakStore[i] || 0) * 0.95 - 0.5 * ratio)
      ctx.globalAlpha = 1
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x, height - peakStore[i] - 2 * ratio, w, Math.max(1, ratio))
    }
  }
  ctx.globalAlpha = 1
}

function drawVisualizer() {
  const canvas = visualizerCanvas.value
  if (!canvas || !analyser) return
  const rect = canvas.getBoundingClientRect()
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.max(1, Math.round(rect.width * ratio))
  const height = Math.max(1, Math.round(128 * ratio))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const bars = Math.max(8, Math.min(64, Number(visualizerConfig.barCount) || 32))
  ctx.clearRect(0, 0, width, height)
  if (visualizerConfig.showScales) {
    ctx.strokeStyle = 'rgba(128, 128, 128, 0.35)'
    for (let i = 1; i < 4; i += 1) {
      const y = (height / 4) * i
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
  }
  const [leftColor, rightColor] = visualizerColors()
  const sampleRate = analyser.context?.sampleRate || 48000
  const nyquist = sampleRate / 2
  const minFreq = Math.max(0, Math.min(nyquist - 1, Number(visualizerConfig.minFrequency) || 20))
  const maxFreq = Math.max(minFreq + 1, Math.min(nyquist, Number(visualizerConfig.maxFrequency) || 16000))
  const monoData = new Uint8Array(analyser.frequencyBinCount)
  analyser.getByteFrequencyData(monoData)
  const minBin = Math.floor((minFreq / nyquist) * monoData.length)
  const maxBin = Math.max(minBin + 1, Math.floor((maxFreq / nyquist) * monoData.length))
  const sliceData = (source) => source.slice(minBin, Math.max(minBin + 1, maxBin))
  if (visualizerConfig.channels === 'stereo' && analyserL && analyserR) {
    const leftData = new Uint8Array(analyserL.frequencyBinCount)
    const rightData = new Uint8Array(analyserR.frequencyBinCount)
    analyserL.getByteFrequencyData(leftData)
    analyserR.getByteFrequencyData(rightData)
    const halfBars = Math.max(4, Math.floor(bars / 2))
    drawBarSet(ctx, sliceData(leftData), 0, width / 2 - 2, height, ratio, leftColor, halfBars, peakValuesL)
    drawBarSet(ctx, sliceData(rightData), width / 2 + 2, width / 2 - 2, height, ratio, rightColor, halfBars, peakValuesR)
  } else {
    drawBarSet(ctx, sliceData(monoData), 0, width, height, ratio, leftColor, bars, peakValues)
  }
  visualizerRaf = requestAnimationFrame(drawVisualizer)
}

async function toggleVisualizer() {
  if (showVisualizer.value) {
    stopVisualizer()
    return
  }
  try {
    await ensureAudioGraph()
    showVisualizer.value = true
    await nextTick()
    drawVisualizer()
  } catch {
    stopVisualizer()
    showToast({ title: t('player.visualizer.title') })
  }
}

async function toggleEqualizer() {
  if (eqOpen.value) {
    eqOpen.value = false
    return
  }
  try {
    await ensureAudioGraph()
    eqOpen.value = true
  } catch {
    showToast({ title: 'EQ' })
  }
}

function resetEqualizer() {
  for (let i = 0; i < eqGains.length; i += 1) eqGains[i] = 0
}

function applyEqPreset(presetId) {
  const preset = EQ_PRESETS.find((entry) => entry.id === presetId)
  if (!preset) return
  for (let i = 0; i < eqGains.length; i += 1) eqGains[i] = preset.gains[i] || 0
}

function onCaptionStyleChange(value) {
  captionStyle.value = value
  try { localStorage.setItem(CAPTION_STYLE_KEY, value) } catch { /* ignore */ }
}

function onCaptionFontChange(value) {
  captionFont.value = value
  try { localStorage.setItem('filebrowser:caption-font', value) } catch { /* ignore */ }
}

function applyCaptionLayout() {
  const el = mediaEl.value
  if (!el || selectedSubtitleIndex.value < 0) return
  const track = el.textTracks?.[selectedSubtitleIndex.value]
  if (!track) return
  const line = captionMargin.value === 'high' ? 70 : captionMargin.value === 'low' ? 88 : 80
  try {
    for (const cue of track.cues || []) {
      cue.snapToLines = false
      cue.line = line
    }
  } catch { /* cue layout unsupported */ }
}

function onCaptionMarginChange(value) {
  captionMargin.value = value
  try { localStorage.setItem('filebrowser:caption-margin', value) } catch { /* ignore */ }
  nextTick(applyCaptionLayout)
}

function onLyricsSizeChange(value) {
  lyricsStyle.size = value
}

function onLyricsOffsetChange(event) {
  const value = Number(event.target.value)
  lyricsStyle.offset = Number.isFinite(value) ? value : 0
  onMediaTimeUpdate()
}

function onQueueDragStart(index, event) {
  draggedQueueIndex.value = index
  if (event?.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    try { event.dataTransfer.setData('text/plain', String(index)) } catch { /* ignore */ }
  }
}

function onQueueDrop(index) {
  const from = draggedQueueIndex.value
  draggedQueueIndex.value = -1
  if (from < 0 || from === index) return
  const list = [...localQueue.value]
  const filtered = list.filter((entry) => entry && entry.path)
  if (from >= filtered.length || index >= filtered.length) return
  const [moved] = filtered.splice(from, 1)
  filtered.splice(index, 0, moved)
  localQueue.value = filtered
}

function resetVisualizerConfig() {
  Object.assign(visualizerConfig, DEFAULT_VISUALIZER)
}

async function toggleVisualizerSettings() {
  if (visualizerConfigOpen.value) {
    visualizerConfigOpen.value = false
    return
  }
  try {
    await ensureAudioGraph()
    visualizerConfigOpen.value = true
  } catch {
    showToast({ title: t('player.visualizer.settings') })
  }
}

function applyVisualizerConfig() {
  for (const node of [analyser, analyserL, analyserR]) {
    if (!node) continue
    try {
      node.fftSize = Number(visualizerConfig.fftSize) || 256
      node.smoothingTimeConstant = Math.max(0, Math.min(0.99, Number(visualizerConfig.smoothing) || 0.8))
    } catch { /* ignore */ }
  }
  peakValues = []
  peakValuesL = []
  peakValuesR = []
  try { localStorage.setItem(VISUALIZER_STORAGE_KEY, JSON.stringify({ ...visualizerConfig })) } catch { /* ignore */ }
}

async function ensureAudioGraphForPlayback() {
  if (eqGains.some((value) => Number(value) !== 0) || showVisualizer.value) {
    try {
      await ensureAudioGraph()
      if (showVisualizer.value && !visualizerRaf) drawVisualizer()
    } catch { /* ignore audio graph errors */ }
  }
}

function onLyricLineChanged() {
  if (!showLyrics.value || lockLyrics.value) return
  nextTick(() => {
    const line = document.querySelector('.media-lyric-line.active')
    line?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  })
}

watch(eqGains, () => {
  try { localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify([...eqGains])) } catch { /* ignore */ }
  applyEq()
}, { deep: true })

watch(currentLyricIndex, onLyricLineChanged)

function normalizeMediaSettings(data) {
  const transcode = data?.transcode || {}
  const enabledProfiles = Array.isArray(transcode.enabledProfiles)
    ? transcode.enabledProfiles
    : ['quality', 'balanced', 'datasaver'].filter((id) => transcode.profiles?.[id]?.enabled)
  return {
    enabled: Boolean(transcode.enabled),
    profiles: enabledProfiles,
  }
}

async function loadMediaSettings() {
  if (props.kind !== 'video' || props.publicHash) return
  if (globalVars.ffmpegAvailable !== true) return
  try {
    const normalized = normalizeMediaSettings(await request('settings/media'))
    transcodeEnabled.value = normalized.enabled
    transcodeProfiles.value = normalized.profiles
  } catch {
    transcodeEnabled.value = false
    transcodeProfiles.value = []
  }
}

async function loadLyrics() {
  if (props.kind !== 'audio' || props.publicHash || !props.item?.source) return
  try {
    const data = await request('media/lyrics', { params: { source: props.item.source, path: props.item.path } })
    lyrics.value = String(data?.lyrics || '').trim()
  } catch {
    lyrics.value = ''
  }
}

function applyPlaybackRate() {
  const el = mediaEl.value
  if (el) el.playbackRate = Number(playbackSpeed.value) || 1
}

function onSpeedChange(value) {
  playbackSpeed.value = String(value)
  applyPlaybackRate()
}

function applySubtitleModes() {
  const el = mediaEl.value
  if (!el) return
  const tracks = el.textTracks || []
  for (let i = 0; i < tracks.length; i += 1) {
    tracks[i].mode = i === selectedSubtitleIndex.value ? 'showing' : 'disabled'
  }
  setTimeout(applyCaptionLayout, 0)
  nextTick(applyCaptionLayout)
}

function onSubtitleSelect(value) {
  selectedSubtitleIndex.value = value === 'off' ? -1 : Number(value)
  nextTick(applySubtitleModes)
}

function onCaptionSizeChange(value) {
  captionSize.value = value
  try { localStorage.setItem('filebrowser:caption-size', value) } catch { /* ignore */ }
}

async function loadSubtitles() {
  if (props.kind !== 'video' || props.publicHash || !props.item?.source) return
  try {
    const meta = await request('media/metadata', { params: { source: props.item.source, path: props.item.path } })
    const rawTracks = Array.isArray(meta?.subtitles) ? meta.subtitles : []
    const loaded = []
    for (const track of rawTracks) {
      try {
        const data = await request('media/subtitles', {
          params: {
            source: props.item.source,
            path: props.item.path,
            name: track.name,
            embedded: track.embedded ? 'true' : undefined,
          },
        })
        const content = typeof data === 'string' ? data : (data?.content || '')
        if (!content.trim()) continue
        const url = URL.createObjectURL(new Blob([content], { type: 'text/vtt' }))
        subtitleObjectUrls.push(url)
        loaded.push({
          ...track,
          label: track.title || track.language || track.srclang || track.name,
          url,
        })
      } catch { /* skip unreadable track */ }
    }
    subtitleTracks.value = loaded
  } catch { /* metadata unavailable */ }
}

function stopHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  heartbeatTimer = null
}

function sendHeartbeat() {
  if (!session?.id || !mediaEl.value) return
  request(`media/transcode/sessions/${encodeURIComponent(session.id)}/heartbeat`, {
    method: 'PATCH',
    body: {
      playheadSec: Number(mediaEl.value.currentTime) || 0,
      paused: Boolean(mediaEl.value.paused),
      clientId,
    },
  }).catch(() => {})
}

function startHeartbeat() {
  stopHeartbeat()
  const interval = Math.max(2, Number(session?.heartbeatIntervalSec) || 5)
  heartbeatTimer = setInterval(sendHeartbeat, interval * 1000)
}

function stopSession({ keepalive = false } = {}) {
  const id = session?.id
  session = null
  stopHeartbeat()
  if (!id) return
  fetch(apiPath(`media/transcode/sessions/${encodeURIComponent(id)}`), {
    method: 'DELETE',
    credentials: 'same-origin',
    keepalive,
  }).catch(() => {})
}

function destroyHls() {
  try { hls?.destroy?.() } catch { /* ignore */ }
  hls = null
}

function playlistUrl(info) {
  const base = String(info?.deliveryBaseUrl || '').replace(/\/+$/, '')
  return `${base}/index.m3u8`
}

function fallbackToNative(restoreTime = 0, resume = false) {
  destroyHls()
  stopSession({ keepalive: true })
  mode.value = 'native'
  nextTick(() => {
    const el = mediaEl.value
    if (!el) return
    el.load?.()
    const apply = () => {
      if (Number.isFinite(restoreTime) && restoreTime > 0) {
        try { el.currentTime = restoreTime } catch { /* ignore */ }
      }
      if (resume) el.play?.().catch(() => {})
    }
    if (el.readyState >= 1) apply()
    else el.addEventListener('loadedmetadata', apply, { once: true })
  })
}

async function attachHls(url, resume) {
  const el = mediaEl.value
  if (!el) return
  if (el.canPlayType('application/vnd.apple.mpegurl')) {
    el.src = url
    if (resume) el.play?.().catch(() => {})
    return
  }
  const mod = await import('hls.js')
  const Hls = mod.default || mod.Hls
  if (!Hls?.isSupported?.()) throw new Error(t('player.transcodeUnsupportedFormat'))
  destroyHls()
  hls = new Hls({ enableWorker: true, lowLatencyMode: false })
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (!data?.fatal) return
    transcodeError.value = t('player.transcodeFailed')
    showToast({ title: transcodeError.value })
    fallbackToNative(Number(el.currentTime) || 0, !el.paused)
  })
  hls.loadSource(url)
  hls.attachMedia(el)
  if (resume) {
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      el.play?.().catch(() => {})
    })
  }
}

async function switchMode(nextMode) {
  if (nextMode === mode.value || startingTranscode.value) return
  const el = mediaEl.value
  const currentTime = Number(el?.currentTime) || 0
  const wasPlaying = Boolean(el && !el.paused)
  const previousMode = mode.value
  if (nextMode === 'native') {
    if (previousMode !== 'native') {
      destroyHls()
      stopSession({ keepalive: true })
      mode.value = 'native'
      transcodeError.value = ''
      await nextTick()
      const target = mediaEl.value
      if (target) {
        target.load?.()
        const apply = () => {
          if (currentTime > 0) {
            try { target.currentTime = currentTime } catch { /* ignore */ }
          }
          if (wasPlaying) target.play?.().catch(() => {})
        }
        if (target.readyState >= 1) apply()
        else target.addEventListener('loadedmetadata', apply, { once: true })
      }
    }
    return
  }
  if (!canUseTranscode.value) return
  startingTranscode.value = true
  transcodeError.value = ''
  const oldMode = previousMode
  if (oldMode !== 'native') {
    destroyHls()
    stopSession({ keepalive: true })
  }
  try {
    const info = await request('media/transcode/sessions', {
      method: 'POST',
      body: {
        source: props.item.source,
        path: props.item.path,
        viewToken: props.item.viewToken || '',
        profile: nextMode,
        clientId,
        startSec: currentTime,
        replaceSessionId: '',
      },
    })
    if (disposed) {
      session = info
      stopSession({ keepalive: true })
      return
    }
    session = info
    mode.value = nextMode
    startHeartbeat()
    await nextTick()
    await attachHls(playlistUrl(info), wasPlaying)
  } catch (err) {
    transcodeError.value = err?.message || t('player.transcodeFailed')
    showToast({ title: `${t('player.transcodeFailed')}: ${transcodeError.value}` })
    if (previousMode !== 'native') fallbackToNative(currentTime, wasPlaying)
    else mode.value = 'native'
  } finally {
    startingTranscode.value = false
  }
}

watch(mediaEl, (el) => {
  if (!el) return
  applyPlaybackRate()
  nextTick(applySubtitleModes)
})
watch(visualizerConfig, applyVisualizerConfig, { deep: true })
watch(() => props.queue, (next) => {
  localQueue.value = Array.isArray(next) ? [...next] : []
}, { deep: false })
watch(lyricsStyle, (value) => {
  try { localStorage.setItem(LYRICS_STYLE_KEY, JSON.stringify(value)) } catch { /* ignore */ }
}, { deep: true })



onMounted(() => {
  loadMediaSettings()
  loadLyrics()
  loadSubtitles()
})

onBeforeUnmount(() => {
  disposed = true
  for (const url of subtitleObjectUrls) { try { URL.revokeObjectURL(url) } catch { /* ignore */ } }
  subtitleObjectUrls = []
  if (gestureIndicatorTimer) clearTimeout(gestureIndicatorTimer)
  if (gestureTimer) clearTimeout(gestureTimer)
  destroyAudioGraph()
  destroyHls()
  stopSession({ keepalive: true })
})
</script>

<template>
  <div v-if="kind === 'video'" class="media-player media-player--video">
    <video
      ref="mediaEl"
      class="preview-media"
      :class="[`caption-size-${captionSize}`, `caption-style-${captionStyle}`, `caption-font-${captionFont}`, `caption-margin-${captionMargin}`]"
      :src="activeSrc"
      controls
      :autoplay="autoplayEnabled"
      :loop="loopEnabled"
      playsinline
      @ended="onMediaEnded"
      @play="ensureAudioGraphForPlayback"
    >
      <track
        v-for="(track, index) in subtitleTracks"
        :key="track.url"
        kind="subtitles"
        :src="track.url"
        :label="track.label"
        :srclang="track.srclang || track.language || 'und'"
        :default="index === selectedSubtitleIndex"
      />
      {{ t('ui.videoCannotPlay') }}
    </video>
    <div class="media-player-toolbar">
      <AdwDropdown
        :model-value="playbackMode"
        :options="playbackModeOptions"
        :aria-label="t('player.playbackMode')"
        @update:model-value="playbackMode = $event"
      />
      <AdwDropdown
        :model-value="playbackSpeed"
        :options="SPEED_OPTIONS"
        :aria-label="t('player.speed')"
        @update:model-value="onSpeedChange"
      />
      <AdwDropdown
        v-if="subtitleOptions.length > 1"
        :model-value="selectedSubtitleIndex < 0 ? 'off' : String(selectedSubtitleIndex)"
        :options="subtitleOptions"
        :aria-label="t('player.captionSize')"
        @update:model-value="onSubtitleSelect"
      />
      <AdwDropdown
        v-if="subtitleTracks.length"
        :model-value="captionSize"
        :options="captionSizeOptions"
        :aria-label="t('player.captionSize')"
        @update:model-value="onCaptionSizeChange"
      />
      <AdwDropdown
        v-if="subtitleTracks.length"
        :model-value="captionStyle"
        :options="captionStyleOptions"
        :aria-label="t('player.captionSize')"
        @update:model-value="onCaptionStyleChange"
      />
      <AdwDropdown
        v-if="subtitleTracks.length"
        :model-value="captionFont"
        :options="captionFontOptions"
        aria-label="Caption font"
        @update:model-value="onCaptionFontChange"
      />
      <AdwDropdown
        v-if="subtitleTracks.length"
        :model-value="captionMargin"
        :options="captionMarginOptions"
        aria-label="Caption margin"
        @update:model-value="onCaptionMarginChange"
      />
      <button v-if="queueItems.length > 1" type="button" class="btn flat" :aria-pressed="queueOpen" @click="queueOpen = !queueOpen">
        {{ t('player.queue') }}
      </button>
      <AdwDropdown
        v-if="canUseTranscode"
        :model-value="mode"
        :options="playbackOptions"
        :aria-label="t('player.playbackMode')"
        :disabled="startingTranscode"
        @update:model-value="switchMode"
      />
      <span v-if="startingTranscode" class="media-player-status">{{ t('player.transcodeLoading') }}</span>
      <span v-else-if="transcodeError" class="media-player-status error">{{ transcodeError }}</span>
    </div>

    <div v-if="queueOpen && queueItems.length > 1" class="media-queue-panel" @click.stop>
      <div class="media-queue-title">{{ t('player.queue') }}</div>
      <button
        v-for="(entry, entryIndex) in queueItems"
        :key="`${entry.source}:${entry.path}`"
        type="button"
        class="media-queue-item"
        :class="{ active: entry.path === item.path && (entry.source || item.source) === item.source }"
        draggable="true"
        @click="goToQueueItem(entry)"
        @dragstart="onQueueDragStart(entryIndex, $event)"
        @dragover.prevent
        @drop.prevent="onQueueDrop(entryIndex)"
      >
        {{ entry.name }}
      </button>
    </div>
  </div>

  <div v-else class="media-player media-player--audio">
    <div class="audio-preview-card">
      <span class="audio-cover">
        <FileIcon :item="{ ...item, isDir: false, name: item.name || 'audio.mp3', type: item.type || 'audio/mpeg' }" :size="56" />
      </span>
      <div class="audio-heading">
        <div class="preview-name">{{ item.name }}</div>
        <div class="audio-kind">{{ t('general.audio', { suffix: '' }) }}</div>
      </div>
      <audio
        ref="mediaEl"
        class="media-audio-element"
        :src="src"
        controls
        :autoplay="autoplayEnabled"
        :loop="loopEnabled"
        preload="metadata"
        @timeupdate="onMediaTimeUpdate"
        @ended="onMediaEnded"
        @play="ensureAudioGraphForPlayback"
      ></audio>
      <div class="media-player-controls">
        <AdwDropdown
          :model-value="playbackMode"
          :options="playbackModeOptions"
          :aria-label="t('player.playbackMode')"
          @update:model-value="playbackMode = $event"
        />
        <AdwDropdown
          :model-value="playbackSpeed"
          :options="SPEED_OPTIONS"
          :aria-label="t('player.speed')"
          @update:model-value="onSpeedChange"
        />
        <button v-if="queueItems.length > 1" type="button" class="btn flat" :aria-pressed="queueOpen" @click="queueOpen = !queueOpen">
          {{ t('player.queue') }}
        </button>
        <button
          v-if="lyrics"
          type="button"
          class="btn flat"
          :class="{ suggested: showLyrics }"
          :aria-pressed="showLyrics"
          @click="toggleLyricsPanel"
        >
          {{ t('player.toggleLyrics') }}
        </button>
        <button
          v-if="visualizerSupported"
          type="button"
          class="btn flat"
          :class="{ suggested: showVisualizer }"
          :aria-pressed="showVisualizer"
          @click="toggleVisualizer"
        >
          {{ t('player.visualizer.title') }}
        </button>
        <button
          v-if="showVisualizer"
          type="button"
          class="btn flat"
          :class="{ suggested: visualizerConfigOpen }"
          :aria-pressed="visualizerConfigOpen"
          @click="toggleVisualizerSettings"
        >
          {{ t('player.visualizer.settings') }}
        </button>
        <button
          v-if="visualizerSupported"
          type="button"
          class="btn flat"
          :class="{ suggested: eqOpen }"
          :aria-pressed="eqOpen"
          aria-label="EQ"
          @click="toggleEqualizer"
        >
          EQ
        </button>
      </div>
    </div>

    <canvas v-if="showVisualizer" ref="visualizerCanvas" class="media-visualizer" aria-hidden="true"></canvas>

    <div v-if="visualizerConfigOpen" class="media-eq-panel media-visualizer-panel">
      <div class="media-eq-header">
        <span>{{ t('player.visualizer.settings') }}</span>
        <button type="button" class="btn flat" @click="resetVisualizerConfig">{{ t('player.visualizer.resetDefaults') }}</button>
      </div>
      <label class="media-eq-row">
        <span class="media-eq-label">{{ t('player.visualizer.barCount') }}</span>
        <input v-model.number="visualizerConfig.barCount" type="range" min="8" max="64" step="4" :aria-label="t('player.visualizer.barCount')" />
        <span class="media-eq-value">{{ visualizerConfig.barCount }}</span>
      </label>
      <div class="media-eq-row">
        <span class="media-eq-label">FFT</span>
        <AdwDropdown v-model="visualizerConfig.fftSize" :options="fftSizeOptions" :aria-label="t('player.visualizer.fftSize')" />
        <span class="media-eq-value"></span>
      </div>
      <div class="media-eq-row">
        <span class="media-eq-label">Color</span>
        <AdwDropdown v-model="visualizerConfig.color" :options="visualizerColorOptions" aria-label="Color" />
        <span class="media-eq-value"></span>
      </div>
      <div class="media-eq-row">
        <span class="media-eq-label">Channels</span>
        <AdwDropdown v-model="visualizerConfig.channels" :options="visualizerChannelOptions" aria-label="Channels" />
        <span class="media-eq-value"></span>
      </div>
      <label class="media-eq-row">
        <span class="media-eq-label">{{ t('player.visualizer.minFrequency') }}</span>
        <input v-model.number="visualizerConfig.minFrequency" class="entry media-setting-number" type="number" min="0" max="20000" :aria-label="t('player.visualizer.minFrequency')" />
        <span class="media-eq-value">Hz</span>
      </label>
      <label class="media-eq-row">
        <span class="media-eq-label">{{ t('player.visualizer.maxFrequency') }}</span>
        <input v-model.number="visualizerConfig.maxFrequency" class="entry media-setting-number" type="number" min="1" max="24000" :aria-label="t('player.visualizer.maxFrequency')" />
        <span class="media-eq-value">Hz</span>
      </label>
      <label class="media-eq-row">
        <span class="media-eq-label">{{ t('player.visualizer.smoothing') }}</span>
        <input v-model.number="visualizerConfig.smoothing" type="range" min="0" max="0.95" step="0.05" :aria-label="t('player.visualizer.smoothing')" />
        <span class="media-eq-value">{{ visualizerConfig.smoothing }}</span>
      </label>
      <CheckButton v-model="visualizerConfig.showPeaks" :label="t('player.visualizer.showPeaks')" row />
      <CheckButton v-model="visualizerConfig.showScales" :label="t('player.visualizer.showScales')" row />
    </div>

    <div v-if="eqOpen" class="media-eq-panel" aria-label="EQ">
      <div class="media-eq-header">
        <span>EQ</span>
        <button type="button" class="btn flat" @click="resetEqualizer">{{ t('general.reset', { suffix: '' }) }}</button>
      </div>
      <div class="media-eq-presets">
        <button
          v-for="preset in EQ_PRESETS"
          :key="preset.id"
          type="button"
          class="btn flat"
          @click="applyEqPreset(preset.id)"
        >
          {{ preset.id }}
        </button>
      </div>
      <label v-for="(band, index) in eqBands" :key="band.freq" class="media-eq-row">
        <span class="media-eq-label">{{ band.label }}</span>
        <input
          v-model.number="eqGains[index]"
          type="range"
          min="-12"
          max="12"
          step="1"
          :aria-label="`${band.label} dB`"
        />
        <span class="media-eq-value">{{ eqGains[index] > 0 ? '+' : '' }}{{ eqGains[index] }} dB</span>
      </label>
    </div>

    <div v-if="queueOpen && queueItems.length > 1" class="media-queue-panel" @click.stop>
      <div class="media-queue-title">{{ t('player.queue') }}</div>
      <button
        v-for="(entry, entryIndex) in queueItems"
        :key="`${entry.source}:${entry.path}`"
        type="button"
        class="media-queue-item"
        :class="{ active: entry.path === item.path && (entry.source || item.source) === item.source }"
        draggable="true"
        @click="goToQueueItem(entry)"
        @dragstart="onQueueDragStart(entryIndex, $event)"
        @dragover.prevent
        @drop.prevent="onQueueDrop(entryIndex)"
      >
        {{ entry.name }}
      </button>
    </div>

    <div v-if="lyrics && showLyrics" class="media-lyrics-panel" :class="`lyrics-size-${lyricsStyle.size}`" :aria-label="t('player.lyrics')">
      <div class="media-lyrics-header">
        <div class="media-lyrics-title">{{ t('player.lyrics') }}</div>
        <button type="button" class="btn flat" :aria-pressed="lockLyrics" @click="lockLyrics = !lockLyrics">
          {{ lockLyrics ? t('player.unlockLyrics') : t('player.lockLyrics') }}
        </button>
      </div>
      <div class="media-lyrics-controls">
        <AdwDropdown
          :model-value="lyricsStyle.size"
          :options="lyricsSizeOptions"
          aria-label="Lyrics size"
          @update:model-value="onLyricsSizeChange"
        />
        <label class="media-lyrics-offset">
          <span>{{ Number(lyricsStyle.offset) > 0 ? '+' : '' }}{{ lyricsStyle.offset }}s</span>
          <input
            type="range"
            min="-2"
            max="2"
            step="0.1"
            :value="lyricsStyle.offset"
            aria-label="Lyrics offset"
            @input="onLyricsOffsetChange"
          />
        </label>
      </div>
      <div v-if="hasSyncedLyrics" class="media-lyrics-lines">
        <button
          v-for="(line, index) in parsedLyrics"
          :key="`${line.time}:${index}`"
          type="button"
          class="media-lyric-line"
          :class="{ active: index === currentLyricIndex }"
          @click="seekToLyric(line)"
        >
          <template v-if="line.words && line.words.length">
            <span
              v-for="(word, wordIndex) in line.words"
              :key="wordIndex"
              class="media-lyric-word"
              :class="{ sung: currentTimeSec + 0.05 >= word.time, current: isCurrentWord(line, wordIndex) }"
            >{{ word.text }}</span>
          </template>
          <template v-else>{{ line.text || '♪' }}</template>
        </button>
      </div>
      <pre v-else class="media-lyrics-text">{{ lyrics }}</pre>
    </div>
  </div>
</template>
