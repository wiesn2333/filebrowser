<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import FileIcon from './FileIcon.vue'
import { uid } from '../utils/id.js'
import { formatBytes } from '../utils/format.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  items: { type: Array, default: () => [] },
  clearAll: { type: Boolean, default: false },
})

const emit = defineEmits([
  'update:open',
  'pause',
  'resume',
  'cancel',
  'retry',
  'remove',
  'pause-all',
  'resume-all',
  'clear-completed',
])

const { t } = useI18n()
const headingId = uid('upload-queue-heading')
const dialogRef = ref(null)

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) dialogRef.value?.show()
    else dialogRef.value?.close()
  },
  { immediate: true },
)

const canPauseAll = computed(() => props.items.some((item) => item.status === 'uploading' || item.status === 'pending'))
const canResumeAll = computed(() => !canPauseAll.value && props.items.some((item) => item.status === 'paused'))
const hasClearable = computed(() => props.items.some((item) => ['completed', 'error', 'cancelled'].includes(item.status) || (props.clearAll && ['paused', 'conflict'].includes(item.status))))

function close() {
  emit('update:open', false)
}

function statusText(item) {
  switch (item.status) {
    case 'uploading':
    case 'pending':
      return t('general.uploading')
    case 'paused':
      return t('general.paused')
    case 'completed':
      return t('prompts.completed')
    case 'cancelled':
      return t('general.cancelled')
    case 'conflict':
      return t('general.conflict')
    case 'error':
    default:
      return item.error || t('prompts.error')
  }
}

function progressWidth(item) {
  const value = Number(item.progress) || 0
  return `${Math.max(0, Math.min(100, value))}%`
}

function isActive(item) {
  return item.status === 'pending' || item.status === 'uploading' || item.status === 'paused'
}

function isFinished(item) {
  return ['completed', 'error', 'cancelled'].includes(item.status)
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" @cancel="close">
    <HeaderBar>
      <template #title>
        <span :id="headingId">{{ t('ui.uploadQueue') }}</span>
      </template>
      <template #end>
        <button
          type="button"
          class="icon-button"
          :aria-label="t('general.close')"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </template>
    </HeaderBar>

    <div class="upload-queue-body">
      <BoxedList v-if="items.length">
        <div
          v-for="item in items"
          :key="item.id"
          class="row upload-queue-row"
          :class="`upload-queue-row--${item.status}`"
        >
          <FileIcon :item="{ name: item.name, type: item.mime }" :size="24" />
          <div class="upload-queue-info">
            <div class="upload-queue-name">{{ item.name }}</div>
            <div class="upload-queue-progress" aria-hidden="true">
              <span :style="{ width: progressWidth(item) }"></span>
            </div>
            <div class="upload-queue-meta">
              <span>{{ statusText(item) }}</span>
              <span v-if="item.size > 0 && isActive(item)">
                {{ formatBytes(item.uploadedBytes) }} / {{ formatBytes(item.size) }}
              </span>
              <span v-else-if="item.size > 0">{{ formatBytes(item.size) }}</span>
            </div>
          </div>
          <div class="upload-queue-actions">
            <button
              v-if="item.status === 'uploading' || item.status === 'pending'"
              type="button"
              class="btn flat upload-queue-action"
              :aria-label="t('general.pause')"
              @click="emit('pause', item.id)"
            >
              {{ t('general.pause') }}
            </button>
            <button
              v-if="item.status === 'paused'"
              type="button"
              class="btn flat upload-queue-action"
              :aria-label="t('general.resume')"
              @click="emit('resume', item.id)"
            >
              {{ t('general.resume') }}
            </button>
            <button
              v-if="item.status === 'error' || item.status === 'cancelled'"
              type="button"
              class="btn flat upload-queue-action"
              :aria-label="t('general.retry')"
              @click="emit('retry', item.id)"
            >
              {{ t('general.retry') }}
            </button>
            <button
              v-if="item.status === 'pending' || item.status === 'uploading' || item.status === 'paused'"
              type="button"
              class="btn flat upload-queue-action"
              :aria-label="t('general.cancel')"
              @click="emit('cancel', item.id)"
            >
              {{ t('general.cancel') }}
            </button>
            <button
              v-if="isFinished(item)"
              type="button"
              class="icon-button small"
              :aria-label="t('general.close')"
              @click="emit('remove', item.id)"
            >
              <AppIcon name="window-close" :size="14" />
            </button>
          </div>
        </div>
      </BoxedList>
    </div>

    <div class="upload-queue-footer">
      <button v-if="canPauseAll" type="button" class="btn flat" @click="emit('pause-all')">
        {{ t('buttons.pauseAll') }}
      </button>
      <button v-if="canResumeAll" type="button" class="btn flat" @click="emit('resume-all')">
        {{ t('buttons.resumeAll') }}
      </button>
      <button type="button" class="btn flat" :disabled="!hasClearable" @click="emit('clear-completed')">
        {{ t('buttons.clearCompleted') }}
      </button>
    </div>
  </AdwDialog>
</template>
