<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import AppIcon from './AppIcon.vue'
import { globalVars } from '../config.js'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  config: { type: Object, default: null },
  item: { type: Object, default: null },
  steps: { type: Array, default: () => [] },
  error: { type: String, default: '' },
  publicHash: { type: String, default: '' },
  wopiSession: { type: Object, default: null },
})

const emit = defineEmits(['update:open'])
const { t } = useI18n()
const headingId = uid('office-debug-heading')
const dialogRef = ref(null)

watch(() => props.open, async (isOpen) => {
  await nextTick()
  if (isOpen) dialogRef.value?.show()
  else dialogRef.value?.close()
}, { immediate: true })

const documentInfo = computed(() => props.config?.document || {})
const editorConfig = computed(() => props.config?.editorConfig || {})
const browserOrigin = computed(() => (typeof window !== 'undefined' ? window.location.origin : '—'))
const documentOrigin = computed(() => {
  const raw = documentInfo.value?.url || props.wopiSession?.actionUrl || ''
  try { return new URL(raw).origin } catch { return '—' }
})
const status = computed(() => {
  if (props.error) return 'error'
  if (props.steps.some((step) => /success|initialized|成功|初始/i.test(step))) return 'success'
  return ''
})

function close() {
  emit('update:open', false)
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" @cancel="close">
    <HeaderBar>
      <template #title>
        <span :id="headingId">{{ t('onlyoffice.debugTitle') }}</span>
      </template>
      <template #end>
        <button type="button" class="icon-button" :aria-label="t('general.close')" @click="close">
          <AppIcon name="close" />
        </button>
      </template>
    </HeaderBar>

    <div class="office-debug-body">
      <section class="office-debug-section">
        <h3>{{ t('onlyoffice.basicConfiguration') }}</h3>
        <dl class="office-debug-grid">
          <dt>{{ t('onlyoffice.onlyOffice') }}</dt>
          <dd>{{ globalVars.officeProduct === 'collabora' ? 'Collabora Online' : (globalVars.onlyOfficeUrl || '—') }}</dd>
          <dt>{{ t('general.source', { suffix: '' }) }}</dt>
          <dd>{{ publicHash ? t('general.shareHash') : (item?.source || '—') }}</dd>
          <dt>{{ t('general.path', { suffix: '' }) }}</dt>
          <dd class="mono">{{ publicHash || item?.path || '—' }}</dd>
          <dt>{{ t('general.name', { suffix: '' }) }}</dt>
          <dd>{{ item?.name || '—' }}</dd>
          <dt>{{ t('onlyoffice.browser') }}</dt>
          <dd>{{ browserOrigin }}</dd>
        </dl>
      </section>

      <section v-if="config || wopiSession" class="office-debug-section">
        <h3>{{ t('onlyoffice.configurationDetails') }}</h3>
        <dl v-if="wopiSession" class="office-debug-grid">
          <dt>WOPI</dt>
          <dd>{{ wopiSession.product || '—' }}</dd>
          <dt>{{ t('onlyoffice.editMode') }}</dt>
          <dd>{{ wopiSession.mode || '—' }}</dd>
          <dt>{{ t('onlyoffice.downloadURL') }}</dt>
          <dd class="mono">{{ wopiSession.actionUrl || '—' }}</dd>
          <dt>{{ t('onlyoffice.networkFlow') }}</dt>
          <dd>{{ t('onlyoffice.browser') }} ↔ WOPI · {{ documentOrigin }}</dd>
        </dl>
        <dl v-else class="office-debug-grid">
          <dt>{{ t('onlyoffice.documentKey') }}</dt>
          <dd class="mono">{{ documentInfo.key || '—' }}</dd>
          <dt>{{ t('onlyoffice.fileType') }}</dt>
          <dd>{{ documentInfo.fileType || '—' }}</dd>
          <dt>{{ t('onlyoffice.editMode') }}</dt>
          <dd>{{ editorConfig.mode || documentInfo.permissions?.edit || '—' }}</dd>
          <dt>{{ t('onlyoffice.downloadURL') }}</dt>
          <dd class="mono">{{ documentInfo.url || '—' }}</dd>
          <dt>{{ t('onlyoffice.callbackURL') }}</dt>
          <dd class="mono">{{ editorConfig.callbackUrl || '—' }}</dd>
          <dt>{{ t('onlyoffice.networkFlow') }}</dt>
          <dd>{{ t('onlyoffice.browser') }} ↔ {{ t('onlyoffice.onlyOffice') }} · {{ documentOrigin }}</dd>
        </dl>
      </section>

      <section class="office-debug-section">
        <h3>{{ t('onlyoffice.processSteps') }}</h3>
        <ol class="office-debug-steps">
          <li v-for="(step, index) in steps" :key="index">{{ step }}</li>
        </ol>
      </section>

      <div v-if="status === 'error'" class="office-debug-status error">
        <strong>{{ t('onlyoffice.errorDetected') }}</strong>
        <span>{{ error || t('onlyoffice.integrationFailed') }}</span>
      </div>
      <div v-else-if="status === 'success'" class="office-debug-status success">
        <strong>{{ t('onlyoffice.documentInitialized') }}</strong>
        <span>{{ t('onlyoffice.integrationSuccess') }}</span>
      </div>
    </div>
  </AdwDialog>
</template>
