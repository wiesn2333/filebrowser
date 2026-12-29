<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'

defineProps({
  userName: { type: String, required: true },
})

const emit = defineEmits(['account-settings', 'logout'])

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
  <div ref="rootEl" class="account-menu-anchor">
    <button
      ref="buttonEl"
      type="button"
      class="sidebar-item sidebar-account"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="toggle"
    >
      <AppIcon name="avatar-default" />
      <span class="sidebar-item-label">{{ userName }}</span>
      <AppIcon name="pan-down" :size="12" />
    </button>

    <div
      v-if="open"
      :id="menuId"
      class="menu-popover account-popover"
      role="menu"
      aria-label="Account Menu"
    >
      <button type="button" class="menu-item" role="menuitem" @click="choose('account-settings')">
        <AppIcon name="avatar-default" />
        <span>Account Settings</span>
      </button>
      <div class="menu-separator" role="separator" />
      <button type="button" class="menu-item danger" role="menuitem" @click="choose('logout')">
        <AppIcon name="window-close" />
        <span>Sign Out</span>
      </button>
    </div>
  </div>
</template>
