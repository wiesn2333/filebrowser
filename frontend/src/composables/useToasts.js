import { reactive } from 'vue'

let sequence = 0

// Module-level store: one active toast at a time, like AdwToastOverlay.
export const toasts = reactive([])

export function dismissToast(id) {
  const index = toasts.findIndex((toast) => toast.id === id)
  if (index !== -1) toasts.splice(index, 1)
}

export function showToast({ title, actionLabel = '', onAction = null, timeout = 6000 }) {
  sequence += 1
  const toast = {
    id: sequence,
    title,
    actionLabel,
    onAction,
    timeout,
  }
  toasts.splice(0, toasts.length, toast)
  return toast.id
}
