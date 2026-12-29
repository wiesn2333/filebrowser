<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import AdwDialog from './AdwDialog.vue'
import AppIcon from './AppIcon.vue'
import BoxedList from './BoxedList.vue'
import HeaderBar from './HeaderBar.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open'])

const headingId = uid('about-heading')
const dialogRef = ref(null)
const iconUrl = computed(() => `${import.meta.env.BASE_URL}app-icon.svg`)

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
        <span :id="headingId">FileBrowser</span>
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
      <div class="about-name">FileBrowser</div>
      <div class="about-developer">Libadwaita Prototype</div>
      <div class="about-version">Prototype 0.1</div>
      <p class="about-comments">
        A minimal interactive prototype of the FileBrowser web interface in a GNOME / Libadwaita style.
      </p>

      <BoxedList class="about-links">
        <a
          class="row"
          href="https://developer.gnome.org/hig/"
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
        © 2026 FileBrowser contributors. Prototype for the Libadwaita redesign.
      </p>
    </div>
  </AdwDialog>
</template>
