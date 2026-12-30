<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'
import { appState } from '../store/app.js'

defineProps({
  userName: { type: String, required: true },
  compact: { type: Boolean, default: false },
})

const emit = defineEmits(['account-settings', 'logout'])
const { t } = useI18n()

const open = ref(false)
const rootEl = ref(null)
const buttonEl = ref(null)
const menuId = uid('account-menu')

function toggle() {
  open.value = !open.value
}

function choose(action) {
  open.value = false
  buttonEl.value?.focus()
  emit(action)
}

function onDocumentPointerDown(event) {
  if (!open.value) return
  if (rootEl.value && !rootEl.value.contains(event.target)) open.value = false
}

function onKeydown(event) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    open.value = false
    buttonEl.value?.focus()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="rootEl" class="account-menu-anchor" :class="{ compact }">
    <button
      ref="buttonEl"
      type="button"
      :class="compact ? 'icon-button small sidebar-account-icon' : 'sidebar-item sidebar-account'"
      :aria-label="compact ? t('ui.accountMenu') : undefined"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="toggle"
    >
      <AppIcon name="avatar-default" />
      <span v-if="appState.realtimeActive" class="realtime-status-dot" :aria-label="t('ui.realtime')" role="status"></span>
      <template v-if="!compact">
        <span class="sidebar-item-label">{{ userName }}</span>
        <AppIcon name="pan-down" :size="12" />
      </template>
    </button>

    <div
      v-if="open"
      :id="menuId"
      class="menu-popover account-popover"
      role="menu"
      :aria-label="t('ui.accountMenu')"
    >
      <button type="button" class="menu-item" role="menuitem" @click="choose('account-settings')">
        <AppIcon name="avatar-default" />
        <span>{{ t('ui.accountSettings') }}</span>
      </button>
      <div class="menu-separator" role="separator" />
      <button type="button" class="menu-item danger" role="menuitem" @click="choose('logout')">
        <AppIcon name="window-close" />
        <span>{{ t('ui.signOut') }}</span>
      </button>
    </div>
  </div>
</template>
