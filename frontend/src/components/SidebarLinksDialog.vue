<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import AdwDropdown from './AdwDropdown.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import AppIcon from './AppIcon.vue'
import SwitchRow from './SwitchRow.vue'
import SidebarIconPickerDialog from './SidebarIconPickerDialog.vue'
import DestinationPickerDialog from './DestinationPickerDialog.vue'
import { request } from '../api/client.js'
import { listShares, updateShare } from '../api/admin.js'
import { appState } from '../store/app.js'
import { showToast } from '../composables/useToasts.js'
import { uid } from '../utils/id.js'
import { resolveSidebarIcon } from '../utils/sidebarIcons.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  mode: { type: String, default: 'user' },
  share: { type: Object, default: null },
  shareHash: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'saved'])
const isShareMode = computed(() => props.mode === 'share')
const { t } = useI18n()
const headingId = uid('sidebar-links-heading')
const dialogRef = ref(null)

const draftLinks = ref([])
const saving = ref(false)
const showForm = ref(false)
const editingIndex = ref(null)
const iconPickerOpen = ref(false)
const pathPickerOpen = ref(false)
const yamlMode = ref(false)
const yamlText = ref('')
const availableShares = ref([])
const yamlInputEl = ref(null)
const draggingIndex = ref(null)
const dropTarget = ref(null)
let pointerDrag = null

const form = reactive({
  category: 'source',
  name: '',
  sourceName: '',
  target: '',
  icon: '',
  showIndexed: true,
  showDisk: false,
  usageText: 'indexed',
  rootOnly: false,
  shareHash: '',
  shareSubpath: '/',
})

const SOURCE_CATEGORIES = [
  'source',
  'source-minimal',
  'source-alt',
  'source-hybrid',
  'source-hybrid-2',
]
const SOURCE_ROOT_CATEGORIES = [
  'source-root',
  'source-alt-root',
  'source-hybrid-root',
  'source-hybrid-2-root',
]
const LINK_CATEGORIES = ['source', 'share', 'shareInfo', 'download', 'tool', 'custom', 'divider']
const SHARE_LINK_CATEGORIES = ['custom', 'divider', 'shareInfo', 'download']

const sources = computed(() => Object.keys(appState.sources || {}))
const sourceOptions = computed(() => sources.value.map((source) => ({
  value: source,
  label: appState.sources?.[source]?.name || source,
})))
const toolTargets = computed(() => [
  { value: '/tools', label: t('tools.title') },
  { value: '/tools/sizeViewer', label: t('tools.sizeAnalyzer.name') },
  { value: '/tools/duplicateFinder', label: t('tools.duplicateFinder.name') },
  { value: '/tools/advancedSearch', label: t('tools.advancedSearch.name') },
  { value: '/tools/fileWatcher', label: t('tools.fileWatcher.name') },
  { value: '/tools/activityViewer', label: t('tools.activityViewer.name') },
  { value: '/tools/iconPicker', label: t('tools.materialIconPicker.name') },
])
const usageTextOptions = computed(() => [
  { value: 'indexed', label: t('sidebar.usageTextIndexed') },
  { value: 'disk', label: t('sidebar.usageTextDisk') },
])

const defaultLinks = computed(() =>
  Object.entries(appState.sources || {}).map(([sourceName, info]) => ({
    name: info?.name || sourceName,
    category: 'source',
    target: '/',
    sourceName,
    icon: '',
  })),
)

const displayLinks = computed(() => (draftLinks.value.length ? draftLinks.value : defaultLinks.value))

const categoryOptions = computed(() => {
  const labels = {
    source: t('general.source'),
    share: t('general.share'),
    shareInfo: t('share.shareInfo'),
    download: t('general.download'),
    tool: t('general.tool'),
    custom: t('sidebar.customLink'),
    divider: t('general.divider'),
  }
  const list = isShareMode.value ? SHARE_LINK_CATEGORIES : LINK_CATEGORIES
  return list.map((value) => ({ value, label: labels[value] || value }))
})

const shareOptions = computed(() => {
  const list = availableShares.value.map((share) => ({
    value: share.hash,
    label: `${share.title || share.path || share.hash} (${share.hash.slice(0, 8)})`,
  }))
  if (form.shareHash && !list.some((item) => item.value === form.shareHash)) {
    list.push({ value: form.shareHash, label: form.shareHash })
  }
  return list
})

const isSourceCategory = computed(() => isSourceLinkCategory(form.category))
const formIconPreview = computed(() => resolveSidebarIcon(form.icon, form.category === 'tool' ? 'applications-system' : 'folder'))
const formToolTargets = computed(() => {
  const list = [...toolTargets.value]
  if (form.target && !list.some((item) => item.value === form.target)) {
    list.push({ value: form.target, label: form.target })
  }
  return list
})
const formValid = computed(() => {
  if (form.category === 'divider') return true
  if (isSourceCategory.value) return Boolean(form.sourceName)
  if (form.category === 'share') return Boolean(form.shareHash)
  if (form.category === 'shareInfo' || form.category === 'download') return true
  if (form.category === 'tool') return Boolean(form.target)
  return Boolean(form.name.trim() && form.target.trim())
})

function isSourceLinkCategory(category) {
  return SOURCE_CATEGORIES.includes(category) || SOURCE_ROOT_CATEGORIES.includes(category) || String(category || '').startsWith('source')
}

function cloneLink(link) {
  const result = {
    name: link?.name || '',
    category: link?.category || 'source',
    target: link?.target || '',
    icon: link?.icon || '',
  }
  if (link?.sourceName) result.sourceName = link.sourceName
  return result
}

function ensureDraft() {
  if (!draftLinks.value.length && defaultLinks.value.length) {
    draftLinks.value = defaultLinks.value.map((link) => ({ ...link }))
  }
}

function resetForm() {
  showForm.value = false
  editingIndex.value = null
  iconPickerOpen.value = false
  Object.assign(form, {
    category: isShareMode.value ? 'custom' : 'source',
    name: '',
    sourceName: sources.value[0] || '',
    target: isShareMode.value ? '' : '/',
    icon: '',
    showIndexed: true,
    showDisk: false,
    usageText: 'indexed',
    rootOnly: false,
    shareHash: '',
    shareSubpath: '/',
  })
}

function openAddForm() {
  ensureDraft()
  editingIndex.value = null
  Object.assign(form, {
    category: isShareMode.value ? 'custom' : (sources.value.length ? 'source' : 'custom'),
    name: '',
    sourceName: sources.value[0] || '',
    target: !isShareMode.value && sources.value.length ? '/' : '',
    icon: '',
    showIndexed: true,
    showDisk: false,
    usageText: 'indexed',
    rootOnly: false,
    shareHash: '',
    shareSubpath: '/',
  })
  showForm.value = true
}

function editLink(index) {
  if (index < 0 || index >= displayLinks.value.length) return
  ensureDraft()
  const link = draftLinks.value[index]
  if (!link) return
  editingIndex.value = index
  const rawCategory = link.category || 'source'
  const isSource = isSourceLinkCategory(rawCategory)
  const rootOnly = rawCategory.endsWith('-root')
  const baseCategory = rootOnly ? rawCategory.slice(0, -5) : rawCategory
  Object.assign(form, {
    category: isSource ? 'source' : baseCategory,
    name: link.name || '',
    sourceName: link.sourceName || (isSource ? sources.value[0] || '' : ''),
    target: isSource ? (link.target || '/') : (link.target || ''),
    icon: link.icon || '',
    showIndexed: baseCategory === 'source' || baseCategory === 'source-hybrid' || baseCategory === 'source-hybrid-2',
    showDisk: baseCategory === 'source-alt' || baseCategory === 'source-hybrid' || baseCategory === 'source-hybrid-2',
    usageText: baseCategory === 'source-hybrid-2' ? 'disk' : 'indexed',
    rootOnly: rootOnly && baseCategory !== 'source-minimal',
    shareHash: '',
    shareSubpath: '/',
  })
  if (rawCategory === 'share') {
    const match = String(link.target || '').match(/^\/public\/share\/([^/]+)(\/.*)?$/)
    if (match) {
      form.shareHash = match[1]
      form.shareSubpath = match[2] || '/'
    }
  }
  showForm.value = true
}

function onCategoryChange() {
  if (isSourceCategory.value) {
    if (!form.sourceName) form.sourceName = sources.value[0] || ''
    if (!form.target) form.target = '/'
  } else if (form.category === 'share') {
    if (!form.shareHash) form.shareHash = shareOptions.value[0]?.value || ''
    form.target = form.shareHash ? `/public/share/${form.shareHash}${form.shareSubpath === '/' ? '' : form.shareSubpath}` : ''
  } else if (form.category === 'tool') {
    form.target = toolTargets.value[0]?.value || '/tools'
  } else if (form.category === 'custom' || form.category === 'divider' || form.category === 'shareInfo' || form.category === 'download') {
    form.target = ''
  }
}

function derivedSourceCategory() {
  let category = 'source-minimal'
  if (form.showIndexed && form.showDisk) {
    category = form.usageText === 'disk' ? 'source-hybrid-2' : 'source-hybrid'
  } else if (form.showIndexed) {
    category = 'source'
  } else if (form.showDisk) {
    category = 'source-alt'
  }
  if (form.rootOnly && form.showDisk && category !== 'source-minimal') {
    return `${category}-root`
  }
  return category
}

function processCustomUrl(url) {
  const value = String(url || '').trim()
  if (/^https?:\/\//i.test(value)) return value
  return value.startsWith('/') ? value : `/${value}`
}

function normalizeSourceTarget(target) {
  let value = String(target || '').trim()
  if (!value || value === '#') return '/'
  if (!value.startsWith('/')) value = `/${value}`
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function submitForm() {
  if (!formValid.value) return
  ensureDraft()
  let link
  if (form.category === 'divider') {
    link = { name: form.name.trim(), category: 'divider', target: '#', icon: '' }
  } else if (isSourceCategory.value) {
    link = {
      name: form.name.trim() || form.sourceName,
      category: derivedSourceCategory(),
      target: normalizeSourceTarget(form.target),
      sourceName: form.sourceName,
      icon: form.icon.trim(),
    }
  } else if (form.category === 'share') {
    const sub = String(form.shareSubpath || '/').trim()
    const normalizedSub = sub && sub !== '/' ? (sub.startsWith('/') ? sub.replace(/\/+$/, '') : `/${sub.replace(/\/+$/, '')}`) : ''
    link = {
      name: form.name.trim() || shareOptions.value.find((item) => item.value === form.shareHash)?.label || t('general.share'),
      category: 'share',
      target: `/public/share/${form.shareHash}${normalizedSub}`,
      icon: form.icon.trim(),
    }
  } else if (form.category === 'shareInfo' || form.category === 'download') {
    link = {
      name: form.name.trim() || (form.category === 'shareInfo' ? t('share.shareInfo') : t('general.download')),
      category: form.category,
      target: '#',
      icon: form.icon.trim(),
    }
  } else if (form.category === 'tool') {
    link = {
      name: form.name.trim() || toolTargets.value.find((item) => item.value === form.target)?.label || t('general.tool'),
      category: 'tool',
      target: form.target,
      icon: form.icon.trim(),
    }
  } else {
    link = {
      name: form.name.trim(),
      category: 'custom',
      target: processCustomUrl(form.target),
      icon: form.icon.trim(),
    }
  }

  if (editingIndex.value !== null) {
    draftLinks.value.splice(editingIndex.value, 1, link)
  } else {
    draftLinks.value.push(link)
  }
  resetForm()
}

function deleteLink(index) {
  if (index < 0 || index >= displayLinks.value.length) return
  ensureDraft()
  draftLinks.value.splice(index, 1)
  if (showForm.value && editingIndex.value === index) resetForm()
  else if (showForm.value && editingIndex.value !== null && editingIndex.value > index) editingIndex.value -= 1
}

function moveLink(index, delta) {
  const target = index + delta
  if (index < 0 || index >= displayLinks.value.length || target < 0 || target >= displayLinks.value.length) return
  ensureDraft()
  const [entry] = draftLinks.value.splice(index, 1)
  draftLinks.value.splice(target, 0, entry)
  if (showForm.value && editingIndex.value === index) editingIndex.value = target
  else if (showForm.value && editingIndex.value === target) editingIndex.value = index
}

function restoreDefaults() {
  draftLinks.value = []
  resetForm()
}

function categoryLabel(category) {
  if (isSourceLinkCategory(category)) return t('general.source')
  if (category === 'share') return t('general.share')
  if (category === 'shareInfo') return t('share.shareInfo')
  if (category === 'download') return t('general.download')
  if (category === 'tool') return t('general.tool')
  if (category === 'custom') return t('sidebar.customLink')
  if (category === 'divider') return t('general.divider')
  return category || ''
}

function linkSecondary(link) {
  if (!link) return ''
  if (link.category === 'divider') return categoryLabel(link.category)
  const parts = [categoryLabel(link.category)]
  if (isSourceLinkCategory(link.category) && link.sourceName) parts.push(link.sourceName)
  if (link.target && link.target !== '#') parts.push(link.target)
  return parts.filter(Boolean).join(' · ')
}

function linkIcon(link) {
  if (link?.category === 'divider') return 'list'
  const fallback = link?.category === 'tool' ? 'applications-system' : (link?.category === 'share' ? 'mail-send' : (link?.category === 'shareInfo' ? 'info' : (link?.category === 'download' ? 'folder-download' : 'folder')))
  return resolveSidebarIcon(link?.icon, fallback)
}

function openIconPicker() {
  iconPickerOpen.value = true
}

function onIconSelect(iconName) {
  form.icon = iconName || ''
}

function openPathPicker() {
  if (!form.sourceName) return
  pathPickerOpen.value = true
}

function onPathSelect(path) {
  form.target = path || '/'
  pathPickerOpen.value = false
}

function resetDrag() {
  draggingIndex.value = null
  dropTarget.value = null
  pointerDrag = null
}
function cleanupPointerListeners() {
  window.removeEventListener('pointermove', onRowPointerMove)
  window.removeEventListener('pointerup', onRowPointerUp)
  window.removeEventListener('pointercancel', onRowPointerCancel)
}
function onRowPointerDown(index, event) {
  if (saving.value || showForm.value) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  const target = event.target
  if (target instanceof Element && target.closest('button, a, input, textarea, .adw-dropdown')) return
  pointerDrag = { index, startY: event.clientY, pointerId: event.pointerId, active: false }
  window.addEventListener('pointermove', onRowPointerMove)
  window.addEventListener('pointerup', onRowPointerUp)
  window.addEventListener('pointercancel', onRowPointerCancel)
}
function updateDropTarget(clientY) {
  const rows = [...document.querySelectorAll('.sidebar-links-dialog .sidebar-link-row')]
  if (!rows.length) return
  let best = null
  for (let i = 0; i < rows.length; i += 1) {
    const rect = rows[i].getBoundingClientRect()
    const dist = clientY < rect.top ? rect.top - clientY : (clientY > rect.bottom ? clientY - rect.bottom : 0)
    if (!best || dist < best.dist) best = { index: i, dist, rect }
  }
  const position = clientY < best.rect.top + best.rect.height / 2 ? 'before' : 'after'
  if (dropTarget.value?.index !== best.index || dropTarget.value?.position !== position) {
    dropTarget.value = { index: best.index, position }
  }
}
function onRowPointerMove(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return
  if (!pointerDrag.active) {
    if (Math.abs(event.clientY - pointerDrag.startY) < 4) return
    pointerDrag.active = true
    ensureDraft()
    draggingIndex.value = pointerDrag.index
    document.body.classList.add('sidebar-link-dragging')
  }
  event.preventDefault()
  updateDropTarget(event.clientY)
}
function applyDrop(source, target) {
  let to = target.index + (target.position === 'after' ? 1 : 0)
  if (source < to) to -= 1
  if (source === to || source < 0 || source >= draftLinks.value.length) return
  ensureDraft()
  if (to < 0) to = 0
  if (to > draftLinks.value.length) to = draftLinks.value.length
  const [entry] = draftLinks.value.splice(source, 1)
  draftLinks.value.splice(to, 0, entry)
  if (showForm.value && editingIndex.value !== null) {
    if (editingIndex.value === source) editingIndex.value = to
    else if (source < editingIndex.value && to >= editingIndex.value) editingIndex.value -= 1
    else if (to <= editingIndex.value && source > editingIndex.value) editingIndex.value += 1
  }
}
function finishPointerDrag(apply) {
  cleanupPointerListeners()
  const state = pointerDrag
  const target = dropTarget.value
  resetDrag()
  document.body.classList.remove('sidebar-link-dragging')
  if (apply && state?.active && target) applyDrop(state.index, target)
}
function onRowPointerUp(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return
  finishPointerDrag(true)
}
function onRowPointerCancel(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return
  finishPointerDrag(false)
}


function linksToYaml(links) {
  return links.map((link) => {
    const lines = [`- name: ${JSON.stringify(link.name || '')}`, `  category: ${JSON.stringify(link.category || 'source')}`]
    if (link.sourceName) lines.push(`  sourceName: ${JSON.stringify(link.sourceName)}`)
    if (link.target && link.target !== '#') lines.push(`  target: ${JSON.stringify(link.target)}`)
    if (link.icon) lines.push(`  icon: ${JSON.stringify(link.icon)}`)
    return lines.join('\n')
  }).join('\n')
}

function yamlToLinks(text) {
  const links = []
  let current = null
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    if (line.startsWith('- ')) {
      current = {}
      links.push(current)
      const rest = line.slice(2)
      assignYamlField(current, rest)
    } else if (current && line.includes(':')) {
      assignYamlField(current, line)
    }
  }
  return links.filter((link) => link.category).map((link) => ({
    name: String(link.name || ''),
    category: String(link.category || 'source'),
    target: String(link.target || (link.category === 'shareInfo' || link.category === 'download' || link.category === 'divider' ? '#' : '/')),
    ...(link.sourceName ? { sourceName: String(link.sourceName) } : {}),
    icon: String(link.icon || ''),
  }))
}

function assignYamlField(target, line) {
  const idx = line.indexOf(':')
  if (idx <= 0) return
  const key = line.slice(0, idx).trim()
  let value = line.slice(idx + 1).trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    try { value = key === 'name' || key === 'category' || key === 'sourceName' || key === 'target' || key === 'icon' ? JSON.parse(value.replace(/^'(.*)'$/, '"$1"')) : value } catch { value = value.slice(1, -1) }
  }
  target[key] = value
}

function openYamlMode() {
  ensureDraft()
  yamlText.value = linksToYaml(draftLinks.value.length ? draftLinks.value : defaultLinks.value)
  yamlMode.value = true
  resetForm()
}

function cancelYamlMode() {
  yamlMode.value = false
  yamlText.value = ''
}

function applyYaml() {
  try {
    const parsed = yamlToLinks(yamlText.value)
    draftLinks.value = parsed.map(cloneLink)
    yamlMode.value = false
    yamlText.value = ''
    showToast({ title: t('settings.settingsUpdated') })
  } catch (err) {
    showToast({ title: err?.message || t('sidebar.sidebarLinkDefaultsYamlInvalid') })
  }
}

function exportYaml() {
  const blob = new Blob([yamlText.value || linksToYaml(draftLinks.value.length ? draftLinks.value : defaultLinks.value)], { type: 'text/yaml' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'sidebar-links.yaml'
  document.body.appendChild(link)
  link.click()
  setTimeout(() => { URL.revokeObjectURL(url); link.remove() }, 100)
}

function handleYamlImport(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    yamlText.value = String(reader.result || '')
    applyYaml()
  }
  reader.readAsText(file)
  event.target.value = ''
}

function close() {
  if (saving.value) return
  emit('update:open', false)
}

async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const sidebarLinks = draftLinks.value.map(cloneLink)
    if (isShareMode.value) {
      const targetHash = props.share?.hash || props.shareHash || ''
      if (!targetHash) throw new Error(t('ui.missingPath'))
      await updateShare({ hash: targetHash, sidebarLinks })
      emit('saved', sidebarLinks)
    } else {
      await request('users', {
        method: 'PATCH',
        params: { username: appState.user?.username || 'self' },
        body: { which: ['sidebarLinks'], data: { sidebarLinks } },
      })
      if (appState.user) appState.user.sidebarLinks = sidebarLinks
    }
    showToast({ title: t('settings.settingsUpdated') })
    emit('update:open', false)
  } catch (err) {
    showToast({ title: err?.message || t('ui.failedToUpdateSettings') })
  } finally {
    saving.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      const sourceLinks = isShareMode.value ? props.share?.sidebarLinks : appState.user?.sidebarLinks
      const filteredLinks = Array.isArray(sourceLinks)
        ? sourceLinks.filter((link) => !(isShareMode.value && link?.category === 'custom' && link?.name === 'sourceLocation'))
        : []
      draftLinks.value = filteredLinks.map(cloneLink)
      saving.value = false
      resetDrag()
      yamlMode.value = false
      resetForm()
      if (!isShareMode.value && appState.user?.permissions?.share) {
        listShares().then((data) => {
          availableShares.value = Array.isArray(data) ? data : []
        }).catch(() => { availableShares.value = [] })
      }
      dialogRef.value?.show()
    } else {
      resetDrag()
      resetForm()
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="saving" @click="showForm ? resetForm() : close()">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ showForm ? (editingIndex !== null ? t('sidebar.editLink') : t('sidebar.addNewLink')) : t('sidebar.customizeLinks') }}</span>
      </template>
      <template #end>
        <button
          v-if="showForm"
          type="button"
          class="btn flat suggested"
          :disabled="!formValid || saving"
          @click="submitForm"
        >
          {{ editingIndex !== null ? t('general.save') : t('general.add') }}
        </button>
        <button
          v-else
          type="button"
          class="btn flat suggested"
          :disabled="saving"
          @click="save"
        >
          {{ saving ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll sidebar-links-dialog">
      <p v-if="!showForm" class="settings-muted">{{ isShareMode ? t('sidebar.customizeShareLinksDescription') : t('sidebar.customizeLinksDescription') }}</p>

      <template v-if="!showForm">
        <div class="sidebar-links-dialog-actions">
          <h3 class="settings-section-title">{{ t('sidebar.currentLinks') }}</h3>
          <div class="sidebar-links-dialog-tools">
            <button type="button" class="btn flat" :disabled="saving" @click="yamlMode ? cancelYamlMode() : openYamlMode()">
              <AppIcon name="text-x-generic" :size="14" />
              <span>{{ t('settings.editAsYaml') }}</span>
            </button>
            <button type="button" class="btn flat" :disabled="saving" @click="restoreDefaults">
              <AppIcon name="undo" :size="14" />
              <span>{{ t('general.reset') }}</span>
            </button>
          </div>
        </div>

        <template v-if="yamlMode">
          <textarea v-model="yamlText" class="entry settings-yaml-editor" rows="12" spellcheck="false" :aria-label="t('settings.editAsYaml')"></textarea>
          <div class="sidebar-links-dialog-add">
            <button type="button" class="btn flat" @click="exportYaml">{{ t('general.export') }}</button>
            <label class="btn flat">
              {{ t('general.import') }}
              <input ref="yamlInputEl" type="file" accept=".yaml,.yml,text/yaml,text/plain" style="display:none" @change="handleYamlImport" spellcheck="false" />
            </label>
            <button type="button" class="btn flat" @click="cancelYamlMode">{{ t('general.cancel') }}</button>
            <button type="button" class="btn pill suggested" @click="applyYaml">{{ t('general.save') }}</button>
          </div>
        </template>

        <BoxedList v-if="!yamlMode && displayLinks.length">
          <div
            v-for="(link, index) in displayLinks"
            :key="`${link.category}:${link.sourceName || ''}:${link.target}:${index}`"
            class="row sidebar-link-row"
            :class="{
              dragging: draggingIndex === index,
              'drop-before': dropTarget?.index === index && dropTarget.position === 'before',
              'drop-after': dropTarget?.index === index && dropTarget.position === 'after',
            }"
            @pointerdown="onRowPointerDown(index, $event)"
            @dblclick="editLink(index)"
          >
            <span class="sidebar-link-drag-handle" aria-hidden="true">
              <AppIcon name="list-drag-handle" :size="16" />
            </span>
            <span class="file-icon">
              <AppIcon :name="linkIcon(link)" :size="18" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ link.name || (link.category === 'divider' ? t('general.divider') : link.sourceName || link.target) }}</span>
              <span class="row-subtitle">{{ linkSecondary(link) }}</span>
            </span>
            <span class="row-suffix sidebar-link-row-actions">
              <button
                type="button"
                class="icon-button small"
                :aria-label="t('general.move')"
                :disabled="index === 0 || saving"
                @click="moveLink(index, -1)"
              >
                <AppIcon name="pan-up" :size="13" />
              </button>
              <button
                type="button"
                class="icon-button small"
                :aria-label="t('general.move')"
                :disabled="index === displayLinks.length - 1 || saving"
                @click="moveLink(index, 1)"
              >
                <AppIcon name="pan-down" :size="13" />
              </button>
              <button
                type="button"
                class="icon-button small"
                :aria-label="t('general.edit')"
                :disabled="saving"
                @click="editLink(index)"
              >
                <AppIcon name="document-edit" :size="14" />
              </button>
              <button
                type="button"
                class="icon-button small"
                :aria-label="t('general.delete')"
                :disabled="saving"
                @click="deleteLink(index)"
              >
                <AppIcon name="trash" :size="14" />
              </button>
            </span>
          </div>
        </BoxedList>
        <p v-else class="settings-muted">{{ t('ui.noSourcesAvailable') }}</p>

        <div v-if="!yamlMode" class="sidebar-links-dialog-add">
          <button type="button" class="btn pill suggested" :disabled="saving" @click="openAddForm">
            <AppIcon name="add" :size="14" />
            <span>{{ t('sidebar.addNewLink') }}</span>
          </button>
        </div>
      </template>

      <template v-else>
        <BoxedList>
          <div class="field-row">
            <span class="field-label">{{ t('sidebar.linkType') }}</span>
            <AdwDropdown
              v-model="form.category"
              :options="categoryOptions"
              :placeholder="t('sidebar.selectLinkType')"
              :aria-label="t('sidebar.linkType')"
              @update:model-value="onCategoryChange"
            />
          </div>

          <div v-if="isSourceCategory" class="field-row">
            <span class="field-label">{{ t('sidebar.selectSource') }}</span>
            <AdwDropdown
              v-model="form.sourceName"
              :options="sourceOptions"
              :placeholder="t('sidebar.chooseSource')"
              :aria-label="t('sidebar.selectSource')"
              @update:model-value="onCategoryChange"
            />
          </div>

          <div v-if="isSourceCategory" class="field-row">
            <span class="field-label">{{ t('general.path') }}</span>
            <div class="sidebar-path-field">
              <input v-model="form.target" class="entry" type="text" placeholder="/" :aria-label="t('general.path')" autocomplete="off" spellcheck="false" />
              <button type="button" class="btn flat" :disabled="!form.sourceName" @click="openPathPicker">
                <AppIcon name="folder" :size="14" />
                <span>{{ t('general.browse') }}</span>
              </button>
            </div>
          </div>

          <div v-if="form.category === 'share'" class="field-row">
            <span class="field-label">{{ t('sidebar.selectShare') }}</span>
            <AdwDropdown
              v-model="form.shareHash"
              :options="shareOptions"
              :placeholder="t('sidebar.chooseShare')"
              :aria-label="t('sidebar.selectShare')"
            />
          </div>
          <label v-if="form.category === 'share'" class="field-row">
            <span class="field-label">{{ t('general.path') }}</span>
            <input v-model="form.shareSubpath" class="entry" type="text" placeholder="/" :aria-label="t('general.path')" autocomplete="off" spellcheck="false" />
          </label>
          <div v-if="form.category === 'tool'" class="field-row">
            <span class="field-label">{{ t('sidebar.selectTool') }}</span>
            <AdwDropdown
              v-model="form.target"
              :options="formToolTargets"
              :placeholder="t('sidebar.chooseTool')"
              :aria-label="t('sidebar.selectTool')"
            />
          </div>

          <label v-if="form.category === 'custom'" class="field-row">
            <span class="field-label">{{ t('sidebar.linkUrl') }}</span>
            <input
              v-model="form.target"
              class="entry"
              type="text"
              :placeholder="t('sidebar.linkUrlPlaceholder')"
              :aria-label="t('sidebar.linkUrl')"
              autocomplete="off" spellcheck="false" />
          </label>

        </BoxedList>

        <BoxedList>
          <label v-if="form.category !== 'divider'" class="field-row">
            <span class="field-label">{{ t('sidebar.linkName') }}</span>
            <input v-model="form.name" class="entry" type="text" :placeholder="t('sidebar.linkNamePlaceholder')" :aria-label="t('sidebar.linkName')" autocomplete="off" spellcheck="false" />
          </label>
          <label v-else class="field-row">
            <span class="field-label">{{ t('sidebar.linkName') }}</span>
            <input v-model="form.name" class="entry" type="text" :placeholder="t('sidebar.dividerNamePlaceholder')" :aria-label="t('sidebar.linkName')" autocomplete="off" spellcheck="false" />
          </label>

          <div v-if="form.category !== 'divider'" class="field-row">
            <span class="field-label">{{ t('sidebar.linkIcon') }}</span>
            <div class="sidebar-icon-field">
              <span class="sidebar-icon-preview" aria-hidden="true">
                <AppIcon :name="formIconPreview" :size="18" />
              </span>
              <span class="sidebar-icon-name" :class="{ empty: !form.icon }">
                {{ form.icon || t('sidebar.linkIconPlaceholder') }}
              </span>
              <button type="button" class="btn flat" :disabled="saving" @click="openIconPicker">
                <AppIcon name="view-grid" :size="14" />
                <span>{{ t('sidebar.browseIcons') }}</span>
              </button>
              <button
                v-if="form.icon"
                type="button"
                class="icon-button small"
                :aria-label="t('ui.clear')"
                :disabled="saving"
                @click="form.icon = ''"
              >
                <AppIcon name="close" :size="14" />
              </button>
            </div>
          </div>
        </BoxedList>

        <template v-if="isSourceCategory">
          <h4 class="settings-section-title">{{ t('sidebar.displayStyle') }}</h4>
          <BoxedList>
            <SwitchRow
              :model-value="form.showIndexed"
              :title="t('sidebar.showIndexedUsage')"
              @update:model-value="form.showIndexed = $event"
            />
            <SwitchRow
              :model-value="form.showDisk"
              :title="t('sidebar.showDiskUsage')"
              @update:model-value="form.showDisk = $event"
            />
            <div v-if="form.showIndexed && form.showDisk" class="field-row">
              <span class="field-label">{{ t('sidebar.usageTextDisplay') }}</span>
              <AdwDropdown
                v-model="form.usageText"
                :options="usageTextOptions"
                :aria-label="t('sidebar.usageTextDisplay')"
              />
            </div>
            <SwitchRow
              v-if="form.showDisk"
              :model-value="form.rootOnly"
              :title="t('sidebar.rootFilesystemOnly')"
              @update:model-value="form.rootOnly = $event"
            />
          </BoxedList>
        </template>

      </template>
    </div>
  </AdwDialog>

  <SidebarIconPickerDialog v-model:open="iconPickerOpen" :selected="form.icon" @select="onIconSelect" />
  <DestinationPickerDialog
    v-model:open="pathPickerOpen"
    :source="form.sourceName"
    :initial-path="form.target || '/'"
    :items="[]"
    :picker-title="t('ui.folderPath')"
    :picker-confirm-label="t('general.select')"
    @submit="onPathSelect"
  />
</template>
