<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const flash = ref(false)
const bolt = ref(false)
let scheduleTimer = null
let flashTimers = []

function clearTimers() {
  if (scheduleTimer) clearTimeout(scheduleTimer)
  scheduleTimer = null
  for (const id of flashTimers) clearTimeout(id)
  flashTimers = []
}

function triggerStrike() {
  bolt.value = true
  const setFlash = (value) => { flash.value = value }
  setFlash(true)
  const seq = [[70, false], [130, true], [210, false], [280, true], [360, false]]
  for (const [ms, value] of seq) flashTimers.push(setTimeout(() => setFlash(value), ms))
  flashTimers.push(setTimeout(() => { bolt.value = false }, 480))
}

function scheduleNext() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return
  const delay = 3500 + Math.random() * 7500
  scheduleTimer = setTimeout(() => {
    triggerStrike()
    scheduleNext()
  }, delay)
}

onMounted(() => {
  scheduleTimer = setTimeout(() => { triggerStrike(); scheduleNext() }, 1500)
})
onBeforeUnmount(clearTimers)
</script>

<template>
  <div class="halloween-lightning" aria-hidden="true">
    <div class="lightning-flash" :class="{ 'lightning-flash--active': flash }"></div>
    <svg v-if="bolt" class="lightning-bolt" viewBox="0 0 100 100" preserveAspectRatio="none">
      <path d="M55 0 L38 46 L55 46 L32 100 L48 52 L32 52 Z" />
    </svg>
  </div>
</template>
