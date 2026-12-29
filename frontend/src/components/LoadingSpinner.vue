<script setup>
defineProps({ size: { type: String, default: 'medium' } })
</script>
<template>
  <span class="spinner" :class="`spinner--${size}`" role="status" aria-label="Loading" />
</template>
