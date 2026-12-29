<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import AppIcon from './AppIcon.vue'
import BoxedList from './BoxedList.vue'
import HeaderBar from './HeaderBar.vue'
import { getShortcuts } from '../data/shortcuts.js'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open'])
const { t } = useI18n()
const shortcuts = computed(() => getShortcuts(t))

const headingId = uid('shortcuts-heading')
const dialogRef = ref(null)
const scrolled = ref(false)

function onScroll(event) {
  scrolled.value = (event.target?.scrollTop || 0) > 1
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      scrolled.value = false
      dialogRef.value?.show()
    } else {
      dialogRef.value?.close()
    }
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
    <HeaderBar :class="{ 'is-scrolled': scrolled }">
      <template #title>
        <span :id="headingId">{{ t('ui.keyboardShortcuts') }}</span>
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

    <div class="shortcuts-list" @scroll.passive="onScroll">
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
              <span class="kbd-group" :aria-label="item.keys.join(` ${t('ui.keyPlus')} `)">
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
