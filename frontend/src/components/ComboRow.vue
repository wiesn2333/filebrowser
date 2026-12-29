<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { type: String, required: true },
  options: { type: Array, required: true }, // [{ value, label }]
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue'])

const rootEl = ref(null)
const buttonEl = ref(null)
const popoverEl = ref(null)
const open = ref(false)
const optionEls = ref([])
const popoverStyle = ref({})

const currentLabel = computed(
  () => props.options.find((option) => option.value === props.modelValue)?.label ?? '',
)

function setOptionEl(el, index) {
  if (el) optionEls.value[index] = el
  else delete optionEls.value[index]
}

function showNativePopover() {
  const popover = popoverEl.value
  if (!popover) return
  if (typeof popover.showPopover === 'function') popover.showPopover()
}

function hideNativePopover() {
  const popover = popoverEl.value
  if (popover?.matches(':popover-open')) popover.hidePopover()
}

async function openMenu() {
  if (open.value) return
  open.value = true
  await nextTick()
  const button = buttonEl.value
  const popover = popoverEl.value
  if (!button || !popover) return

  const anchor = button.getBoundingClientRect()
  const minWidth = Math.min(Math.max(anchor.width, 180), 320)
  const gap = 6
  popoverStyle.value = {
    top: `${Math.round(anchor.bottom + gap)}px`,
    left: `${Math.round(Math.max(8, anchor.right - minWidth))}px`,
    minWidth: `${minWidth}px`,
  }
  await nextTick()

  // Native Popover API puts the listbox in the top layer, escaping the
  // boxed-list / dialog overflow clipping (AdwComboRow's popover behavior).
  showNativePopover()

  const size = popover.getBoundingClientRect()
  let top = anchor.bottom + gap
  if (top + size.height > window.innerHeight - 8) {
    top = Math.max(8, anchor.top - size.height - gap)
  }
  let left = anchor.right - size.width
  left = Math.min(Math.max(8, left), window.innerWidth - size.width - 8)
  popoverStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    minWidth: `${minWidth}px`,
  }
  await nextTick()

  const selected = props.options.findIndex((option) => option.value === props.modelValue)
  optionEls.value[selected >= 0 ? selected : 0]?.focus()
}

function closeMenu(restoreFocus = true) {
  if (!open.value) return
  open.value = false
  hideNativePopover()
  if (restoreFocus) buttonEl.value?.focus()
}

function toggle() {
  open.value ? closeMenu() : openMenu()
}

function choose(value) {
  emit('update:modelValue', value)
  closeMenu()
}

function onPopoverToggle(event) {
  // Light dismiss (click outside / Esc handled by the browser) closes it.
  if (event.newState === 'closed' && open.value) open.value = false
}

function onPopoverKeydown(event) {
  const items = optionEls.value.filter(Boolean)
  if (!items.length) return
  const current = items.indexOf(document.activeElement)
  let next = null
  if (event.key === 'ArrowDown') next = current === items.length - 1 ? 0 : current + 1
  else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = items.length - 1
  else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closeMenu()
    return
  } else if (event.key === 'Tab') {
    closeMenu(false)
    return
  }
  if (next !== null) {
    event.preventDefault()
    items[next]?.focus()
  }
}

function onDocumentPointerDown(event) {
  if (!open.value) return
  if (rootEl.value?.contains(event.target)) return
  if (popoverEl.value?.contains(event.target)) return
  closeMenu(false)
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown, true))
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  hideNativePopover()
})
</script>

<template>
  <div ref="rootEl" class="combo-anchor">
    <button
      ref="buttonEl"
      type="button"
      class="combo-row"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="toggle"
      @keydown.down.prevent="openMenu"
    >
      <span class="row-text">
        <span class="row-title">{{ title }}</span>
        <span v-if="subtitle" class="row-subtitle">{{ subtitle }}</span>
      </span>
      <span class="combo-value">
        <span>{{ currentLabel }}</span>
        <AppIcon name="down" />
      </span>
    </button>

    <div
      ref="popoverEl"
      class="combo-popover"
      popover="auto"
      role="listbox"
      :aria-label="title"
      :style="popoverStyle"
      @toggle="onPopoverToggle"
      @keydown="onPopoverKeydown"
    >
      <button
        v-for="(option, index) in options"
        :key="option.value"
        :ref="(el) => setOptionEl(el, index)"
        type="button"
        class="combo-option"
        role="option"
        :aria-selected="option.value === modelValue"
        @click="choose(option.value)"
      >
        <span>{{ option.label }}</span>
        <AppIcon v-if="option.value === modelValue" name="check" :size="14" />
      </button>
    </div>
  </div>
</template>
