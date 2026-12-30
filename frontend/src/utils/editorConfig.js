import { reactive, watch } from 'vue'

const STORAGE_KEY = 'filebrowser:editor'

export const DEFAULT_EDITOR_CONFIG = {
  keybinding: 'ace',
  tabSize: 2,
  overscroll: 0,
  wrapEditorContent: false,
  wrapIndent: 'aligned',
  showIndentGuides: true,
  showGutter: true,
  fixedGutterWidth: true,
  showLineNumbers: true,
  relativeLineNumbers: false,
  customScrollbar: false,
  enableAutocompletion: true,
  liveAutocompletion: false,
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return { ...DEFAULT_EDITOR_CONFIG, ...parsed }
    }
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULT_EDITOR_CONFIG }
}

export const editorConfig = reactive(load())

watch(editorConfig, () => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(editorConfig)) } catch { /* ignore */ }
}, { deep: true })

export function resetEditorConfig() {
  Object.assign(editorConfig, DEFAULT_EDITOR_CONFIG)
}
