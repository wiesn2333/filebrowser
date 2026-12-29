<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import AppIcon from './AppIcon.vue'
import BoxedList from './BoxedList.vue'
import { uid } from '../utils/id.js'
import { filterSidebarIcons } from '../utils/sidebarIcons.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  selected: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'select'])
const { t } = useI18n()
const headingId = uid('sidebar-icon-picker-heading')
const dialogRef = ref(null)
const searchInput = ref(null)
const query = ref('')

const filteredIcons = computed(() => filterSidebarIcons(query.value))

function close() {
  emit('update:open', false)
}

function clearSearch() {
  query.value = ''
  searchInput.value?.focus()
}

function chooseIcon(name) {
  emit('select', name)
  emit('update:open', false)
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      query.value = ''
      dialogRef.value?.show()
      await nextTick()
      searchInput.value?.focus({ preventScroll: true })
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" surface-class="sidebar-icon-picker-surface" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('sidebar.pickIcon') }}</span>
      </template>
    </HeaderBar>

    <div class="sidebar-icon-picker-dialog">
      <p class="sidebar-icon-picker-desc">{{ t('sidebar.pickIconDescription') }}</p>

      <div class="search-field sidebar-icon-picker-search" role="search">
        <AppIcon name="search" :size="15" />
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          :placeholder="t('general.search')"
          :aria-label="t('general.search')"
          autocomplete="off"
          @keydown.esc.stop.prevent="query ? clearSearch() : close()" spellcheck="false" />
        <button
          v-if="query"
          type="button"
          class="icon-button small search-inline-button"
          :aria-label="t('ui.clearSearch')"
          @click="clearSearch"
        >
          <AppIcon name="close" :size="14" />
        </button>
      </div>

      <BoxedList>
        <div v-if="filteredIcons.length" class="sidebar-icon-grid" role="listbox" :aria-label="t('sidebar.pickIcon')">
          <button
            v-for="iconName in filteredIcons"
            :key="iconName"
            type="button"
            class="sidebar-icon-tile"
            :class="{ selected: selected === iconName }"
            role="option"
            :aria-selected="selected === iconName"
            :aria-label="iconName"
            @click="chooseIcon(iconName)"
          >
            <span class="sidebar-icon-tile-glyph"><AppIcon :name="iconName" :size="22" /></span>
            <span class="sidebar-icon-tile-name">{{ iconName }}</span>
          </button>
        </div>
        <div v-else class="sidebar-icon-picker-empty">
          <AppIcon name="system-search" :size="28" />
          <span class="row-title">{{ t('ui.noResults') }}</span>
          <span class="row-subtitle">{{ t('ui.tryDifferentSearchTerm') }}</span>
        </div>
      </BoxedList>
    </div>
  </AdwDialog>
</template>
