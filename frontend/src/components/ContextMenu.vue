<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  x: { type: Number, default: 0 },
  y: { type: Number, default: 0 },
  sections: { type: Array, default: () => [] },
  label: { type: String, default: '' },
})

const emit = defineEmits(['close', 'select'])
const { t } = useI18n()

const menuId = uid('context-menu')
const menuEl = ref(null)
const left = ref(props.x)
const top = ref(props.y)

function enabledItems() {
  if (!menuEl.value) return []
  return Array.from(menuEl.value.querySelectorAll('.menu-item')).filter((el) => !el.disabled)
}

function focusFirst() {
  const items = enabledItems()
  items[0]?.focus()
}

async function positionAndFocus() {
  if (!props.open) return
  left.value = props.x
  top.value = props.y
  await nextTick()
  const rect = menuEl.value?.getBoundingClientRect()
  if (rect) {
    const margin = 8
    let nextLeft = props.x
    let nextTop = props.y
    if (nextLeft + rect.width > window.innerWidth - margin) {
      nextLeft = Math.max(margin, window.innerWidth - rect.width - margin)
    }
    if (nextTop + rect.height > window.innerHeight - margin) {
      nextTop = Math.max(margin, window.innerHeight - rect.height - margin)
    }
    left.value = nextLeft
    top.value = nextTop
  }
  await nextTick()
  focusFirst()
}

watch(
  () => [props.open, props.x, props.y, props.sections],
  () => {
    positionAndFocus()
  },
)

function close() {
  emit('close')
}

function activate(item) {
  if (!item || item.disabled) return
  emit('select', item.action, item)
  emit('close')
}

function onMenuKeydown(event) {
  const items = enabledItems()
  if (!items.length) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    return
  }
  const current = items.indexOf(document.activeElement)
  let next = null
  if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length
  else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = items.length - 1
  else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
    return
  } else if (event.key === 'Tab') {
    event.stopPropagation()
    close()
    return
  }
  if (next !== null) {
    event.preventDefault()
    items[next]?.focus()
  }
}

function onDocumentPointerDown(event) {
  if (!props.open) return
  if (menuEl.value && menuEl.value.contains(event.target)) return
  close()
}

function onDocumentKeydown(event) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

function onWindowChange() {
  if (props.open) close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown, true)
  window.addEventListener('resize', onWindowChange)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown, true)
  window.removeEventListener('resize', onWindowChange)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      :id="menuId"
      ref="menuEl"
      class="menu-popover context-menu"
      role="menu"
      :aria-label="label || t('ui.contextMenu')"
      :style="{ left: `${left}px`, top: `${top}px` }"
      @keydown="onMenuKeydown"
      @contextmenu.prevent
    >
      <template v-for="(section, sectionIndex) in sections" :key="sectionIndex">
        <div v-if="sectionIndex > 0" class="menu-separator" role="separator" />
        <template v-for="item in section" :key="item.action || item.label">
          <button
            type="button"
            class="menu-item"
            :class="{ danger: item.danger, 'is-busy': item.busy }"
            role="menuitem"
            :disabled="item.disabled"
            :aria-disabled="item.disabled || undefined"
            @click="activate(item)"
          >
            <AppIcon v-if="item.icon" :name="item.icon" :size="16" />
            <span>{{ item.label }}</span>
          </button>
        </template>
      </template>
    </div>
  </Teleport>
</template>
