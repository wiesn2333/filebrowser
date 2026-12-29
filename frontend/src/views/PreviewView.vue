<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import FileIcon from '../components/FileIcon.vue'
import LoadingSpinner from '../components/LoadingSpinner.vue'
import { fetchTextContent, getInlineUrl } from '../api/client.js'
import { formatBytes, formatModified, isAudioItem, isImageItem, isPdfItem, isTextItem, isVideoItem } from '../utils/format.js'

const props = defineProps({
  item: { type: Object, required: true },
  index: { type: Number, default: 0 },
  total: { type: Number, default: 1 },
})

const emit = defineEmits(['prev', 'next', 'back', 'download', 'info'])

const textContent = ref('')
const textLoading = ref(false)
const textError = ref('')
let textAbort = null

const rawUrl = computed(() => getInlineUrl(props.item.source, props.item.path))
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
    textContent.value = await fetchTextContent(props.item.source, props.item.path, controller.signal)
  } catch (err) {
    if (err?.name !== 'AbortError') textError.value = err?.message || 'Could not load file content'
  } finally {
    if (textAbort === controller) {
      textLoading.value = false
      textAbort = null
    }
  }
}

watch(() => props.item?.path, loadText, { immediate: true })
onBeforeUnmount(() => textAbort?.abort())
</script>

<template>
  <div class="preview-wrap">
    <div class="preview-content-area">
      <template v-if="isImage">
        <img class="preview-media preview-image" :src="rawUrl" :alt="item.name" />
      </template>
      <template v-else-if="isVideo">
        <video class="preview-media" :src="rawUrl" controls autoplay playsinline>
          Your browser cannot play this video.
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
          <div v-if="textLoading" class="preview-caption"><LoadingSpinner size="small" /> Loading content…</div>
          <div v-else-if="textError" class="preview-caption">{{ textError }}</div>
          <pre v-else class="preview-text monospace">{{ textContent }}</pre>
        </div>
      </template>
      <template v-else>
        <div class="preview-canvas">
          <FileIcon :item="item" :size="128" />
          <div class="preview-name">{{ item.name }}</div>
          <div class="preview-caption">No inline preview is available for this file type.</div>
        </div>
      </template>

      <div v-if="total > 1" class="osd-toolbar" role="toolbar" aria-label="File Navigation">
        <button type="button" class="osd-btn" aria-label="Previous File" data-tooltip="Previous File" @click="emit('prev')">
          <AppIcon name="go-previous" />
        </button>
        <span class="osd-label numeric">{{ index + 1 }} / {{ total }}</span>
        <button type="button" class="osd-btn" aria-label="Next File" data-tooltip="Next File" @click="emit('next')">
          <AppIcon name="go-next" />
        </button>
      </div>
    </div>

    <div class="preview-details">
      <div class="prefs-clamp">
        <section class="prefs-group" aria-label="File Information">
          <div class="prefs-group-header">
            <h2 class="heading prefs-group-title">Details</h2>
          </div>
          <BoxedList>
            <div class="row property">
              <span class="row-text"><span class="row-title">Name</span></span>
              <span class="row-subtitle">{{ item.name }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">Location</span></span>
              <span class="row-subtitle">{{ item.path }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">Size</span></span>
              <span class="row-subtitle numeric">{{ formatBytes(item.size) }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">Modified</span></span>
              <span class="row-subtitle">{{ formatModified(item.modified) }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">Type</span></span>
              <span class="row-subtitle">{{ item.type || 'Unknown' }}</span>
            </div>
          </BoxedList>
        </section>

        <div class="tool-actions">
          <button type="button" class="btn" @click="emit('back')">
            <AppIcon name="go-previous" />
            Back
          </button>
          <button type="button" class="btn suggested" @click="emit('download')">
            <AppIcon name="document-save" />
            Download
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
