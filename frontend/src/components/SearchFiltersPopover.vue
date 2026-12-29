<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  open: { type: Boolean, default: false },
  filters: { type: Object, default: () => ({}) },
  anchorEl: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'update:filters'])
const { t } = useI18n()

const popoverEl = ref(null)
const left = ref(8)
const top = ref(52)

function defaults() {
  return {
    entryType: 'all',
    fileType: 'all',
    smallerThan: '',
    largerThan: '',
    olderThanDate: '',
    newerThanDate: '',
    useWildcard: false,
    caseExact: false,
  }
}

function update(key, value) {
  const next = { ...defaults(), ...(props.filters || {}), [key]: value }
  if (key === 'entryType' && value === 'type:folder') {
    next.fileType = 'all'
  } else if (key === 'fileType') {
    if (value === 'folder') next.entryType = 'all'
    else if (value !== 'all' && next.entryType === 'type:folder') next.entryType = 'all'
  }
  emit('update:filters', next)
}

function resetFilters() {
  emit('update:filters', defaults())
}

function position() {
  const margin = 8
  const width = Math.min(340, window.innerWidth - margin * 2)
  let nextLeft = margin
  let nextTop = 52
  const rect = props.anchorEl?.getBoundingClientRect?.()
  if (rect) {
    nextLeft = Math.min(Math.max(margin, rect.right - width), window.innerWidth - width - margin)
    nextTop = rect.bottom + 6
  }
  left.value = nextLeft
  top.value = nextTop
}

async function measureAndClamp() {
  await nextTick()
  const rect = popoverEl.value?.getBoundingClientRect()
  if (!rect) return
  const margin = 8
  if (left.value + rect.width > window.innerWidth - margin) {
    left.value = Math.max(margin, window.innerWidth - rect.width - margin)
  }
  if (top.value + rect.height > window.innerHeight - margin) {
    const anchorBottom = props.anchorEl?.getBoundingClientRect?.().bottom ?? 0
    const above = anchorBottom - rect.height - 6
    top.value = above >= margin ? above : Math.max(margin, window.innerHeight - rect.height - margin)
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    position()
    await measureAndClamp()
  },
  { immediate: true },
)

function close() {
  emit('update:open', false)
}

function onDocumentPointerDown(event) {
  if (!props.open) return
  const target = event.target
  if (popoverEl.value?.contains(target)) return
  if (props.anchorEl?.contains?.(target)) return
  close()
}

function onDocumentKeydown(event) {
  if (!props.open || event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  close()
  props.anchorEl?.focus?.()
}

function onWindowResize() {
  if (props.open) close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  document.addEventListener('keydown', onDocumentKeydown, true)
  window.addEventListener('resize', onWindowResize)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onDocumentKeydown, true)
  window.removeEventListener('resize', onWindowResize)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="popoverEl"
      class="search-filters-popover"
      role="dialog"
      :aria-label="t('ui.filters')"
      :style="{ left: `${left}px`, top: `${top}px` }"
    >
      <div class="search-filters-header">
        <span class="search-filters-title">{{ t('ui.filters') }}</span>
        <button type="button" class="btn flat" @click="resetFilters">
          {{ t('general.reset') }}
        </button>
      </div>

      <div class="search-filters-grid">
        <label class="search-filter-field">
          <span class="field-label">{{ t('general.type') }}</span>
          <select
            class="entry"
            :value="filters.entryType || 'all'"
            :aria-label="t('search.filesAndFolders')"
            @change="update('entryType', $event.target.value)"
          >
            <option value="all">{{ t('search.filesAndFolders') }}</option>
            <option value="type:file">{{ t('search.onlyFiles') }}</option>
            <option value="type:folder">{{ t('search.onlyFolders') }}</option>
          </select>
        </label>

        <label class="search-filter-field">
          <span class="field-label">{{ t('search.allFileTypes') }}</span>
          <select
            class="entry"
            :value="filters.fileType || 'all'"
            :disabled="filters.entryType === 'type:folder'"
            :aria-label="t('search.allFileTypes')"
            @change="update('fileType', $event.target.value)"
          >
            <option value="all">{{ t('search.allFileTypes') }}</option>
            <option value="image">{{ t('general.photos') }}</option>
            <option value="video">{{ t('general.videos') }}</option>
            <option value="audio">{{ t('general.audio') }}</option>
            <option value="doc">{{ t('general.documents') }}</option>
            <option value="archive">{{ t('general.archives') }}</option>
            <option value="folder">{{ t('general.folders') }}</option>
            <option value="file">{{ t('general.files') }}</option>
          </select>
        </label>

        <label class="search-filter-field">
          <span class="field-label">{{ t('search.largerThan') }}</span>
          <input
            class="entry"
            type="number"
            min="0"
            step="any"
            placeholder="MB"
            :value="filters.largerThan ?? ''"
            :aria-label="`${t('search.largerThan')} MB`"
            @input="update('largerThan', $event.target.value)" spellcheck="false" />
        </label>

        <label class="search-filter-field">
          <span class="field-label">{{ t('search.smallerThan') }}</span>
          <input
            class="entry"
            type="number"
            min="0"
            step="any"
            placeholder="MB"
            :value="filters.smallerThan ?? ''"
            :aria-label="`${t('search.smallerThan')} MB`"
            @input="update('smallerThan', $event.target.value)" spellcheck="false" />
        </label>

        <label class="search-filter-field">
          <span class="field-label">{{ t('search.olderThanDate') }}</span>
          <input
            class="entry"
            type="date"
            :value="filters.olderThanDate || ''"
            :aria-label="t('search.olderThanDate')"
            @input="update('olderThanDate', $event.target.value)" spellcheck="false" />
        </label>

        <label class="search-filter-field">
          <span class="field-label">{{ t('search.newerThanDate') }}</span>
          <input
            class="entry"
            type="date"
            :value="filters.newerThanDate || ''"
            :aria-label="t('search.newerThanDate')"
            @input="update('newerThanDate', $event.target.value)" spellcheck="false" />
        </label>
      </div>

      <div class="search-filter-toggles">
        <label class="search-filter-check">
          <input
            type="checkbox"
            :checked="Boolean(filters.useWildcard)"
            @change="update('useWildcard', $event.target.checked)" spellcheck="false" />
          <span>{{ t('search.useWildcardSearch') }}</span>
        </label>
        <label class="search-filter-check">
          <input
            type="checkbox"
            :checked="Boolean(filters.caseExact)"
            @change="update('caseExact', $event.target.checked)" spellcheck="false" />
          <span>{{ t('search.caseExact') }}</span>
        </label>
      </div>
    </div>
  </Teleport>
</template>
