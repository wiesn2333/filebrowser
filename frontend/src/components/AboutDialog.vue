<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import AppIcon from './AppIcon.vue'
import BoxedList from './BoxedList.vue'
import HeaderBar from './HeaderBar.vue'
import { uid } from '../utils/id.js'
import { globalVars } from '../config.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open'])
const { t } = useI18n()

const headingId = uid('about-heading')
const appName = computed(() => globalVars.name || 'FileBrowser')
const appVersion = computed(() => globalVars.version ? t('ui.version', { version: globalVars.version }) : 'FileBrowser')
const dialogRef = ref(null)
const iconFailed = ref(false)
const cacheVersion = computed(() => encodeURIComponent(globalVars.version || '1'))
const iconUrl = computed(() => {
  const raw = `${globalVars.baseURL}public/static/app-icon.svg`
  const sep = raw.includes('?') ? '&' : '?'
  return iconFailed.value
    ? `${globalVars.baseURL}public/static/favicon.svg?v=${cacheVersion.value}`
    : `${raw}${sep}v=${cacheVersion.value}`
})

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) dialogRef.value?.show()
    else dialogRef.value?.close()
  },
  { immediate: true },
)

function cancel() {
  emit('update:open', false)
}
</script>

<template>
  <AdwDialog
    ref="dialogRef"
    :labelledby="headingId"
    variant="about"
    @cancel="cancel"
  >
    <HeaderBar>
      <template #title>
        <span :id="headingId">{{ appName }}</span>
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

    <div class="about-body">
      <img class="about-icon" :src="iconUrl" alt="" width="128" height="128" @error="iconFailed = true" />
      <div class="about-name">{{ appName }}</div>
      <div class="about-developer">{{ appName }}</div>
      <div class="about-version">{{ appVersion }}</div>
      <p class="about-comments">
        {{ t('ui.aboutComments') }}
      </p>

      <BoxedList class="about-links">
        <a
          class="row"
          href="https://filebrowserquantum.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="row-text"><span class="row-title">{{ t('ui.website') }}</span></span>
          <span class="row-suffix"><AppIcon name="next" /></span>
        </a>
        <a
          class="row"
          href="https://github.com/filebrowser/filebrowser/issues"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="row-text"><span class="row-title">{{ t('ui.reportIssue') }}</span></span>
          <span class="row-suffix"><AppIcon name="next" /></span>
        </a>
      </BoxedList>

      <p class="about-legal">
        {{ t('ui.copyright') }}
      </p>
    </div>
  </AdwDialog>
</template>
