<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import SearchFiltersPopover from './SearchFiltersPopover.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  filters: { type: Object, default: () => ({}) },
  filtersDisabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'update:filters', 'close'])
const { t } = useI18n()

const inputEl = ref(null)
const filterButtonEl = ref(null)
const filtersOpen = ref(false)

const hasActiveFilters = computed(() => {
  const f = props.filters || {}
  return (
    (f.entryType && f.entryType !== 'all') ||
    (f.fileType && f.fileType !== 'all') ||
    Number(f.largerThan) > 0 ||
    Number(f.smallerThan) > 0 ||
    Boolean(f.olderThanDate) ||
    Boolean(f.newerThanDate) ||
    Boolean(f.useWildcard) ||
    Boolean(f.caseExact)
  )
})

function focus() {
  inputEl.value?.focus({ preventScroll: true })
  inputEl.value?.select()
}

function toggleFilters() {
  filtersOpen.value = !filtersOpen.value
}

defineExpose({ focus })
</script>

<template>
  <div class="search-bar" role="search">
    <div class="search-field">
      <AppIcon name="search" />
      <input
        ref="inputEl"
        type="search"
        :value="modelValue"
        :placeholder="t('ui.searchFilesPlaceholder')"
        :aria-label="t('ui.searchFiles')"
        autocomplete="off"
        @input="emit('update:modelValue', $event.target.value)"
        @keydown.esc.stop.prevent="emit('close')" spellcheck="false" />
      <button
        v-if="!filtersDisabled"
        ref="filterButtonEl"
        type="button"
        class="icon-button small search-inline-button search-filter-button"
        :class="{ 'has-filters': hasActiveFilters }"
        :aria-label="t('ui.filters')"
        :aria-pressed="filtersOpen"
        aria-haspopup="dialog"
        @click="toggleFilters"
      >
        <AppIcon name="view-filter" :size="14" />
      </button>
      <button
        v-if="modelValue"
        type="button"
        class="icon-button small search-inline-button"
        :aria-label="t('ui.clearSearch')"
        @click="emit('update:modelValue')"
      >
        <AppIcon name="close" :size="14" />
      </button>
    </div>

    <SearchFiltersPopover
      v-if="!filtersDisabled"
      :open="filtersOpen"
      :filters="filters"
      :anchor-el="filterButtonEl"
      @update:open="filtersOpen = $event"
      @update:filters="emit('update:filters', $event)"
    />
  </div>
</template>
