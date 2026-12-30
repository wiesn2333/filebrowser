import { ref } from 'vue'

let deferredPrompt = null
let initialized = false

export const installAvailable = ref(false)

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true
}

function syncAvailability() {
  installAvailable.value = deferredPrompt !== null && !isStandalone()
}

function storeDeferredPrompt(event) {
  if (!event) return
  event.preventDefault()
  deferredPrompt = event
  window.__pwaDeferredPrompt = event
  syncAvailability()
}

export function initPwaInstall() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  if (window.__pwaDeferredPrompt) storeDeferredPrompt(window.__pwaDeferredPrompt)
  window.addEventListener('beforeinstallprompt', storeDeferredPrompt)
  window.addEventListener('pwa-install-available', () => {
    if (window.__pwaDeferredPrompt) storeDeferredPrompt(window.__pwaDeferredPrompt)
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    window.__pwaDeferredPrompt = null
    syncAvailability()
  })
  syncAvailability()
}

export function canInstall() {
  return installAvailable.value
}

export async function promptInstall() {
  if (!deferredPrompt) return false
  const promptEvent = deferredPrompt
  deferredPrompt = null
  window.__pwaDeferredPrompt = null
  syncAvailability()
  await promptEvent.prompt()
  const choice = await promptEvent.userChoice
  return choice?.outcome === 'accepted'
}
