<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CheckButton from '../../components/CheckButton.vue'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import AdwDropdown from '../../components/AdwDropdown.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import { createShare, updateShare, updateSharePath } from '../../api/admin.js'
import { appState } from '../../store/app.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  share: { type: Object, default: null },
  sources: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const headingId = uid('share-edit-heading')
const dialogRef = ref(null)
const { t } = useI18n()

const form = reactive({
  source: '',
  path: '/',
  title: '',
  description: '',
  password: '',
  clearPassword: false,
  expires: '',
  unit: 'hours',
  shareType: 'normal',
  allowModify: false,
  allowCreate: false,
  allowDelete: false,
  disableDownload: false,
  disableAnonymous: false,
  downloadsLimit: 0,
  maxBandwidth: 0,
  customHash: '',
})

const saving = ref(false)
const error = ref('')
const scrolled = ref(false)

function onScroll(event) {
  scrolled.value = (event.target?.scrollTop || 0) > 1
}

const sourceOptions = computed(() => {
  const list = props.sources.map((source) => ({ value: source.name, label: source.label || source.name }))
  if (!list.length) list.push({ value: '', label: t('ui.noSourcesAvailable') })
  return list
})
const shareTypeOptions = computed(() => [
  { value: 'normal', label: t('share.normalShare') },
  { value: 'upload', label: t('share.uploadShare') },
])
const expirationUnitOptions = computed(() => [
  { value: 'minutes', label: t('time.minutes') },
  { value: 'hours', label: t('time.hours') },
  { value: 'days', label: t('time.days') },
])
const isEdit = computed(() => Boolean(props.share?.hash))
const canCustomShareUrl = computed(() =>
  Boolean(appState.user?.permissions?.admin || appState.user?.allowCustomShareURL),
)
const customHashPattern = /^[A-Za-z0-9_-]{16,512}$/
const hasExistingPassword = computed(() => Boolean(props.share?.hasPassword))
const passwordPlaceholder = computed(() => {
  if (!isEdit.value) return t('ui.passwordEmptyHint')
  return hasExistingPassword.value
    ? t('ui.leaveBlankKeepCurrentPassword')
    : t('prompts.optionalPassword')
})

function resetForm() {
  const share = props.share || {}
  form.source = share.source || share.sourceName || props.sources[0]?.name || ''
  form.path = share.path || '/'
  form.title = share.title || ''
  form.description = share.description || ''
  form.password = ''
  form.clearPassword = false
  form.expires = ''
  form.unit = 'hours'
  form.shareType = share.shareType || 'normal'
  form.allowModify = Boolean(share.allowModify)
  form.allowCreate = Boolean(share.allowCreate)
  form.allowDelete = Boolean(share.allowDelete)
  form.disableDownload = Boolean(share.disableDownload)
  form.disableAnonymous = Boolean(share.disableAnonymous)
  form.downloadsLimit = Number(share.downloadsLimit) || 0
  form.maxBandwidth = Number(share.maxBandwidth) || 0
  form.customHash = share.customHash || ''
  error.value = ''
  saving.value = false
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      resetForm()
      scrolled.value = false
      dialogRef.value?.show()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function close() {
  if (saving.value) return
  emit('update:open', false)
}

async function save() {
  if (saving.value) return
  const path = String(form.path || '').trim() || '/'
  if (!isEdit.value && !form.source) {
    error.value = t('ui.selectASource')
    emit('toast', error.value)
    return
  }
  if (!isEdit.value && !String(form.path || '').trim()) {
    error.value = t('ui.pathRequired')
    emit('toast', error.value)
    return
  }
  const customHash = String(form.customHash || '').trim()
  const originalCustomHash = String(props.share?.customHash || '').trim()
  if (canCustomShareUrl.value) {
    const hashChanged = isEdit.value ? customHash !== originalCustomHash : Boolean(customHash)
    if (hashChanged && customHash && !customHashPattern.test(customHash)) {
      error.value = t('ui.customShareHashInvalid')
      emit('toast', error.value)
      return
    }
  }
  saving.value = true
  error.value = ''
  try {
    if (isEdit.value) {
      const hash = props.share.hash
      const payload = {
        hash,
        shareType: form.shareType,
        title: String(form.title || '').trim(),
        description: form.description,
        allowModify: Boolean(form.allowModify),
        allowCreate: Boolean(form.allowCreate),
        allowDelete: Boolean(form.allowDelete),
        disableDownload: Boolean(form.disableDownload),
        disableAnonymous: Boolean(form.disableAnonymous),
        downloadsLimit: Math.max(0, Number(form.downloadsLimit) || 0),
        maxBandwidth: Math.max(0, Number(form.maxBandwidth) || 0),
      }
      if (form.clearPassword) payload.password = ''
      else if (form.password) payload.password = form.password
      if (String(form.expires ?? '').trim() !== '') {
        payload.expires = String(form.expires).trim()
        payload.unit = form.unit
      }
      if (customHash !== originalCustomHash) payload.customHash = customHash
      await updateShare(payload)
      if (path !== (props.share.path || '')) {
        await updateSharePath(hash, path)
      }
      emit('toast', t('ui.shareUpdated'))
    } else {
      const payload = {
        source: form.source,
        path,
        expires: String(form.expires ?? '').trim(),
        unit: form.unit,
        shareType: form.shareType,
        title: String(form.title || '').trim(),
        description: form.description,
        password: form.password || '',
        allowModify: Boolean(form.allowModify),
        allowCreate: Boolean(form.allowCreate),
        allowDelete: Boolean(form.allowDelete),
        disableDownload: Boolean(form.disableDownload),
        disableAnonymous: Boolean(form.disableAnonymous),
        downloadsLimit: Math.max(0, Number(form.downloadsLimit) || 0),
        maxBandwidth: Math.max(0, Number(form.maxBandwidth) || 0),
      }
      if (customHash) payload.customHash = customHash
      await createShare(payload)
      emit('toast', t('ui.shareCreated'))
    }
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    error.value = err?.message || t('ui.failedToSaveShare')
    emit('toast', error.value)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar :class="{ 'is-scrolled': scrolled }">
      <template #start>
        <button type="button" class="btn flat" :disabled="saving" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ isEdit ? t('ui.editShare') : t('ui.newShare') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="saving" @click="save">
          {{ saving ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>
    <div class="settings-dialog-scroll" @scroll.passive="onScroll">
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('ui.resource') }}</h3>
        <BoxedList>
          <div class="field-row">
            <span class="field-label">{{ t('general.source') }}</span>
            <AdwDropdown
              v-model="form.source"
              :options="sourceOptions"
              :disabled="isEdit"
              :aria-label="t('general.source')"
            />
          </div>
          <label class="field-row">
            <span class="field-label">{{ t('general.path') }}</span>
            <input v-model="form.path" class="entry" type="text" placeholder="/" spellcheck="false" />
          </label>
          <label v-if="canCustomShareUrl" class="field-row">
            <span class="field-label">{{ t('ui.customShareHash') }}</span>
            <input
              v-model="form.customHash"
              class="entry settings-mono"
              type="text"
              autocomplete="off"
              :placeholder="t('ui.customShareHashPlaceholder')" spellcheck="false" />
            <span class="row-subtitle">{{ t('ui.customShareHashDescription') }}</span>
          </label>
          <div class="field-row">
            <span class="field-label">{{ t('share.shareType') }}</span>
            <AdwDropdown
              v-model="form.shareType"
              :options="shareTypeOptions"
              :aria-label="t('share.shareType')"
            />
          </div>
          <label class="field-row">
            <span class="field-label">{{ t('ui.title') }}</span>
            <input v-model="form.title" class="entry" type="text" :placeholder="t('general.shareTitle')" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('ui.description') }}</span>
            <textarea v-model="form.description" class="entry" rows="2" :placeholder="t('ui.optionalDescription')" spellcheck="false"></textarea>
          </label>
        </BoxedList>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('ui.expirationAndPassword') }}</h3>
        <BoxedList>
          <div class="field-row">
            <span class="field-label">
              {{ isEdit ? t('ui.newExpirationLabel') : t('ui.expirationLabel') }}
            </span>
            <div class="settings-inline-fields">
              <input
                v-model="form.expires"
                class="entry settings-number-entry"
                type="number"
                min="0"
                :placeholder="t('ui.never')" spellcheck="false" />
              <AdwDropdown
                v-model="form.unit"
                :options="expirationUnitOptions"
                :aria-label="t('ui.expirationUnit')"
              />
            </div>
          </div>
          <label class="field-row">
            <span class="field-label">{{ t('general.password') }}</span>
            <input
              v-model="form.password"
              class="entry"
              type="password"
              autocomplete="new-password"
              :placeholder="passwordPlaceholder"
              :disabled="form.clearPassword" spellcheck="false" />
          </label>
          <CheckButton v-if="isEdit && hasExistingPassword" v-model="form.clearPassword" class="settings-check-row" row>
            <span class="row-text">
              <span class="row-title">{{ t('ui.removePassword') }}</span>
              <span class="row-subtitle">{{ t('ui.removePasswordDescription') }}</span>
            </span>
          </CheckButton>
        </BoxedList>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('ui.permissionsAndLimits') }}</h3>
        <BoxedList>
          <SwitchRow
            v-model="form.allowModify"
            :title="t('share.allowModify')"
            :subtitle="t('share.allowModifyDescription')"
          />
          <SwitchRow
            v-model="form.allowCreate"
            :title="t('share.allowCreate')"
            :subtitle="t('share.allowCreateDescription')"
          />
          <SwitchRow
            v-model="form.allowDelete"
            :title="t('share.allowDelete')"
            :subtitle="t('share.allowDeleteDescription')"
          />
          <SwitchRow
            v-model="form.disableDownload"
            :title="t('share.disableDownload')"
            :subtitle="t('share.disableDownloadDescription')"
          />
          <SwitchRow
            v-model="form.disableAnonymous"
            :title="t('share.disableAnonymous')"
            :subtitle="t('share.disableAnonymousDescription')"
          />
          <label class="field-row">
            <span class="field-label">{{ t('ui.downloadsLimitLabel') }}</span>
            <input v-model.number="form.downloadsLimit" class="entry settings-number-entry" type="number" min="0" spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('ui.maxBandwidthLabel') }}</span>
            <input v-model.number="form.maxBandwidth" class="entry settings-number-entry" type="number" min="0" spellcheck="false" />
          </label>
        </BoxedList>
      </section>
    </div>
  </AdwDialog>
</template>
