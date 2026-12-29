<script setup>
defineProps({
  title: { type: String, required: true },
  buttonLabel: { type: String, default: '' },
})

defineEmits(['action'])
</script>

<template>
  <div class="banner" role="status">
    <span>{{ title }}</span>
    <button v-if="buttonLabel" type="button" class="btn" @click="$emit('action')">
      {{ buttonLabel }}
    </button>
  </div>
</template>
