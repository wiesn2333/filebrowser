<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  sortKey: { type: String, default: 'name' },
  sortAsc: { type: Boolean, default: true },
  viewMode: { type: String, default: 'list' },
  gallerySize: { type: Number, default: 5 },
})

const emit = defineEmits(['sort', 'update:viewMode', 'update:gallerySize'])
const { t } = useI18n()

const open = ref(false)
const rootEl = ref(null)
const buttonEl = ref(null)
const menuId = uid('view-sort-menu')

const sortOptions = computed(() => [
  { label: t('ui.sortNameAsc'), key: 'name', asc: true },
  { label: t('ui.sortNameDesc'), key: 'name', asc: false },
  { label: t('files.lastModified'), key: 'modified', asc: true },
  { label: t('ui.firstModified'), key: 'modified', asc: false },
  { label: t('general.size'), key: 'size', asc: false },
  { label: t('general.type'), key: 'kind', asc: true },
])

const isListView = computed(() => props.viewMode === 'list' || props.viewMode === 'compact')

function isSortActive(option) {
  return props.sortKey === option.key && props.sortAsc === option.asc
}

function toggle() {
  open.value = !open.value
}

function close() {
  open.value = false
  nextTick(() => buttonEl.value?.focus())
}

function chooseSort(option) {
  emit('sort', { key: option.key, asc: option.asc })
  close()
}

function toggleView() {
  emit('update:viewMode', isListView.value ? 'normal' : 'list')
}

function onSizeInput(event) {
  emit('update:gallerySize', Number(event.target.value) || 5)
}

function onDocumentPointerDown(event) {
  if (!open.value) return
  if (rootEl.value && !rootEl.value.contains(event.target)) open.value = false
}

function onKeydown(event) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="rootEl" class="menu-anchor split-button">
    <button
      type="button"
      class="icon-button split-main"
      :aria-label="isListView ? t('ui.switchToGridView') : t('ui.switchToListView')"
      @click="toggleView"
    >
      <AppIcon :name="isListView ? 'view-list' : 'view-grid'" />
    </button>
    <button
      ref="buttonEl"
      type="button"
      class="icon-button split-arrow"
      :aria-label="t('ui.sortOptions')"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="toggle"
    >
      <AppIcon name="pan-down" :size="12" />
    </button>

    <div
      v-if="open"
      :id="menuId"
      class="menu-popover sort-popover"
      role="menu"
      :aria-label="t('ui.viewAndSortOptions')"
    >
      <div class="sort-popover-title">{{ t('general.size') }}</div>
      <div class="view-size-control">
        <AppIcon name="zoom-out" :size="16" />
        <input
          type="range"
          class="view-size-slider"
          min="1"
          max="9"
          step="1"
          :value="gallerySize"
          :aria-label="t('general.size')"
          @input="onSizeInput"
        />
        <AppIcon name="zoom-in" :size="16" />
      </div>

      <div class="menu-separator" role="separator" />

      <div class="sort-popover-title">{{ t('ui.sort') }}</div>
      <button
        v-for="option in sortOptions"
        :key="`${option.key}-${option.asc}`"
        type="button"
        class="menu-item sort-option"
        role="menuitemradio"
        :aria-checked="isSortActive(option)"
        @click="chooseSort(option)"
      >
        <span class="radio-indicator" :class="{ checked: isSortActive(option) }" aria-hidden="true">
          <span class="radio-dot" />
        </span>
        <span>{{ option.label }}</span>
      </button>

    </div>
  </div>
</template>
