<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import StatusPage from '../../components/StatusPage.vue'
import { materialSymbols } from '../../data/material-symbols.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const searchQuery = ref('')
const copiedName = ref('')
let copiedTimer = null

const filteredIcons = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return materialSymbols
  return materialSymbols.filter((icon) => icon.toLowerCase().includes(query))
})

async function writeClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  textarea.remove()
  if (!ok) throw new Error(t('tools.materialIconPicker.copyCommandFailed'))
}

async function copyIconName(iconName) {
  try {
    await writeClipboard(iconName)
    copiedName.value = iconName
    emit('toast', t('ui.copiedItem', { name: iconName }))
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedName.value = ''
      copiedTimer = null
    }, 1600)
  } catch {
    emit('toast', t('buttons.copyFailed'))
  }
}

function clearSearch() {
  searchQuery.value = ''
}
</script>

<template>
  <section class="prefs-group" :aria-label="t('tools.materialIconPicker.name')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">{{ t('tools.materialIconPicker.title') }}</h2>
      <p class="prefs-group-desc">
        {{ t('tools.materialIconPicker.searchDescription') }}
      </p>
    </div>

    <BoxedList>
      <div class="field-row">
        <span class="field-label">{{ t('tools.materialIconPicker.searchIcons') }}</span>
        <div class="icon-search-row">
          <input
            v-model="searchQuery"
            class="entry"
            type="search"
            :placeholder="t('tools.materialIconPicker.searchPlaceholder')"
            :aria-label="t('tools.materialIconPicker.searchIconNamesAria')"
            autocomplete="off" spellcheck="false" />
          <button
            v-if="searchQuery"
            type="button"
            class="icon-button small"
            :aria-label="t('ui.clearSearch')"
            @click="clearSearch"
          >
            <AppIcon name="window-close" :size="14" />
          </button>
        </div>
      </div>
      <a
        class="row action-row icon-library-link"
        href="https://fonts.google.com/icons"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span class="file-icon"><AppIcon name="system-search" :size="18" /></span>
        <span class="row-text">
          <span class="row-title">{{ t('tools.materialIconPicker.browseFullLibrary') }}</span>
          <span class="row-subtitle">{{ t('tools.materialIconPicker.openLibraryDescription') }}</span>
        </span>
        <span class="row-suffix"><AppIcon name="go-next" :size="14" /></span>
      </a>
    </BoxedList>
  </section>

  <section class="prefs-group" :aria-label="t('tools.materialIconPicker.resultsAria')">
    <div class="prefs-group-header">
      <h2 class="heading prefs-group-title">
        {{ t(filteredIcons.length === 1 ? 'tools.materialIconPicker.iconCount' : 'tools.materialIconPicker.iconsCount', { count: filteredIcons.length }) }}
      </h2>
    </div>

    <StatusPage
      v-if="filteredIcons.length === 0"
      icon="system-search"
      :title="t('tools.materialIconPicker.noIconsFound')"
      :description="t('tools.materialIconPicker.noIconsDescription')"
    />

    <div v-else class="icon-grid">
      <button
        v-for="iconName in filteredIcons"
        :key="iconName"
        type="button"
        class="icon-card"
        :class="{ copied: copiedName === iconName }"
        :aria-label="t('tools.materialIconPicker.copyIconAria', { name: iconName })"
        @click="copyIconName(iconName)"
      >
        <span class="icon-name">{{ iconName }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.icon-search-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.icon-library-link {
  text-decoration: none;
  color: inherit;
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.icon-card {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 8px 10px;
  border-radius: var(--card-radius);
  background: var(--card-bg-color);
  box-shadow: var(--card-shadow);
  color: inherit;
  text-align: center;
  transition: background-color var(--transition), box-shadow var(--transition);
}

.icon-card:hover {
  background: var(--view-hover-color);
}

.icon-card:active {
  background: var(--view-active-color);
}

.icon-card.copied {
  box-shadow: inset 0 0 0 2px var(--accent-color);
  color: var(--accent-color);
}

.icon-name {
  font-family: var(--font-mono);
  font-size: 0.8em;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
</style>
