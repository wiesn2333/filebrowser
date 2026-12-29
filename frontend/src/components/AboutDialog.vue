<script setup>
import { computed, nextTick, ref, watch } from 'vue'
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

const headingId = uid('about-heading')
const appName = computed(() => globalVars.name || 'FileBrowser')
const appVersion = computed(() => globalVars.version ? `Version ${globalVars.version}` : 'FileBrowser')
const dialogRef = ref(null)
const iconUrl = computed(() => globalVars.loginIcon || `${globalVars.baseURL}app-icon.svg`)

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
          aria-label="Close"
          data-tooltip="Close"
          @click="cancel"
        >
          <AppIcon name="close" />
        </button>
      </template>
    </HeaderBar>

    <div class="about-body">
      <img class="about-icon" :src="iconUrl" alt="" width="128" height="128" />
      <div class="about-name">{{ appName }}</div>
      <div class="about-developer">{{ appName }}</div>
      <div class="about-version">{{ appVersion }}</div>
      <p class="about-comments">
        A GNOME / Libadwaita style web interface for FileBrowser.
      </p>

      <BoxedList class="about-links">
        <a
          class="row"
          href="https://filebrowserquantum.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="row-text"><span class="row-title">Website</span></span>
          <span class="row-suffix"><AppIcon name="next" /></span>
        </a>
        <a
          class="row"
          href="https://github.com/filebrowser/filebrowser/issues"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="row-text"><span class="row-title">Report an Issue</span></span>
          <span class="row-suffix"><AppIcon name="next" /></span>
        </a>
      </BoxedList>

      <p class="about-legal">
        © 2026 FileBrowser contributors.
      </p>
    </div>
  </AdwDialog>
</template>
