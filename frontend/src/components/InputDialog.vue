<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import AppIcon from './AppIcon.vue'
import BoxedList from './BoxedList.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  label: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  initialValue: { type: String, default: '' },
  confirmLabel: { type: String, default: '' },
  destructive: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  inputType: { type: String, default: 'text' },
})

const emit = defineEmits(['update:open', 'submit'])
const { t } = useI18n()
const effectiveConfirmLabel = computed(() => props.confirmLabel || t('general.ok'))
const headingId = uid('input-heading')
const dialogRef = ref(null)
const inputEl = ref(null)
const value = ref(props.initialValue)

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      value.value = props.initialValue || ''
      dialogRef.value?.show()
      await nextTick()
      inputEl.value?.focus()
      inputEl.value?.select?.()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function cancel() {
  emit('update:open', false)
}

function submit() {
  if (props.busy) return
  emit('submit', value.value.trim())
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="small" @cancel="cancel">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="cancel">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ title }}</span>
      </template>
      <template #end>
        <button
          type="button"
          class="btn flat"
          :class="destructive ? 'destructive' : 'suggested'"
          :disabled="busy"
          @click="submit"
        >
          {{ effectiveConfirmLabel }}
        </button>
      </template>
    </HeaderBar>
    <form @submit.prevent="submit">
      <BoxedList>
        <label class="field-row">
          <span v-if="label" class="field-label">{{ label }}</span>
          <input
            ref="inputEl"
            v-model="value"
            class="entry"
            :type="inputType"
            :placeholder="placeholder"
            :aria-label="label || title"
            autocomplete="off" spellcheck="false" />
        </label>
      </BoxedList>
    </form>
  </AdwDialog>
</template>
