<script setup>
import ViewSwitcher from './ViewSwitcher.vue'

defineProps({
  views: { type: Array, required: true },
  modelValue: { type: String, required: true },
})

defineEmits(['update:modelValue'])
</script>

<template>
  <div class="view-switcher-bar">
    <ViewSwitcher
      :views="views"
      :model-value="modelValue"
      :bar="true"
      label="Views (bottom bar)"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </div>
</template>
