<script setup>
import { useI18n } from 'vue-i18n'
import ViewSwitcher from './ViewSwitcher.vue'

defineProps({
  views: { type: Array, required: true },
  modelValue: { type: String, required: true },
})

defineEmits(['update:modelValue'])
const { t } = useI18n()
</script>

<template>
  <div class="view-switcher-bar">
    <ViewSwitcher
      :views="views"
      :model-value="modelValue"
      :bar="true"
      :label="t('ui.viewsBottomBar')"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </div>
</template>
