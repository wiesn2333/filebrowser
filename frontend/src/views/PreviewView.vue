<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import FileIcon from '../components/FileIcon.vue'
import LoadingSpinner from '../components/LoadingSpinner.vue'
import { fetchTextContent, getItemViewUrl } from '../api/client.js'
import { fetchPublicTextContent, getPublicItemViewUrl } from '../api/publicShare.js'
import { formatBytes, formatModified, isAudioItem, isImageItem, isPdfItem, isTextItem, isVideoItem } from '../utils/format.js'

const props = defineProps({
  item: { type: Object, required: true },
  index: { type: Number, default: 0 },
  total: { type: Number, default: 1 },
  publicHash: { type: String, default: '' },
  publicPassword: { type: String, default: '' },
})

const emit = defineEmits(['prev', 'next', 'back', 'download', 'info'])

const { t } = useI18n()

const previewWrapEl = ref(null)
const textContent = ref('')
const textLoading = ref(false)
const textError = ref('')
let textAbort = null

const rawUrl = computed(() => props.publicHash ? getPublicItemViewUrl(props.item, props.publicHash) : getItemViewUrl(props.item))
const isImage = computed(() => isImageItem(props.item))
const isVideo = computed(() => isVideoItem(props.item))
const isAudio = computed(() => isAudioItem(props.item))
const isPdf = computed(() => isPdfItem(props.item))
const isText = computed(() => isTextItem(props.item))

async function loadText() {
  textAbort?.abort()
  textContent.value = ''
  textError.value = ''
  if (!isText.value) return
  textLoading.value = true
  const controller = new AbortController()
  textAbort = controller
  try {
    textContent.value = props.publicHash
      ? await fetchPublicTextContent({ hash: props.publicHash, path: props.item.path, password: props.publicPassword, signal: controller.signal })
      : await fetchTextContent(props.item.source, props.item.path, controller.signal)
  } catch (err) {
    if (err?.name !== 'AbortError') textError.value = err?.message || t('ui.couldNotLoadFileContent')
  } finally {
    if (textAbort === controller) {
      textLoading.value = false
      textAbort = null
    }
  }
}

watch(
  () => props.item?.path,
  () => {
    loadText()
    nextTick(() => {
      if (previewWrapEl.value) previewWrapEl.value.scrollTop = 0
    })
  },
  { immediate: true },
)
onBeforeUnmount(() => textAbort?.abort())
</script>

<template>
  <div ref="previewWrapEl" class="preview-wrap">
    <div class="preview-content-area">
      <template v-if="isImage">
        <img class="preview-media preview-image" :src="rawUrl" :alt="item.name" />
      </template>
      <template v-else-if="isVideo">
        <video class="preview-media" :src="rawUrl" controls autoplay playsinline>
          {{ t('ui.videoCannotPlay') }}
        </video>
      </template>
      <template v-else-if="isAudio">
        <div class="audio-preview-card">
          <span class="file-icon folder" style="width: 96px; height: 96px">
            <FileIcon :item="{ ...item, isDir: false, name: 'audio.mp3', type: 'audio/mpeg' }" :size="64" />
          </span>
          <div class="preview-name">{{ item.name }}</div>
          <audio :src="rawUrl" controls></audio>
        </div>
      </template>
      <template v-else-if="isPdf">
        <iframe class="preview-pdf" :src="rawUrl" :title="item.name"></iframe>
      </template>
      <template v-else-if="isText">
        <div class="preview-text-card">
          <div v-if="textLoading" class="preview-caption"><LoadingSpinner size="small" /> {{ t('ui.loadingContent') }}</div>
          <div v-else-if="textError" class="preview-caption">{{ textError }}</div>
          <pre v-else class="preview-text monospace">{{ textContent }}</pre>
        </div>
      </template>
      <template v-else>
        <div class="preview-canvas">
          <FileIcon :item="item" :size="128" />
          <div class="preview-name">{{ item.name }}</div>
        </div>
      </template>

      <div v-if="total > 1" class="osd-toolbar" :aria-label="t('ui.fileNavigation')" role="toolbar">
        <button type="button" class="osd-btn" :aria-label="t('ui.previousFile')" @click="emit('prev')">
          <AppIcon name="go-previous" />
        </button>
        <span class="osd-label numeric">{{ index + 1 }} / {{ total }}</span>
        <button type="button" class="osd-btn" :aria-label="t('ui.nextFile')" @click="emit('next')">
          <AppIcon name="go-next" />
        </button>
      </div>
    </div>

    <div class="preview-details">
      <div class="prefs-clamp">
        <section class="prefs-group" :aria-label="t('prompts.fileInfo')">
          <div class="prefs-group-header">
            <h2 class="heading prefs-group-title">{{ t('general.details') }}</h2>
          </div>
          <BoxedList>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('general.name') }}</span></span>
              <span class="row-subtitle">{{ item.name }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('ui.location') }}</span></span>
              <span class="row-subtitle">{{ item.path }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('general.size') }}</span></span>
              <span class="row-subtitle numeric">{{ formatBytes(item.size) }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('ui.modified') }}</span></span>
              <span class="row-subtitle">{{ formatModified(item.modified) }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('general.type') }}</span></span>
              <span class="row-subtitle">{{ item.type || t('general.unknown') }}</span>
            </div>
          </BoxedList>
        </section>

        <div class="tool-actions">
          <button type="button" class="btn" @click="emit('back')">
            <AppIcon name="go-previous" />
            {{ t('general.back') }}
          </button>
          <button type="button" class="btn suggested" @click="emit('download')">
            <AppIcon name="document-save" />
            {{ t('general.download') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
