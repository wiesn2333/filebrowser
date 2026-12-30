<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import AdwDropdown from '../../components/AdwDropdown.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import { appState } from '../../store/app.js'
import { createToken, deleteToken, listTokens } from '../../api/admin.js'
import { copyText, formatUnix } from './helpers.js'
import { uid } from '../../utils/id.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const tokens = ref([])
const loading = ref(false)
const error = ref('')
const lastCreated = ref(null)
const createOpen = ref(false)
const createDialogRef = ref(null)
const creating = ref(false)
const createError = ref('')
const deleteOpen = ref(false)
const deleteTarget = ref('')
const headingId = uid('api-create-heading')

const form = reactive({
  name: '',
  amount: 30,
  unit: 'days',
  customize: false,
  permissions: { admin: false, share: false, api: false, realtime: false },
})

const durationUnitOptions = computed(() => [
  { value: 'days', label: t('time.days') },
  { value: 'months', label: t('ui.months30Days') },
])

const permissionDefs = computed(() => [
  { key: 'admin', label: t('settings.permissions.admin'), description: t('ui.permissionAdminDescription') },
  { key: 'share', label: t('general.share'), description: t('ui.permissionShareDescription') },
  { key: 'api', label: 'API', description: t('ui.permissionApiDescription') },
  { key: 'realtime', label: t('ui.realtime'), description: t('ui.permissionRealtimeDescription') },
])

const userPermissions = computed(() => appState.user?.permissions || {})

const durationInDays = computed(() => {
  const amount = Math.max(1, Number(form.amount) || 1)
  return form.unit === 'months' ? amount * 30 : amount
})

function showError(message) {
  error.value = message
  emit('toast', message)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    tokens.value = await listTokens()
  } catch (err) {
    if (err?.status === 403) error.value = t('ui.apiPermissionRequiredToManage')
    else showError(err?.message || t('ui.failedToLoadApiTokens'))
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.name = ''
  form.amount = 30
  form.unit = 'days'
  form.customize = false
  form.permissions = { admin: false, share: false, api: false, realtime: false }
  createError.value = ''
  creating.value = false
  createOpen.value = true
}

async function create() {
  if (creating.value) return
  const name = String(form.name || '').trim()
  if (!name) {
    createError.value = t('ui.tokenNameRequired')
    return
  }
  if (!(Number(form.amount) > 0)) {
    createError.value = t('ui.durationAtLeastOne')
    return
  }
  creating.value = true
  createError.value = ''
  try {
    const perms = form.customize
      ? permissionDefs.value
          .filter((def) => form.permissions[def.key] && userPermissions.value[def.key])
          .map((def) => def.key)
          .join(',')
      : 'minimal'
    const result = await createToken({
      name,
      days: durationInDays.value,
      minimal: !form.customize,
      permissions: perms,
    })
    lastCreated.value = { name, token: result?.token || '' }
    createOpen.value = false
    emit('toast', t('api.createKeySuccess'))
    await load()
  } catch (err) {
    createError.value = err?.message || t('api.createKeyFailed')
  } finally {
    creating.value = false
  }
}

function openDelete(name) {
  deleteTarget.value = name
  deleteOpen.value = true
}

async function confirmDelete() {
  deleteOpen.value = false
  const name = deleteTarget.value
  deleteTarget.value = ''
  if (!name) return
  try {
    await deleteToken(name)
    emit('toast', t('ui.deletedToken', { name }))
    await load()
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToDeleteApiToken'))
  }
}

async function copyToken(token) {
  const value = typeof token === 'string' ? token : token?.token
  if (!value) {
    emit('toast', t('ui.tokenNotAvailable'))
    return
  }
  const ok = await copyText(value)
  emit('toast', ok ? t('ui.tokenCopied') : t('ui.couldNotCopyToken'))
}

function rowPermissions(row) {
  return row?.Permissions || row?.permissions || null
}

function permissionSummary(row) {
  if (row.minimal) return t('ui.inheritsOwnerPermissions')
  const perms = rowPermissions(row)
  if (!perms) return t('ui.custom')
  const enabled = permissionDefs.value.filter((def) => perms[def.key]).map((def) => def.label)
  return enabled.length
    ? t('ui.customPermissions', { permissions: enabled.join(', ') })
    : t('ui.customNoPermissions')
}

watch(createOpen, async (isOpen) => {
  await nextTick()
  if (isOpen) createDialogRef.value?.show()
  else createDialogRef.value?.close()
})

onMounted(load)
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: 'API' })"
  >
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="api-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="api-title" class="heading prefs-group-title">{{ t('api.title') }}</h2>
            <p class="prefs-group-desc">{{ t('ui.apiTokensDescription') }}</p>
          </div>
          <button type="button" class="btn suggested" :disabled="!userPermissions.api" @click="openCreate">
            <AppIcon name="add" :size="14" />
            <span>{{ t('ui.newToken') }}</span>
          </button>
        </div>

        <BoxedList v-if="lastCreated">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.newTokenNamed', { name: lastCreated.name }) }}</span>
              <span class="row-subtitle settings-mono settings-token-value">{{ lastCreated.token }}</span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="copyToken(lastCreated.token)">{{ t('general.copy') }}</button>
              <button type="button" class="btn flat settings-btn-compact" @click="lastCreated = null">{{ t('ui.dismiss') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingApiTokens') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadApiTokens') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="!tokens.length">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.noApiTokens') }}</span>
              <span class="row-subtitle">{{ t('ui.noApiTokensDescription') }}</span>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-for="token in tokens" :key="token.name" class="row">
            <span class="file-icon">
              <AppIcon name="utilities-terminal" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">
                {{ token.name }}
                <span v-if="token.minimal" class="settings-badge">{{ t('ui.minimal') }}</span>
                <span v-if="token.revoked" class="settings-badge settings-badge-deny">{{ t('api.revoked') }}</span>
              </span>
              <span class="row-subtitle">{{ permissionSummary(token) }}</span>
              <span class="row-subtitle">
                {{ t('ui.tokenIssuedExpires', { issued: formatUnix(token.issuedAt), expires: formatUnix(token.expiresAt) }) }}
              </span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="copyToken(token)">{{ t('general.copy') }}</button>
              <button type="button" class="btn flat destructive settings-btn-compact" @click="openDelete(token.name)">{{ t('general.delete') }}</button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>

    <AdwDialog
      ref="createDialogRef"
      :labelledby="headingId"
      variant="prefs"
      @cancel="createOpen = false"
    >
      <HeaderBar>
        <template #start>
          <button type="button" class="btn flat" :disabled="creating" @click="createOpen = false">{{ t('general.cancel') }}</button>
        </template>
        <template #title>
          <span :id="headingId">{{ t('api.createTitle') }}</span>
        </template>
        <template #end>
          <button type="button" class="btn flat suggested" :disabled="creating" @click="create">
            {{ creating ? t('ui.creating') : t('general.create') }}
          </button>
        </template>
      </HeaderBar>
      <div class="settings-dialog-scroll">
        <p v-if="createError" class="settings-error" role="alert">{{ createError }}</p>
        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('prompts.token') }}</h3>
          <BoxedList>
            <label class="field-row">
              <span class="field-label">{{ t('general.name') }}</span>
              <input v-model="form.name" class="entry" type="text" :placeholder="t('ui.tokenNamePlaceholder')" autocomplete="off" spellcheck="false" />
            </label>
            <div class="field-row">
              <span class="field-label">{{ t('ui.duration') }}</span>
              <div class="settings-inline-fields">
                <input v-model.number="form.amount" class="entry settings-number-entry" type="number" min="1" spellcheck="false" />
                <AdwDropdown
                  v-model="form.unit"
                  :options="durationUnitOptions"
                  :aria-label="t('ui.durationUnit')"
                />
              </div>
            </div>
          </BoxedList>
        </section>
        <section class="settings-dialog-section">
          <h3 class="settings-section-title">{{ t('general.permissions') }}</h3>
          <BoxedList>
            <SwitchRow
              v-model="form.customize"
              :title="t('ui.customizePermissions')"
              :subtitle="t('ui.customizePermissionsDescription')"
            />
            <template v-if="form.customize">
              <SwitchRow
                v-for="def in permissionDefs"
                :key="def.key"
                v-model="form.permissions[def.key]"
                :title="def.label"
                :subtitle="userPermissions[def.key] ? def.description : t('ui.notPermittedForAccount')"
              />
            </template>
          </BoxedList>
        </section>
      </div>
    </AdwDialog>

    <AlertDialog
      :open="deleteOpen"
      :heading="t('ui.deleteApiToken')"
      :body="deleteTarget ? t('ui.deleteTokenConfirm', { name: deleteTarget }) : ''"
      :confirm-label="t('general.delete')"
      destructive
      @update:open="deleteOpen = $event"
      @confirm="confirmDelete"
    />
  </div>
</template>
