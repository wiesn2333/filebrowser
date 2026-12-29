<script setup>
import { computed, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import ComboRow from '../components/ComboRow.vue'
import SwitchRow from '../components/SwitchRow.vue'
import SpinRow from '../components/SpinRow.vue'

const props = defineProps({
  toolId: { type: String, default: '' },
})

const emit = defineEmits(['open-tool', 'toast'])

const tools = [
  {
    id: 'sizeViewer',
    name: 'Size Analyzer',
    description: 'Find the largest files and folders in a source',
    icon: 'folder-saved-search',
  },
  {
    id: 'duplicateFinder',
    name: 'Duplicate Finder',
    description: 'Locate duplicate files and wasted space',
    icon: 'view-grid',
  },
  {
    id: 'advancedSearch',
    name: 'Advanced Search',
    description: 'Search with multiple terms, filters, and scopes',
    icon: 'system-search',
  },
  {
    id: 'fileWatcher',
    name: 'File Watcher',
    description: 'Watch a file for changes in real time',
    icon: 'utilities-terminal',
  },
  {
    id: 'activityViewer',
    name: 'Activity Viewer',
    description: 'Inspect recent file and user activity',
    icon: 'drive-harddisk',
  },
  {
    id: 'iconPicker',
    name: 'Icon Picker',
    description: 'Browse symbolic icons for sidebar links',
    icon: 'appearance',
  },
]

const currentTool = computed(() => tools.find((tool) => tool.id === props.toolId))

const targetPath = ref('Documents')
const includeFolders = ref(true)
const minSize = ref(100)
const duplicateMin = ref(1)
const watcherLines = ref(20)
const interval = ref('5')
const intervalOptions = [
  { value: '1', label: '1 second' },
  { value: '5', label: '5 seconds' },
  { value: '10', label: '10 seconds' },
  { value: '30', label: '30 seconds' },
]

function runTool() {
  emit('toast', `${currentTool.value?.name || 'Tool'} is a placeholder in this prototype`)
}
</script>

<template>
  <div class="page tool-page">
    <div class="prefs-clamp">
      <template v-if="!currentTool">
        <section class="prefs-group" aria-label="Available Tools">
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
                <span class="row-subtitle">{{ tool.description }}</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
          </BoxedList>
        </section>
      </template>

      <template v-else>

        <section class="prefs-group" aria-label="Tool Options">
          <div class="prefs-group-header">
            <h2 class="heading prefs-group-title">Options</h2>
          </div>
          <BoxedList>
            <button type="button" class="row action-row" @click="emit('toast', 'Path picker dialog would open here')">
              <span class="row-text">
                <span class="row-title">Path</span>
                <span class="row-subtitle">{{ targetPath }}</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>

            <template v-if="currentTool.id === 'sizeViewer'">
              <SpinRow
                v-model="minSize"
                :min="0"
                title="Larger Than"
                subtitle="Minimum file size in kilobytes"
              />
              <SwitchRow v-model="includeFolders" title="Include Folders" subtitle="Show folder totals in the treemap" />
            </template>

            <template v-else-if="currentTool.id === 'fileWatcher'">
              <ComboRow
                v-model="interval"
                :options="intervalOptions"
                title="Interval"
                subtitle="How often to check the file"
              />
              <SpinRow
                v-model="watcherLines"
                :min="1"
                :max="100"
                title="Lines"
                subtitle="Number of recent lines to show"
              />
            </template>

            <template v-else-if="currentTool.id === 'duplicateFinder'">
              <SwitchRow v-model="includeFolders" title="Include Subfolders" subtitle="Scan nested directories" />
              <SpinRow
                v-model="duplicateMin"
                :min="0"
                title="Minimum Size"
                subtitle="Minimum file size in kilobytes"
              />
            </template>

            <template v-else>
              <SwitchRow v-model="includeFolders" title="Include Subfolders" subtitle="Apply the tool to nested directories" />
            </template>
          </BoxedList>
          <div class="tool-actions">
            <button type="button" class="btn suggested" @click="runTool">
              {{ currentTool.id === 'fileWatcher' ? 'Start Watching' : 'Run Tool' }}
            </button>
          </div>
        </section>

        <section class="prefs-group" aria-label="Tool Results">
          <div class="prefs-group-header">
            <h2 class="heading prefs-group-title">Results</h2>
          </div>
          <BoxedList>
            <div class="row property">
              <span class="row-text"><span class="row-title">Status</span></span>
              <span class="row-subtitle">Not started</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">Items Found</span></span>
              <span class="row-subtitle numeric">0</span>
            </div>
          </BoxedList>
        </section>
      </template>
    </div>
  </div>
</template>
