<script setup>
import { onBeforeUnmount, ref } from 'vue'

defineProps({
  labelledby: { type: String, default: undefined },
  variant: { type: String, default: 'default' },
  surfaceClass: { type: String, default: '' },
})

const emit = defineEmits(['cancel'])

const dialogEl = ref(null)
let closeTimer = null
let closeEndListener = null

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function clearClosing() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
  const el = dialogEl.value
  if (el) el.classList.remove('is-closing')
  const surface = el?.querySelector(':scope > .adw-dialog-surface')
  if (surface && closeEndListener) {
    surface.removeEventListener('animationend', closeEndListener)
  }
  closeEndListener = null
}

function finishClose() {
  clearClosing()
  if (dialogEl.value?.open) dialogEl.value.close()
}

function show() {
  const el = dialogEl.value
  if (!el) return
  clearClosing()
  if (!el.open) el.showModal()
}

function close() {
  const el = dialogEl.value
  if (!el || !el.open || closeTimer) return

  const surface = el.querySelector(':scope > .adw-dialog-surface')
  if (prefersReducedMotion() || !surface) {
    el.close()
    return
  }

  /* Animate surface + shadow + backdrop out before leaving the top layer. */
  el.classList.add('is-closing')
  closeEndListener = (event) => {
    if (event.target !== surface) return
    if (event.animationName !== 'dialog-out' && event.animationName !== 'sheet-out') return
    finishClose()
  }
  surface.addEventListener('animationend', closeEndListener)
  closeTimer = setTimeout(finishClose, 320)
}

function onCancel(event) {
  event.preventDefault()
  emit('cancel')
}

function onDialogClick(event) {
  if (event.target === dialogEl.value) emit('cancel')
}

onBeforeUnmount(clearClosing)

defineExpose({ show, close, el: dialogEl })
</script>

<template>
  <dialog
    ref="dialogEl"
    class="adw-dialog"
    :class="`adw-dialog--${variant}`"
    :aria-labelledby="labelledby"
    @cancel="onCancel"
    @click="onDialogClick"
  >
    <div class="adw-dialog-surface" :class="surfaceClass">
      <slot />
    </div>
  </dialog>
</template>
