<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import InputDialog from '../../components/InputDialog.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  message: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'submit'])
const { t } = useI18n()

const dialogTitle = computed(() => props.title || t('ui.confirmPassword'))
const dialogMessage = computed(() => props.message || t('ui.confirmPasswordDefaultMessage'))

function onOpen(value) {
  if (props.busy && !value) return
  emit('update:open', value)
}

function submit(value) {
  if (props.busy) return
  emit('submit', value)
}
</script>

<template>
  <InputDialog
    :open="open"
    :title="dialogTitle"
    :label="t('general.password')"
    :message="dialogMessage"
    :error="error"
    :busy="busy"
    input-type="password"
    autocomplete="current-password"
    :trim="false"
    :confirm-label="busy ? t('ui.confirming') : t('general.confirm')"
    @update:open="onOpen"
    @submit="submit"
  />
</template>
