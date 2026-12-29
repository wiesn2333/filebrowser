<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '' },
  ariaLabel: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])
const open = ref(false)
const rootEl = ref(null)
const buttonEl = ref(null)
const popoverTarget = ref(null)
const popoverStyle = ref({})

const selectedOption = computed(() => props.options.find((option) => option.value === props.modelValue))
const displayLabel = computed(() => selectedOption.value?.label || props.placeholder || '')

function updatePosition() {
  const rect = buttonEl.value?.getBoundingClientRect()
  if (!rect) return
  const gap = 4
  const spaceBelow = window.innerHeight - rect.bottom - gap
  const spaceAbove = rect.top - gap
  const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow
  const maxHeight = Math.max(120, Math.min(240, openAbove ? spaceAbove : spaceBelow))
  popoverStyle.value = {
    position: 'fixed',
    left: `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - 8))}px`,
    top: openAbove ? `${Math.max(8, rect.top - gap - maxHeight)}px` : `${rect.bottom + gap}px`,
    minWidth: `${rect.width}px`,
    maxHeight: `${maxHeight}px`,
  }
}

async function toggle() {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) {
    popoverTarget.value = buttonEl.value?.closest('dialog') || document.body
    await nextTick()
    updatePosition()
  }
}

function close(focusButton = false) {
  open.value = false
  if (focusButton) nextTick(() => buttonEl.value?.focus())
}

function choose(option) {
  emit('update:modelValue', option.value)
  close(true)
}

function onDocumentPointerDown(event) {
  if (!open.value) return
  if (rootEl.value?.contains(event.target)) return
  if (event.target instanceof Element && event.target.closest('.adw-dropdown-popover')) return
  close()
}

function onKeydown(event) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close(true)
  }
}

function onViewportChange() {
  if (open.value) close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
})
</script>

<template>
  <div ref="rootEl" class="adw-dropdown">
    <button
      ref="buttonEl"
      type="button"
      class="adw-dropdown-button"
      :class="{ open, empty: !selectedOption }"
      :disabled="disabled"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-label="ariaLabel"
      @click="toggle"
    >
      <span class="adw-dropdown-label">{{ displayLabel }}</span>
      <AppIcon name="pan-down" :size="12" />
    </button>

    <Teleport v-if="open && popoverTarget" :to="popoverTarget">
      <div class="adw-dropdown-popover" :style="popoverStyle" role="listbox" :aria-label="ariaLabel">
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          class="adw-dropdown-option"
          :class="{ selected: option.value === modelValue }"
          role="option"
          :aria-selected="option.value === modelValue"
          @click="choose(option)"
        >
          <span class="adw-dropdown-option-label">{{ option.label }}</span>
          <AppIcon v-if="option.value === modelValue" name="check" :size="14" />
        </button>
      </div>
    </Teleport>
  </div>
</template>
