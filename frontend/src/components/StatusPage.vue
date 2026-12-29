<script setup>
import AppIcon from './AppIcon.vue'

defineProps({
  icon: { type: String, default: 'tasks' },
  title: { type: String, required: true },
  description: { type: String, default: '' },
})
</script>

<template>
  <div class="status-page">
    <AppIcon :name="icon" :size="128" class="status-page-icon" />
    <h2 class="title-1">{{ title }}</h2>
    <p v-if="description" class="body">{{ description }}</p>
    <div v-if="$slots.default" class="status-page-actions">
      <slot />
    </div>
  </div>
</template>
