<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import mammoth from 'mammoth/mammoth.browser'
import { useI18n } from 'vue-i18n'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import FileIcon from '../components/FileIcon.vue'
import LoadingSpinner from '../components/LoadingSpinner.vue'
import EpubPreview from '../components/EpubPreview.vue'
import ThreePreview from '../components/ThreePreview.vue'
import OfficePreview from '../components/OfficePreview.vue'
import MediaPlayer from '../components/MediaPlayer.vue'
import CodeEditor from '../components/CodeEditor.vue'
import AlertDialog from '../components/AlertDialog.vue'
import { fetchTextContent, getItemViewUrl, putResource } from '../api/client.js'
import { fetchPublicTextContent, getPublicItemViewUrl } from '../api/publicShare.js'
import { formatBytes, formatModified, isAudioItem, isImageItem, isPdfItem, isTextItem, isVideoItem } from '../utils/format.js'
import { renderMarkdown } from '../utils/markdown.js'
import { sanitizeHtmlPreview } from '../utils/htmlPreview.js'
import { appState } from '../store/app.js'
import { officeViewerKind } from '../utils/office.js'
import { showToast } from '../composables/useToasts.js'

const props = defineProps({
  item: { type: Object, required: true },
  index: { type: Number, default: 0 },
  total: { type: Number, default: 1 },
  publicHash: { type: String, default: '' },
  publicPassword: { type: String, default: '' },
  siblings: { type: Array, default: () => [] },
})

const emit = defineEmits(['prev', 'next', 'back', 'download', 'info'])

const { t } = useI18n()

const previewWrapEl = ref(null)
const textContent = ref('')
const textLoading = ref(false)
const textError = ref('')
const editing = ref(false)
const editContent = ref('')
const saving = ref(false)
const discardDialogOpen = ref(false)
const docxHtml = ref('')
const docxLoading = ref(false)
const docxError = ref('')
let textAbort = null
let docxAbort = null

const rawUrl = computed(() => props.publicHash ? getPublicItemViewUrl(props.item, props.publicHash) : getItemViewUrl(props.item))
const isImage = computed(() => isImageItem(props.item))
const isVideo = computed(() => isVideoItem(props.item))
const isAudio = computed(() => isAudioItem(props.item))
const isPdf = computed(() => isPdfItem(props.item))
const isText = computed(() => isTextItem(props.item))
const isMarkdown = computed(() => /\.(md|markdown)$/i.test(String(props.item?.name || '')))
const isHtml = computed(() => String(props.item?.type || '').toLowerCase() === 'text/html' || /\.(html?|xhtml)$/i.test(String(props.item?.name || '')))
const htmlPreviewSrcdoc = computed(() => {
  if (!isHtml.value) return ''
  const content = editing.value ? editContent.value : textContent.value
  return sanitizeHtmlPreview(content, { item: props.item, source: props.item?.source || '', publicHash: props.publicHash })
})
const isEpub = computed(() => String(props.item?.type || '').toLowerCase().startsWith('application/epub') || /\.epub$/i.test(String(props.item?.name || '')))
const modelExtensions = /^(glb|gltf|obj|fbx|stl|ply|dae|3mf|3ds|usdz|usd|usda|usdc|amf|vrml|wrl|vtk|vtp|pcd|xyz|vox|kmz)$/i
const isModel = computed(() => {
  const name = String(props.item?.name || '')
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  return modelExtensions.test(ext)
})
const officeKind = computed(() => officeViewerKind(props.item, props.publicHash))
const isDocx = computed(() => /\.docx$/i.test(String(props.item?.name || '')))
const mediaQueue = computed(() => props.siblings.filter((entry) => isAudioItem(entry) || isVideoItem(entry)))
const renderedMarkdown = computed(() => renderMarkdown(isMarkdown.value ? (editing.value ? editContent.value : textContent.value) : ''))
const canEdit = computed(() => {
  if (props.publicHash) return false
  if (appState.user?.permissions?.admin) return true
  const source = props.item?.source
  const scopes = Array.isArray(appState.user?.scopes) ? appState.user.scopes : []
  const scope = scopes.find((entry) => entry?.name === source || entry?.source === source)
  const perms = scope?.permissions || appState.user?.sourcePermissions?.[source]
  if (perms && typeof perms.modify === 'boolean') return perms.modify
  return true
})

function startEdit() {
  if (!isText.value || !canEdit.value) return
  appState.previewDetailsOpen = false
  editContent.value = textContent.value
  editing.value = true
}

const hasUnsavedChanges = computed(() => editing.value && editContent.value !== textContent.value)
const isJson = computed(() => /\.json$/i.test(String(props.item?.name || '')))
const markdownPreviewEl = ref(null)
const codeEditorRef = ref(null)

function formatJson() {
  try {
    const parsed = JSON.parse(editContent.value)
    editContent.value = JSON.stringify(parsed, null, 2)
    showToast({ title: t('editor.json.formatJSONSuccess') })
  } catch (err) {
    showToast({ title: t('editor.json.invalidJSON', { message: err?.message || '' }) })
  }
}

function onEditorScroll(ratio) {
  const el = markdownPreviewEl.value
  if (!el) return
  const max = Math.max(0, el.scrollHeight - el.clientHeight)
  el.scrollTop = ratio * max
}

function cancelEdit() {
  if (hasUnsavedChanges.value) {
    discardDialogOpen.value = true
    return
  }
  editing.value = false
  editContent.value = ''
}

function confirmDiscardEdit() {
  discardDialogOpen.value = false
  editing.value = false
  editContent.value = ''
}

async function saveAndExit() {
  await saveEdit()
  if (!editing.value) emit('back')
}

function markdownAction(action) {
  const editor = codeEditorRef.value
  if (!editor) return
  switch (action) {
    case 'bold': editor.wrapSelection('**', '**', t('editor.md.text')); break
    case 'italic': editor.wrapSelection('*', '*', t('editor.md.text')); break
    case 'strikethrough': editor.wrapSelection('~~', '~~', t('editor.md.text')); break
    case 'heading': editor.prefixLines(() => '# '); break
    case 'quote': editor.prefixLines(() => '> '); break
    case 'bulletList': editor.prefixLines(() => '- '); break
    case 'numberedList': editor.prefixLines((index) => `${index + 1}. `); break
    case 'inlineCode': editor.wrapSelection('`', '`', 'code'); break
    case 'codeBlock': editor.insertSnippet('\n```\n\n```\n'); break
    case 'link': editor.wrapSelection('[', '](https://)', t('editor.md.text')); break
    case 'inlineMath': editor.wrapSelection('$', '$', 'E=mc^2'); break
    case 'displayMath': editor.insertSnippet('\n$$\n\n$$\n'); break
    case 'undo': editor.undo(); break
    case 'redo': editor.redo(); break
  }
}

function onBeforeUnload(event) {
  if (!hasUnsavedChanges.value) return
  event.preventDefault()
  event.returnValue = ''
}

async function saveEdit() {
  if (!editing.value || saving.value) return
  saving.value = true
  try {
    await putResource(props.item.source, props.item.path, editContent.value)
    textContent.value = editContent.value
    props.item.size = new Blob([editContent.value]).size
    props.item.modified = new Date().toISOString()
    editing.value = false
    showToast({ title: t('general.saved') })
  } catch (err) {
    showToast({ title: err?.message || t('prompts.operationFailed') })
  } finally {
    saving.value = false
  }
}

function sanitizeDocxHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const root = doc.body.firstElementChild
  if (!root) return ''
  const blocked = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META'])
  const walk = (node) => {
    for (const child of [...node.children]) {
      if (blocked.has(child.tagName)) {
        child.remove()
        continue
      }
      for (const attr of [...child.attributes]) {
        const name = attr.name.toLowerCase()
        const value = String(attr.value || '').trim()
        if (name.startsWith('on')) child.removeAttribute(attr.name)
        else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(value)) child.removeAttribute(attr.name)
      }
      walk(child)
    }
  }
  walk(root)
  return root.innerHTML
}

async function loadDocx() {
  docxAbort?.abort()
  docxHtml.value = ''
  docxError.value = ''
  if (!isDocx.value) return
  docxLoading.value = true
  const controller = new AbortController()
  docxAbort = controller
  try {
    const res = await fetch(rawUrl.value, { signal: controller.signal, credentials: 'same-origin' })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    const arrayBuffer = await res.arrayBuffer()
    const result = await mammoth.convertToHtml({ arrayBuffer })
    docxHtml.value = sanitizeDocxHtml(result.value || '')
  } catch (err) {
    if (err?.name !== 'AbortError') docxError.value = err?.message || t('ui.couldNotLoadFileContent')
  } finally {
    if (docxAbort === controller) {
      docxLoading.value = false
      docxAbort = null
    }
  }
}

async function loadText() {
  textAbort?.abort()
  textContent.value = ''
  textError.value = ''
  if (!isText.value) return
  textLoading.value = true
  const controller = new AbortController()
  textAbort = controller
  try {
    textContent.value = props.publicHash
      ? await fetchPublicTextContent({ hash: props.publicHash, path: props.item.path, password: props.publicPassword, signal: controller.signal })
      : await fetchTextContent(props.item.source, props.item.path, controller.signal)
  } catch (err) {
    if (err?.name !== 'AbortError') textError.value = err?.message || t('ui.couldNotLoadFileContent')
  } finally {
    if (textAbort === controller) {
      textLoading.value = false
      textAbort = null
    }
  }
}

watch(
  () => props.item?.path,
  () => {
    appState.previewDetailsOpen = false
    loadText()
    loadDocx()
    nextTick(() => {
      if (previewWrapEl.value) previewWrapEl.value.scrollTop = 0
    })
  },
  { immediate: true },
)
onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  textAbort?.abort()
  docxAbort?.abort()
})
</script>

<template>
  <div ref="previewWrapEl" class="preview-wrap" :class="{ 'preview-wrap--office': Boolean(officeKind), 'preview-wrap--no-details': !officeKind && !appState.previewDetailsOpen }">
    <div class="preview-content-area">
      <template v-if="officeKind">
        <OfficePreview
          :key="`${officeKind}:${item.path}`"
          :kind="officeKind"
          :item="item"
          :public-hash="publicHash"
          :public-password="publicPassword"
          @close="emit('back')"
        />
      </template>
      <template v-else-if="isEpub">
        <EpubPreview :key="`epub:${item.path}`" :url="rawUrl" :title="item.name" />
      </template>
      <template v-else-if="isModel">
        <ThreePreview :key="`model:${item.path}`" :url="rawUrl" :name="item.name" :item="item" />
      </template>
      <template v-else-if="isImage">
        <img class="preview-media preview-image" :src="rawUrl" :alt="item.name" />
      </template>
      <template v-else-if="isVideo">
        <MediaPlayer
          :key="`video:${item.path}`"
          kind="video"
          :item="item"
          :src="rawUrl"
          :public-hash="publicHash"
          :public-password="publicPassword"
          :queue="mediaQueue"
        />
      </template>
      <template v-else-if="isAudio">
        <MediaPlayer
          :key="`audio:${item.path}`"
          kind="audio"
          :item="item"
          :src="rawUrl"
          :public-hash="publicHash"
          :public-password="publicPassword"
          :queue="mediaQueue"
        />
      </template>
      <template v-else-if="isPdf">
        <iframe class="preview-pdf" :src="rawUrl" :title="item.name"></iframe>
      </template>
      <template v-else-if="isDocx">
        <div class="docx-preview-card">
          <div v-if="docxLoading" class="preview-caption"><LoadingSpinner size="small" /> {{ t('ui.loadingContent') }}</div>
          <div v-else-if="docxError" class="preview-caption">{{ docxError }}</div>
          <div v-else class="docx-preview" v-html="docxHtml"></div>
        </div>
      </template>
      <template v-else-if="isText">
        <div class="preview-text-card" :class="{ 'is-editing': editing }">
          <div v-if="textLoading" class="preview-caption"><LoadingSpinner size="small" /> {{ t('ui.loadingContent') }}</div>
          <div v-else-if="textError" class="preview-caption">{{ textError }}</div>
          <template v-else-if="editing">
            <div class="preview-text-actions">
              <button v-if="isJson" type="button" class="btn flat" :disabled="saving" @click="formatJson">{{ t('editor.json.formatJSON') }}</button>
              <button type="button" class="btn flat" :disabled="saving" @click="cancelEdit">{{ t('general.cancel') }}</button>
              <button type="button" class="btn suggested" :disabled="saving" @click="saveEdit">
                {{ saving ? t('ui.saving') : t('general.save') }}
              </button>
            </div>
            <div v-if="isMarkdown" class="editor-md-toolbar" role="toolbar">
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.bold')" :title="t('editor.md.bold')" @click="markdownAction('bold')"><strong>B</strong></button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.italic')" :title="t('editor.md.italic')" @click="markdownAction('italic')"><em>I</em></button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.strikethrough')" :title="t('editor.md.strikethrough')" @click="markdownAction('strikethrough')"><s>S</s></button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.heading')" :title="t('editor.md.heading')" @click="markdownAction('heading')">H</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.quote')" :title="t('editor.md.quote')" @click="markdownAction('quote')">❝</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.bulletList')" :title="t('editor.md.bulletList')" @click="markdownAction('bulletList')">•</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.numberedList')" :title="t('editor.md.numberedList')" @click="markdownAction('numberedList')">1.</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.inlineCode')" :title="t('editor.md.inlineCode')" @click="markdownAction('inlineCode')">`</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.codeBlock')" :title="t('editor.md.codeBlock')" @click="markdownAction('codeBlock')">{ }</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.link')" :title="t('editor.md.link')" @click="markdownAction('link')">🔗</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.inlineMath')" :title="t('editor.md.inlineMath')" @click="markdownAction('inlineMath')">$</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.displayMath')" :title="t('editor.md.displayMath')" @click="markdownAction('displayMath')">$$</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.undo')" :title="t('editor.md.undo')" @click="markdownAction('undo')">↶</button>
              <button type="button" class="btn flat md-toolbar-btn" :aria-label="t('editor.md.redo')" :title="t('editor.md.redo')" @click="markdownAction('redo')">↷</button>
            </div>
            <div :class="{ 'preview-markdown-split': isMarkdown }">
              <CodeEditor ref="codeEditorRef" v-model="editContent" :filename="item.name" :aria-label="t('general.edit')" @scroll="onEditorScroll" />
              <div v-if="isMarkdown" ref="markdownPreviewEl" class="preview-markdown preview-markdown-pane" v-html="renderedMarkdown"></div>
            </div>
          </template>
          <div v-else-if="isMarkdown" class="preview-markdown" v-html="renderedMarkdown"></div>
          <iframe
            v-else-if="isHtml"
            class="html-preview-frame"
            :srcdoc="htmlPreviewSrcdoc"
            :title="item.name"
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
            referrerpolicy="no-referrer"
          ></iframe>
          <pre v-else class="preview-text monospace">{{ textContent }}</pre>
        </div>
      </template>
      <template v-else>
        <div class="preview-canvas">
          <FileIcon :item="item" :size="128" />
          <div class="preview-name">{{ item.name }}</div>
        </div>
      </template>

      <div v-if="total > 1" class="osd-toolbar" :aria-label="t('ui.fileNavigation')" role="toolbar">
        <button type="button" class="osd-btn" :aria-label="t('ui.previousFile')" @click="emit('prev')">
          <AppIcon name="go-previous" />
        </button>
        <span class="osd-label numeric">{{ index + 1 }} / {{ total }}</span>
        <button type="button" class="osd-btn" :aria-label="t('ui.nextFile')" @click="emit('next')">
          <AppIcon name="go-next" />
        </button>
      </div>
    </div>

    <div v-if="!officeKind && appState.previewDetailsOpen" class="preview-details">
      <div class="prefs-clamp">
        <section class="prefs-group" :aria-label="t('prompts.fileInfo')">
          <div class="prefs-group-header">
            <h2 class="heading prefs-group-title">{{ t('general.details') }}</h2>
          </div>
          <BoxedList>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('general.name') }}</span></span>
              <span class="row-subtitle">{{ item.name }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('ui.location') }}</span></span>
              <span class="row-subtitle">{{ item.path }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('general.size') }}</span></span>
              <span class="row-subtitle numeric">{{ formatBytes(item.size) }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('ui.modified') }}</span></span>
              <span class="row-subtitle">{{ formatModified(item.modified, Boolean(appState.user?.dateFormat)) }}</span>
            </div>
            <div class="row property">
              <span class="row-text"><span class="row-title">{{ t('general.type') }}</span></span>
              <span class="row-subtitle">{{ item.type || t('general.unknown') }}</span>
            </div>
          </BoxedList>
        </section>

        <div class="tool-actions">
          <button v-if="isText && canEdit && !editing && !textLoading && !textError" type="button" class="btn suggested" @click="startEdit">
            <AppIcon name="document-edit" />
            {{ t('general.edit') }}
          </button>
          <button type="button" class="btn suggested" @click="emit('download')">
            <AppIcon name="document-save" />
            {{ t('general.download') }}
          </button>
        </div>
      </div>
    </div>
  </div>

  <AlertDialog
    v-model:open="discardDialogOpen"
    :heading="t('prompts.saveBeforeExit')"
    :body="t('prompts.saveBeforeExitMessage')"
    :alt-label="t('buttons.saveAndExit')"
    :confirm-label="t('buttons.discardAndExit')"
    :cancel-label="t('general.cancel')"
    destructive
    @alt="saveAndExit"
    @confirm="confirmDiscardEdit"
  />
</template>
