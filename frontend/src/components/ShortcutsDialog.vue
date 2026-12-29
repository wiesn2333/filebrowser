<script setup>
import { nextTick, ref, watch } from 'vue'
import AdwDialog from './AdwDialog.vue'
import AppIcon from './AppIcon.vue'
import BoxedList from './BoxedList.vue'
import HeaderBar from './HeaderBar.vue'
import { shortcuts } from '../data/shortcuts.js'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open'])

const headingId = uid('shortcuts-heading')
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

function cancel() {
  emit('update:open', false)
}
</script>

<template>
  <AdwDialog
    ref="dialogRef"
    :labelledby="headingId"
    variant="shortcuts"
    @cancel="cancel"
  >
    <HeaderBar>
      <template #title>
        <span :id="headingId">Keyboard Shortcuts</span>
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

    <div class="shortcuts-list">
      <div class="shortcuts-clamp">
        <section v-for="section in shortcuts" :key="section.title">
          <h2 class="shortcuts-section-title">{{ section.title }}</h2>
          <BoxedList>
            <div
              v-for="item in section.items"
              :key="item.title"
              class="shortcut-row"
            >
              <span>{{ item.title }}</span>
              <span class="kbd-group" :aria-label="item.keys.join(' plus ')">
                <template v-for="(key, index) in item.keys" :key="key">
                  <span v-if="index > 0" class="kbd-plus" aria-hidden="true">+</span>
                  <kbd>{{ key }}</kbd>
                </template>
              </span>
            </div>
          </BoxedList>
        </section>
      </div>
    </div>
  </AdwDialog>
</template>
