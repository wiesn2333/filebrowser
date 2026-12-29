<script setup>
import { computed, onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import SizeAnalyzer from './tools/SizeAnalyzer.vue'
import DuplicateFinder from './tools/DuplicateFinder.vue'
import AdvancedSearch from './tools/AdvancedSearch.vue'
import FileWatcher from './tools/FileWatcher.vue'
import ActivityViewer from './tools/ActivityViewer.vue'
import MaterialIconPicker from './tools/MaterialIconPicker.vue'
import { appState } from '../store/app.js'

const props = defineProps({
  toolId: { type: String, default: '' },
})

const emit = defineEmits(['open-tool', 'toast'])
const { t } = useI18n()

const tools = computed(() => [
  {
    id: 'sizeViewer',
    name: t('tools.sizeAnalyzer.name'),
    description: t('tools.sizeAnalyzer.description'),
    icon: 'folder-saved-search',
  },
  {
    id: 'duplicateFinder',
    name: t('tools.duplicateFinder.name'),
    description: t('tools.duplicateFinder.description'),
    icon: 'view-grid',
  },
  {
    id: 'advancedSearch',
    name: t('tools.advancedSearch.name'),
    description: t('tools.advancedSearch.description'),
    icon: 'system-search',
  },
  {
    id: 'fileWatcher',
    name: t('tools.fileWatcher.name'),
    description: t('tools.fileWatcher.description'),
    icon: 'utilities-terminal',
  },
  {
    id: 'activityViewer',
    name: t('tools.activityViewer.name'),
    description: t('tools.activityViewer.description'),
    icon: 'drive-harddisk',
  },
  {
    id: 'iconPicker',
    name: t('tools.materialIconPicker.name'),
    description: t('tools.materialIconPicker.description'),
    icon: 'appearance',
  },
])

const toolComponents = {
  sizeViewer: SizeAnalyzer,
  duplicateFinder: DuplicateFinder,
  advancedSearch: AdvancedSearch,
  fileWatcher: FileWatcher,
  activityViewer: ActivityViewer,
  iconPicker: MaterialIconPicker,
}

const currentTool = computed(() => tools.value.find((tool) => tool.id === props.toolId))
const currentComponent = computed(() => (currentTool.value ? toolComponents[currentTool.value.id] : null))

function handleToast(message) {
  emit('toast', message)
}

function clearTimers() {
  // Child tools manage their own connections/timers on unmount.
}

watch(
  () => props.toolId,
  () => {
    clearTimers()
  },
)

onBeforeUnmount(() => {
  clearTimers()
})
</script>

<template>
  <div class="page tool-page">
    <div class="prefs-clamp">
      <template v-if="!currentTool">
        <section class="prefs-group" :aria-label="t('ui.availableTools')">
          <BoxedList>
            <button
              v-for="tool in tools"
              :key="tool.id"
              type="button"
              class="row action-row"
              @click="emit('open-tool', tool.id)"
            >
              <span class="file-icon">
                <AppIcon :name="tool.icon" :size="18" />
              </span>
              <span class="row-text">
                <span class="row-title">{{ tool.name }}</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
          </BoxedList>
        </section>
      </template>

      <component
        :is="currentComponent"
        v-else-if="currentComponent"
        :key="currentTool.id"
        @toast="handleToast"
      />
    </div>
  </div>
</template>

<style scoped>
.tool-page .prefs-clamp {
  max-width: 860px;
}
</style>
