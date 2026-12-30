<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import { ACCENTS, THEMES } from '../../composables/useTheme.js'
import { appState } from '../../store/app.js'
import { getSelf, getUserDefaults, updateSelf } from '../../api/admin.js'
import { locales } from '../../i18n/locales.js'
import { setLocale as applyUiLocale } from '../../i18n/index.js'
import { cloneDeep } from './helpers.js'
import { editorConfig, resetEditorConfig } from '../../utils/editorConfig.js'

const props = defineProps({
  theme: { type: String, default: 'system' },
  accent: { type: String, default: 'blue' },
})

const emit = defineEmits(['update:theme', 'update:accent', 'toast'])
const { t } = useI18n()

const user = ref(cloneDeep(appState.user || {}))
const enforced = ref({})
const loading = ref(false)

const themeOptions = computed(() => THEMES.map((item) => ({ value: item.id, label: t(item.label) })))
const accentOptions = computed(() => ACCENTS.map((item) => ({ ...item, label: t(item.label) })))
const keybindingOptions = computed(() => [
  { value: 'ace', label: t('editor.settings.keybinding.ace') },
  { value: 'vim', label: t('editor.settings.keybinding.vim') },
  { value: 'emacs', label: t('editor.settings.keybinding.emacs') },
  { value: 'sublime', label: t('editor.settings.keybinding.sublime') },
  { value: 'vscode', label: t('editor.settings.keybinding.vscode') },
])
const overscrollOptions = computed(() => [
  { value: '0', label: t('editor.settings.overscroll.none') },
  { value: '0.5', label: t('editor.settings.overscroll.half') },
  { value: '1', label: t('editor.settings.overscroll.full') },
])
const wrapIndentOptions = computed(() => [
  { value: 'none', label: t('editor.settings.wrapIndent.none') },
  { value: 'aligned', label: t('editor.settings.wrapIndent.aligned') },
  { value: 'extra', label: t('editor.settings.wrapIndent.extra') },
])
const tabSizeOptions = computed(() => [2, 4, 8].map((value) => ({ value: String(value), label: String(value) })))

function onEditorSelect(key, value) {
  editorConfig[key] = value
}

function onEditorOverscroll(value) {
  editorConfig.overscroll = Number(value) || 0
}

function onEditorTabSize(value) {
  editorConfig.tabSize = Number(value) || 2
}

const viewModeOptions = computed(() => [
  { value: 'list', label: t('ui.viewList') },
  { value: 'normal', label: t('ui.viewNormal') },
])
const localeOptions = Object.entries(locales).map(([value, info]) => ({
  value,
  label: info.name || value,
}))

const localizedNow = computed(() => user.value.username || t('ui.account'))
const scopeSummary = computed(() => {
  const scopes = Array.isArray(user.value.scopes) ? user.value.scopes : []
  if (!scopes.length) return t('ui.noSourceAccess')
  return scopes.map((scope) => `${scope.name}${scope.scope && scope.scope !== '/' ? `:${scope.scope}` : ''}`).join(', ')
})

function isEnforced(path) {
  const parts = String(path || '').split('.').filter(Boolean)
  let node = enforced.value
  for (const part of parts) {
    if (!node || typeof node !== 'object') return false
    node = node[part]
  }
  return node === true
}

function previewEnforced(key) {
  if (key === 'disableHideSidebar') return isEnforced('sidebar.disableHideOnPreview')
  return isEnforced(`preview.${key}`)
}

async function load() {
  loading.value = true
  try {
    const fresh = await getSelf()
    appState.user = { ...(appState.user || {}), ...fresh }
    user.value = cloneDeep(fresh)
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToLoadProfileSettings'))
  }
  try {
    const defaults = await getUserDefaults()
    enforced.value = defaults?.enforced || {}
  } catch {
    enforced.value = {}
  }
  loading.value = false
}

async function saveFields(which, data, message = t('settings.settingsUpdated')) {
  try {
    await updateSelf(which, data)
    for (const key of which) {
      user.value[key] = data[key]
      if (appState.user) appState.user[key] = data[key]
    }
    if (message) emit('toast', message)
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToUpdateSettings'))
    try {
      const fresh = await getSelf()
      appState.user = { ...(appState.user || {}), ...fresh }
      user.value = cloneDeep(fresh)
    } catch {
      // ignore refresh failure
    }
  }
}

function onThemeChange(themeId) {
  emit('update:theme', themeId)
  const darkMode = themeId === 'system' ? 'auto' : themeId === 'halloween' ? 'dark' : themeId
  saveFields(['darkMode'], { darkMode }, t('ui.themeUpdated'))
}

function onAccentChange(accentId) {
  emit('update:accent', accentId)
  saveFields(['themeColor'], { themeColor: `var(--${accentId})` }, t('ui.accentColorUpdated'))
}

function toggleField(field, value) {
  saveFields([field], { [field]: value })
}

function togglePreview(key, value) {
  const next = { ...(user.value.preview || {}), [key]: value }
  saveFields(['preview'], { preview: next })
}

function toggleFileLoading(key, value) {
  const next = { ...(user.value.fileLoading || {}), [key]: value }
  saveFields(['fileLoading'], { fileLoading: next })
}

function setFileLoadingNumber(key, value) {
  const next = { ...(user.value.fileLoading || {}), [key]: Number(value) || 0 }
  saveFields(['fileLoading'], { fileLoading: next })
}

function onTemplatesChange(event) {
  const names = String(event.target.value || '').split(/[\s,]+/).map((name) => name.trim()).filter(Boolean)
  saveFields(['newFileTemplate'], { newFileTemplate: names })
}

function setViewMode(value) {
  saveFields(['viewMode'], { viewMode: value }, '')
}

function setLocale(value) {
  saveFields(['locale'], { locale: value }, t('ui.languageUpdated')).then(() => {
    applyUiLocale(value).catch(() => {})
  })
}

function previewValue(key) {
  if (key === 'motionVideoPreview') return Boolean(user.value.preview?.[key])
  return user.value.preview?.[key] !== false
}

function onDisablePreviewExtChange(event) {
  saveFields(['disablePreviewExt'], { disablePreviewExt: String(event.target.value || '').trim() })
}

function fileLoadingNumber(key, fallback = 0) {
  const value = user.value.fileLoading?.[key]
  return Number.isFinite(Number(value)) ? Number(value) : fallback
}

onMounted(load)
</script>

<template>
  <div class="prefs-page" id="main-view" role="tabpanel" :aria-label="t('ui.appearanceAndBehavior')">
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="appearance-title">
        <div class="prefs-group-header">
          <h2 id="appearance-title" class="heading prefs-group-title">{{ t('ui.appearanceAndBehavior') }}</h2>
        </div>
        <BoxedList>
          <ComboRow
            :model-value="props.theme"
            :options="themeOptions"
            :title="t('ui.style')"
            @update:model-value="onThemeChange"
          />
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.accentColor') }}</span>
            </span>
            <span class="row-suffix">
              <span class="accent-picker" role="radiogroup" :aria-label="t('ui.accentColor')">
                <label
                  v-for="item in accentOptions"
                  :key="item.id"
                  class="accent-swatch"
                  :style="{ '--swatch-color': item.color }"
                >
                  <input
                    type="radio"
                    name="accent-color"
                    :value="item.id"
                    :checked="props.accent === item.id"
                    :aria-label="t('ui.accentColorLabel', { color: item.label })"
                    @change="onAccentChange(item.id)" spellcheck="false" />
                </label>
              </span>
            </span>
          </div>
          <ComboRow
            :model-value="user.viewMode || 'normal'"
            :options="viewModeOptions"
            :title="t('ui.defaultView')"
            @update:model-value="onViewModeChange"
          />
          <ComboRow
            :model-value="user.locale || 'en'"
            :options="localeOptions"
            :title="t('general.language')"
            @update:model-value="onLocaleChange"
          />
        </BoxedList>
      </section>
      <section class="prefs-group" aria-labelledby="profile-listing-title">
        <div class="prefs-group-header">
          <h2 id="profile-listing-title" class="heading prefs-group-title">{{ t('ui.fileListing') }}</h2>
        </div>
        <BoxedList>
          <SwitchRow
            :model-value="Boolean(user.showHidden)"
            :title="t('profileSettings.showHiddenFiles')"
            @update:model-value="toggleField('showHidden', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.singleClick)"
            :title="t('profileSettings.singleClick')"
            @update:model-value="toggleField('singleClick', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.quickDownload)"
            :title="t('profileSettings.showQuickDownload')"
            @update:model-value="toggleField('quickDownload', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.deleteWithoutConfirming)"
            :title="t('profileSettings.deleteWithoutConfirming')"
            @update:model-value="toggleField('deleteWithoutConfirming', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.deleteAfterArchive)"
            :title="t('profileSettings.deleteAfterArchive')"
            @update:model-value="toggleField('deleteAfterArchive', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.showCopyPath)"
            :title="t('profileSettings.showCopyPath')"
            @update:model-value="toggleField('showCopyPath', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.showTypeColumn)"
            :title="t('profileSettings.showTypeColumn')"
            @update:model-value="toggleField('showTypeColumn', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.showCreationDateColumn)"
            :title="t('profileSettings.showCreationDateColumn')"
            @update:model-value="toggleField('showCreationDateColumn', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.dateFormat)"
            :title="t('profileSettings.setDateFormat')"
            @update:model-value="toggleField('dateFormat', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.hideFileExt)"
            :title="t('profileSettings.hideFileExt')"
            @update:model-value="toggleField('hideFileExt', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.hideFilesInTree)"
            :title="t('profileSettings.hideFilesInTree')"
            @update:model-value="toggleField('hideFilesInTree', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.disableSearchOptions)"
            :title="t('profileSettings.disableSearchOptions')"
            @update:model-value="toggleField('disableSearchOptions', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.showSelectMultiple)"
            :title="t('profileSettings.showSelectMultiple')"
            @update:model-value="toggleField('showSelectMultiple', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.promptRightCloseButton)"
            :title="t('profileSettings.promptRightCloseButton')"
            @update:model-value="toggleField('promptRightCloseButton', $event)"
          />
          <label class="field-row">
            <span class="field-label">{{ t('prompts.newFileTemplate') }}</span>
            <input
              class="entry"
              type="text"
              :value="(user.newFileTemplate || []).join(', ')"
              :placeholder="t('prompts.newFileTemplatePlaceholder')"
              :aria-label="t('prompts.newFileTemplate')"
              autocomplete="off"
              @change="onTemplatesChange" spellcheck="false" />
          </label>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="profile-preview-title">
        <div class="prefs-group-header">
          <h2 id="profile-preview-title" class="heading prefs-group-title">{{ t('ui.previews') }}</h2>
        </div>
        <BoxedList>
          <SwitchRow
            :model-value="previewValue('image')"
            :title="t('ui.imageThumbnails')"
            @update:model-value="togglePreview('image', $event)"
          />
          <SwitchRow
            :model-value="previewValue('autoplayMedia')"
            :title="t('profileSettings.autoplayMedia')"
            :subtitle="t('profileSettings.autoplayMediaDescription')"
            @update:model-value="togglePreview('autoplayMedia', $event)"
          />
          <SwitchRow
            :model-value="previewValue('popup')"
            :title="t('profileSettings.popupPreview')"
            :subtitle="t('profileSettings.popupPreviewDescription')"
            @update:model-value="togglePreview('popup', $event)"
          />
          <SwitchRow
            :model-value="previewValue('motionVideoPreview')"
            :title="t('profileSettings.previewMotion')"
            :subtitle="t('profileSettings.previewMotionVideosDescription')"
            @update:model-value="togglePreview('motionVideoPreview', $event)"
          />
          <SwitchRow
            :model-value="previewValue('video')"
            :title="t('ui.videoThumbnails')"
            @update:model-value="togglePreview('video', $event)"
          />
          <SwitchRow
            :model-value="previewValue('audio')"
            :title="t('ui.audioPreviews')"
            @update:model-value="togglePreview('audio', $event)"
          />
          <SwitchRow
            :model-value="previewValue('office')"
            :title="t('ui.officePreviews')"
            @update:model-value="togglePreview('office', $event)"
          />
          <SwitchRow
            :model-value="Boolean(user.debugOffice)"
            :title="t('profileSettings.debugOfficeEditor')"
            :subtitle="t('profileSettings.debugOfficeEditorDescription')"
            @update:model-value="toggleField('debugOffice', $event)"
          />
          <SwitchRow
            :model-value="previewValue('folder')"
            :title="t('ui.folderPreviews')"
            @update:model-value="togglePreview('folder', $event)"
          />
          <SwitchRow
            :model-value="previewValue('models')"
            :title="t('ui.modelPreviews')"
            @update:model-value="togglePreview('models', $event)"
          />
          <label class="field-row">
            <span class="field-label">{{ t('profileSettings.disableThumbnailPreviews') }}</span>
            <input
              class="entry"
              type="text"
              :value="user.disablePreviewExt || ''"
              :aria-label="t('profileSettings.disableThumbnailPreviews')"
              placeholder=".txt .html"
              autocomplete="off"
              @change="onDisablePreviewExtChange" spellcheck="false" />
          </label>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="profile-editor-title">
        <div class="prefs-group-header">
          <h2 id="profile-editor-title" class="heading prefs-group-title">{{ t('editor.settings.title') }}</h2>
          <button type="button" class="btn flat" @click="resetEditorConfig">{{ t('general.reset', { suffix: '' }) }}</button>
        </div>
        <BoxedList>
          <ComboRow
            :model-value="editorConfig.keybinding"
            :options="keybindingOptions"
            :title="t('editor.settings.keybinding.label')"
            :subtitle="t('editor.settings.keybinding.description')"
            @update:model-value="onEditorSelect('keybinding', $event)"
          />
          <ComboRow
            :model-value="String(editorConfig.tabSize)"
            :options="tabSizeOptions"
            :title="t('editor.settings.tabSize.label')"
            :subtitle="t('editor.settings.tabSize.description')"
            @update:model-value="onEditorTabSize"
          />
          <ComboRow
            :model-value="String(editorConfig.overscroll)"
            :options="overscrollOptions"
            :title="t('editor.settings.overscroll.label')"
            :subtitle="t('editor.settings.overscroll.description')"
            @update:model-value="onEditorOverscroll"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.wrapEditorContent)"
            :title="t('editor.settings.wrapContent')"
            :subtitle="t('editor.settings.wrapContentDescription')"
            @update:model-value="editorConfig.wrapEditorContent = $event"
          />
          <ComboRow
            :model-value="editorConfig.wrapIndent"
            :options="wrapIndentOptions"
            :title="t('editor.settings.wrapIndent.label')"
            @update:model-value="onEditorSelect('wrapIndent', $event)"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.showGutter)"
            :title="t('editor.settings.showGutter')"
            :subtitle="t('editor.settings.showGutterDescription')"
            @update:model-value="editorConfig.showGutter = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.showLineNumbers)"
            :title="t('editor.settings.showLineNumbers')"
            :subtitle="t('editor.settings.showLineNumbersDescription')"
            @update:model-value="editorConfig.showLineNumbers = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.relativeLineNumbers)"
            :title="t('editor.settings.relativeLineNumbers')"
            :subtitle="t('editor.settings.relativeLineNumbersDescription')"
            @update:model-value="editorConfig.relativeLineNumbers = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.showIndentGuides)"
            :title="t('editor.settings.showIndentGuides')"
            :subtitle="t('editor.settings.showIndentGuidesDescription')"
            @update:model-value="editorConfig.showIndentGuides = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.fixedGutterWidth)"
            :title="t('editor.settings.fixedGutterWidth')"
            :subtitle="t('editor.settings.fixedGutterWidthDescription')"
            @update:model-value="editorConfig.fixedGutterWidth = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.customScrollbar)"
            :title="t('editor.settings.customScrollbar')"
            :subtitle="t('editor.settings.customScrollbarDescription')"
            @update:model-value="editorConfig.customScrollbar = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.enableAutocompletion)"
            :title="t('editor.settings.autocompletion')"
            :subtitle="t('editor.settings.autocompletionDescription')"
            @update:model-value="editorConfig.enableAutocompletion = $event"
          />
          <SwitchRow
            :model-value="Boolean(editorConfig.liveAutocompletion)"
            :title="t('editor.settings.liveAutocompletion')"
            :subtitle="t('editor.settings.liveAutocompletionDescription')"
            @update:model-value="editorConfig.liveAutocompletion = $event"
          />
        </BoxedList>
      </section>

    </div>
  </div>
</template>
