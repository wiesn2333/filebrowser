<script setup>
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue', 'close', 'filter'])

const inputEl = ref(null)

function focus() {
  inputEl.value?.focus({ preventScroll: true })
  inputEl.value?.select()
}

defineExpose({ focus })
</script>

<template>
  <div class="search-bar" role="search">
    <div class="search-field">
      <AppIcon name="search" />
      <input
        ref="inputEl"
        type="search"
        :value="modelValue"
        placeholder="Search current folder"
        aria-label="Search current folder"
        autocomplete="off"
        @input="emit('update:modelValue', $event.target.value)"
        @keydown.esc.stop.prevent="emit('close')"
      />
      <button
        v-if="modelValue"
        type="button"
        class="icon-button small search-inline-button"
        aria-label="Clear search"
        data-tooltip="Clear"
        @click="emit('update:modelValue')"
      >
        <AppIcon name="close" :size="14" />
      </button>
      <button
        type="button"
        class="icon-button small search-inline-button"
        aria-label="Search Filters"
        data-tooltip="Search Filters"
        @click="emit('filter')"
      >
        <AppIcon name="view-filter" :size="15" />
      </button>
    </div>
  </div>
</template>
