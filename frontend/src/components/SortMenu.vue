<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  sortKey: { type: String, default: 'name' },
  sortAsc: { type: Boolean, default: true },
  viewMode: { type: String, default: 'list' },
})

const emit = defineEmits(['sort', 'columns', 'update:viewMode'])

const open = ref(false)
const rootEl = ref(null)
const buttonEl = ref(null)
const menuId = uid('view-sort-menu')

const sortOptions = [
  { label: 'A–Z', key: 'name', asc: true },
  { label: 'Z–A', key: 'name', asc: false },
  { label: 'Last Modified', key: 'modified', asc: true },
  { label: 'First Modified', key: 'modified', asc: false },
  { label: 'Size', key: 'size', asc: false },
  { label: 'Type', key: 'kind', asc: true },
]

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
  emit('update:viewMode', props.viewMode === 'list' ? 'grid' : 'list')
}

function columns() {
  emit('columns')
  close()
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
      :aria-label="viewMode === 'list' ? 'Switch to Grid View' : 'Switch to List View'"
      :data-tooltip="viewMode === 'list' ? 'Grid View' : 'List View'"
      @click="toggleView"
    >
      <AppIcon :name="viewMode === 'grid' ? 'view-grid' : 'view-list'" />
    </button>
    <button
      ref="buttonEl"
      type="button"
      class="icon-button split-arrow"
      aria-label="Sort Options"
      data-tooltip="Sort Options"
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
      aria-label="View and Sort Options"
    >
      <div class="sort-popover-title">Sort</div>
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

      <div class="menu-separator" role="separator" />
      <button type="button" class="menu-item" role="menuitem" @click="columns">
        <span>Visible Columns…</span>
      </button>
    </div>
  </div>
</template>
