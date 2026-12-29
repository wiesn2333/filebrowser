<script setup>
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { type: Number, default: 0 },
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  min: { type: Number, default: 0 },
  max: { type: Number, default: 9999 },
  step: { type: Number, default: 1 },
})

const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()

function clamp(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return props.min
  return Math.min(props.max, Math.max(props.min, n))
}

function setValue(value) {
  emit('update:modelValue', clamp(value))
}

function increase() {
  setValue(props.modelValue + props.step)
}

function decrease() {
  setValue(props.modelValue - props.step)
}
</script>

<template>
  <div class="row spin-row">
    <span class="row-text">
      <span class="row-title">{{ title }}</span>
      <span v-if="subtitle" class="row-subtitle">{{ subtitle }}</span>
    </span>
    <span class="row-suffix">
      <span class="spin-control">
        <button
          type="button"
          class="icon-button small spin-step"
          :disabled="modelValue <= min"
          :aria-label="t('ui.decreaseLabel', { title })"
          @click="decrease"
        >
          <AppIcon name="list-remove" :size="14" />
        </button>
        <input
          class="spin-value numeric"
          type="number"
          :value="modelValue"
          :min="min"
          :max="max"
          :step="step"
          :aria-label="title"
          @input="setValue($event.target.value)"
          @change="setValue($event.target.value)" spellcheck="false" />
        <button
          type="button"
          class="icon-button small spin-step"
          :disabled="modelValue >= max"
          :aria-label="t('ui.increaseLabel', { title })"
          @click="increase"
        >
          <AppIcon name="list-add" :size="14" />
        </button>
      </span>
    </span>
  </div>
</template>
