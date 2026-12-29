<script setup>
import { dismissToast, toasts } from '../composables/useToasts.js'
import ToastItem from './ToastItem.vue'

function activate(toast) {
  const callback = toast.onAction
  dismissToast(toast.id)
  if (typeof callback === 'function') callback()
}
</script>

<template>
  <div class="toast-overlay" aria-live="polite" aria-atomic="false">
    <ToastItem
      v-for="toast in toasts"
      :key="toast.id"
      :toast="toast"
      @dismiss="dismissToast"
      @action="activate"
    />
  </div>
</template>
