<script setup>
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { type: [Boolean, Array], default: false },
  value: { type: [String, Number, Boolean], default: null },
  label: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  row: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const checked = computed(() => {
  if (Array.isArray(props.modelValue)) return props.modelValue.includes(props.value)
  return Boolean(props.modelValue)
})

function toggle() {
  if (props.disabled) return
  if (Array.isArray(props.modelValue)) {
    const next = checked.value
      ? props.modelValue.filter((entry) => entry !== props.value)
      : [...props.modelValue, props.value]
    emit('update:modelValue', next)
    return
  }
  emit('update:modelValue', !checked.value)
}
</script>

<template>
  <button
    type="button"
    class="check-button"
    :class="{ 'check-row': row, checked }"
    role="checkbox"
    :aria-checked="checked"
    :disabled="disabled"
    @click.stop="toggle"
  >
    <span class="check-indicator" aria-hidden="true">
      <AppIcon v-if="checked" name="check" :size="12" />
    </span>
    <slot>
      <span v-if="label" class="check-label">{{ label }}</span>
    </slot>
  </button>
</template>
