<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  heading: { type: String, required: true },
  body: { type: String, default: '' },
  confirmLabel: { type: String, default: '' },
  altLabel: { type: String, default: '' },
  cancelLabel: { type: String, default: '' },
  destructive: { type: Boolean, default: false },
  hideCancel: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'confirm', 'alt'])
const { t } = useI18n()
const effectiveConfirmLabel = computed(() => props.confirmLabel || t('general.ok'))
const effectiveCancelLabel = computed(() => props.cancelLabel || t('general.cancel'))

const headingId = uid('alert-heading')
const dialogRef = ref(null)
const cancelBtn = ref(null)

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      dialogRef.value?.show()
      await nextTick()
      /* HIG: focus starts on the safe action, never on an irreversible one */
      (cancelBtn.value || dialogRef.value?.el?.querySelector('.response-area .btn'))?.focus()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function cancel() {
  emit('update:open', false)
}

function confirm() {
  emit('update:open', false)
  emit('confirm')
}

function alt() {
  emit('update:open', false)
  emit('alt')
}
</script>

<template>
  <AdwDialog
    ref="dialogRef"
    :labelledby="headingId"
    variant="alert"
    @cancel="cancel"
  >
    <div class="message-area">
      <h2 :id="headingId" class="title-2">{{ heading }}</h2>
      <p v-if="body" class="body">{{ body }}</p>
      <div class="response-area">
        <button v-if="!hideCancel" ref="cancelBtn" type="button" class="btn" @click="cancel">
          {{ effectiveCancelLabel }}
        </button>
        <button v-if="altLabel" type="button" class="btn suggested" @click="alt">
          {{ altLabel }}
        </button>
        <button
          type="button"
          class="btn"
          :class="destructive ? 'destructive' : 'suggested'"
          @click="confirm"
        >
          {{ effectiveConfirmLabel }}
        </button>
      </div>
    </div>
  </AdwDialog>
</template>
