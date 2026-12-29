<script setup>
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  views: { type: Array, required: true },
  modelValue: { type: String, required: true },
  bar: { type: Boolean, default: false },
  label: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const effectiveLabel = computed(() => props.label || t('ui.views'))

const tabEls = ref([])

function setTabEl(el, index) {
  if (el) tabEls.value[index] = el
}

function select(view) {
  emit('update:modelValue', view.id)
}

function onKeydown(event, index) {
  const last = props.views.length - 1
  let next = null
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  if (next === null) return
  event.preventDefault()
  select(props.views[next])
  nextTick(() => tabEls.value[next]?.focus())
}
</script>

<template>
  <div
    class="view-switcher"
    :class="{ 'view-switcher--bar': bar }"
    role="tablist"
    :aria-label="effectiveLabel"
  >
    <button
      v-for="(view, index) in views"
      :key="view.id"
      :ref="(el) => setTabEl(el, index)"
      type="button"
      role="tab"
      class="view-switcher-btn"
      :aria-selected="modelValue === view.id"
      :tabindex="modelValue === view.id ? 0 : -1"
      aria-controls="main-view"
      @click="select(view)"
      @keydown="onKeydown($event, index)"
    >
      <AppIcon :name="view.icon" />
      <span>{{ view.title }}</span>
    </button>
  </div>
</template>
