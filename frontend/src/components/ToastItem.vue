<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  toast: { type: Object, required: true },
})

const emit = defineEmits(['dismiss', 'action'])
const { t } = useI18n()

let timer = null
let startedAt = 0
let remaining = props.toast.timeout

function clear() {
  if (timer) clearTimeout(timer)
  timer = null
}

function start() {
  if (remaining <= 0) return
  startedAt = Date.now()
  timer = setTimeout(() => {
    clear()
    startedAt = 0
    remaining = 0
    emit('dismiss', props.toast.id)
  }, remaining)
}

function pause() {
  if (!timer) return
  clear()
  remaining = Math.max(0, remaining - (Date.now() - startedAt))
  startedAt = 0
}

function resume() {
  if (!timer && remaining > 0) start()
}

function act() {
  clear()
  emit('action', props.toast)
}

onMounted(start)
onBeforeUnmount(clear)
</script>

<template>
  <div
    class="toast"
    role="status"
    @mouseenter="pause"
    @mouseleave="resume"
    @focusin="pause"
    @focusout="resume"
  >
    <span class="toast-title">{{ toast.title }}</span>
    <button v-if="toast.actionLabel" type="button" class="toast-action" @click="act">
      {{ toast.actionLabel }}
    </button>
    <button
      type="button"
      class="icon-button small"
      :aria-label="t('ui.dismissNotification')"
      @click="emit('dismiss', toast.id)"
    >
      <AppIcon name="close" :size="14" />
    </button>
  </div>
</template>
