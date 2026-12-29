<script setup>
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  fileNames: { type: Array, default: () => [] },
  canReplace: { type: Boolean, default: true },
})

const emit = defineEmits(['update:open', 'resolve'])
const { t } = useI18n()
const headingId = uid('upload-conflict-heading')
const dialogRef = ref(null)
let settled = false

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      settled = false
      dialogRef.value?.show()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function choose(choice) {
  if (settled) return
  settled = true
  emit('update:open', false)
  emit('resolve', choice)
}

function cancel() {
  choose('cancel')
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" @cancel="cancel">
    <HeaderBar>
      <template #title>
        <span :id="headingId">{{ t('prompts.uploadConflictTitle') }}</span>
      </template>
      <template #end>
        <button
          type="button"
          class="icon-button"
          :aria-label="t('general.close')"
          @click="cancel"
        >
          <AppIcon name="close" />
        </button>
      </template>
    </HeaderBar>

    <div class="upload-conflict-body">
      <p class="upload-conflict-message">{{ t('prompts.uploadConflictMessage') }}</p>
      <p v-if="fileNames.length" class="upload-conflict-files">{{ fileNames.join(', ') }}</p>

      <BoxedList>
        <button
          type="button"
          class="row action-row upload-conflict-option"
          :disabled="!canReplace"
          @click="choose('replace')"
        >
          <span class="file-icon"><AppIcon name="document-save" :size="18" /></span>
          <span class="row-text">
            <span class="row-title">{{ t('general.replace') }}</span>
            <span class="row-subtitle">{{ t('prompts.uploadReplaceInfo') }}</span>
          </span>
        </button>
        <button type="button" class="row action-row upload-conflict-option" @click="choose('keep-both')">
          <span class="file-icon"><AppIcon name="document-new" :size="18" /></span>
          <span class="row-text">
            <span class="row-title">{{ t('prompts.uploadKeepBoth') }}</span>
            <span class="row-subtitle">{{ t('prompts.uploadKeepBothInfo') }}</span>
          </span>
        </button>
        <button type="button" class="row action-row upload-conflict-option" @click="choose('skip')">
          <span class="file-icon"><AppIcon name="go-next" :size="18" /></span>
          <span class="row-text">
            <span class="row-title">{{ t('general.skip') }}</span>
            <span class="row-subtitle">{{ t('prompts.uploadSkipInfo') }}</span>
          </span>
        </button>
      </BoxedList>
    </div>

    <div class="upload-conflict-actions">
      <button type="button" class="btn flat" @click="cancel">{{ t('general.cancel') }}</button>
    </div>
  </AdwDialog>
</template>
