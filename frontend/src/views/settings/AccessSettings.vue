<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import ComboRow from '../../components/ComboRow.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import InputDialog from '../../components/InputDialog.vue'
import AccessRuleDialog from './AccessRuleDialog.vue'
import { appState, loadSources } from '../../store/app.js'
import { getAccessRules, getSourceSettings, patchSourceSettings, updateAccessRulePath } from '../../api/admin.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const permissions = computed(() => [
  { key: 'view', label: t('ui.view') },
  { key: 'download', label: t('general.download') },
  { key: 'modify', label: t('ui.modify') },
  { key: 'create', label: t('general.create') },
  { key: 'delete', label: t('general.delete') },
])

const selectedSource = ref('')
const rules = ref({})
const rulesLoading = ref(false)
const rulesError = ref('')
const sourceSettings = ref({
  defaultPermissions: { view: true, download: true, modify: false, create: false, delete: false },
  enforcedPermissions: { view: false, download: false, modify: false, create: false, delete: false },
  lockedFromConfigPaths: [],
  lockMessage: '',
})
const defaultsLoading = ref(false)
const savingDefaults = ref(false)
const dialogOpen = ref(false)
const dialogPath = ref('')
const migrateOpen = ref(false)
const migrateOldPath = ref('')
const migrating = ref(false)

const sources = computed(() => Object.keys(appState.sources || {}))
const sourceOptions = computed(() => sources.value.map((name) => ({ value: name, label: name })))

const ruleRows = computed(() =>
  Object.entries(rules.value || {}).map(([path, rule]) => ({
    path,
    rule,
    denyCount: (rule?.denyAll ? 1 : 0) + (rule?.deny?.users?.length || 0) + (rule?.deny?.groups?.length || 0),
    allowCount: (rule?.allow?.users?.length || 0) + (rule?.allow?.groups?.length || 0),
  })),
)

function isDefaultLocked(flag) {
  const locked = sourceSettings.value.lockedFromConfigPaths || []
  return locked.includes(`defaultPermissions.${flag}`)
}

function fieldLocked(flag, value) {
  if (isDefaultLocked(flag)) return
  saveSourcePatch({ defaultPermissions: { [flag]: value } }, t('ui.defaultPermissionsUpdated'))
}

function enforcedChanged(flag, value) {
  saveSourcePatch({ enforcedPermissions: { [flag]: value } }, t('ui.enforcedPermissionsUpdated'))
}

async function loadSourceSettings() {
  defaultsLoading.value = true
  try {
    const data = await getSourceSettings()
    sourceSettings.value = {
      defaultPermissions: { ...sourceSettings.value.defaultPermissions, ...(data?.defaultPermissions || {}) },
      enforcedPermissions: { ...sourceSettings.value.enforcedPermissions, ...(data?.enforcedPermissions || {}) },
      lockedFromConfigPaths: Array.isArray(data?.lockedFromConfigPaths) ? data.lockedFromConfigPaths : [],
      lockMessage: data?.lockMessage || '',
    }
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToLoadSourceDefaults'))
  } finally {
    defaultsLoading.value = false
  }
}

async function saveSourcePatch(patch, message) {
  if (savingDefaults.value) return
  savingDefaults.value = true
  const previous = JSON.parse(JSON.stringify(sourceSettings.value))
  try {
    if (patch.defaultPermissions) {
      Object.assign(sourceSettings.value.defaultPermissions, patch.defaultPermissions)
    }
    if (patch.enforcedPermissions) {
      Object.assign(sourceSettings.value.enforcedPermissions, patch.enforcedPermissions)
    }
    const data = await patchSourceSettings(patch)
    sourceSettings.value = {
      defaultPermissions: { ...previous.defaultPermissions, ...(data?.defaultPermissions || {}) },
      enforcedPermissions: { ...previous.enforcedPermissions, ...(data?.enforcedPermissions || {}) },
      lockedFromConfigPaths: Array.isArray(data?.lockedFromConfigPaths) ? data.lockedFromConfigPaths : [],
      lockMessage: data?.lockMessage || '',
    }
    emit('toast', message)
  } catch (err) {
    sourceSettings.value = previous
    emit('toast', err?.message || t('ui.failedToUpdateSourcePermissions'))
    await loadSourceSettings()
  } finally {
    savingDefaults.value = false
  }
}

async function loadRules() {
  if (!selectedSource.value) {
    rules.value = {}
    return
  }
  rulesLoading.value = true
  rulesError.value = ''
  try {
    const data = await getAccessRules(selectedSource.value)
    rules.value = data && typeof data === 'object' && !Array.isArray(data) ? data : {}
  } catch (err) {
    rulesError.value = err?.message || t('ui.failedToLoadAccessRules')
    emit('toast', rulesError.value)
  } finally {
    rulesLoading.value = false
  }
}

function openAddRule() {
  dialogPath.value = ''
  dialogOpen.value = true
}

function openEditRule(path) {
  dialogPath.value = path
  dialogOpen.value = true
}

function onRuleChanged() {
  loadRules()
}

function openMigrate(path) {
  migrateOldPath.value = path
  migrateOpen.value = true
}

async function submitMigrate(rawPath) {
  if (migrating.value) return
  const oldPath = migrateOldPath.value
  const newPath = String(rawPath || '').trim()
  if (!newPath) {
    emit('toast', t('ui.pathRequired'))
    return
  }
  if (newPath === oldPath) {
    emit('toast', t('ui.accessRulePathMustDiffer'))
    return
  }
  migrating.value = true
  try {
    await updateAccessRulePath(selectedSource.value, oldPath, newPath)
    migrateOpen.value = false
    emit('toast', t('ui.accessRulePathMigrated'))
    await loadRules()
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToMigrateAccessRule'))
  } finally {
    migrating.value = false
  }
}

function sourceDenyLabel(rule) {
  return rule?.sourceDenyDefault ? t('ui.denyByDefault') : t('ui.allowByDefault')
}

onMounted(async () => {
  if (!sources.value.length) await loadSources()
  const names = sources.value
  selectedSource.value = names.includes(appState.currentSource) ? appState.currentSource : names[0] || ''
  await Promise.all([loadSourceSettings(), loadRules()])
})

watch(selectedSource, () => {
  loadRules()
})
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: t('general.access') })"
  >
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="access-source-title">
        <div class="prefs-group-header">
          <h2 id="access-source-title" class="heading prefs-group-title">{{ t('general.source') }}</h2>
        </div>
        <BoxedList v-if="sourceOptions.length">
          <ComboRow
            v-model="selectedSource"
            :options="sourceOptions"
            :title="t('general.source')"
            :subtitle="t('ui.selectSourceAccessRulesDescription')"
          />
        </BoxedList>
        <BoxedList v-else>
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.noSourcesConfigured') }}</span></span>
          </div>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="access-defaults-title">
        <div class="prefs-group-header">
          <h2 id="access-defaults-title" class="heading prefs-group-title">{{ t('ui.sourceDefaultPermissions') }}</h2>
          <p class="prefs-group-desc">
            {{ t('ui.sourceDefaultPermissionsDescription') }}
            <template v-if="sourceSettings.lockMessage"> {{ sourceSettings.lockMessage }}</template>
          </p>
        </div>
        <BoxedList>
          <template v-if="defaultsLoading">
            <div class="row">
              <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingSourceDefaults') }}</span></span>
              <span class="row-suffix"><LoadingSpinner size="small" /></span>
            </div>
          </template>
          <template v-else>
            <template v-for="perm in permissions" :key="perm.key">
              <div v-if="isDefaultLocked(perm.key)" class="row">
                <span class="row-text">
                  <span class="row-title">{{ t('ui.permissionByDefault', { permission: perm.label }) }}</span>
                  <span class="row-subtitle">{{ t('ui.lockedFromConfigFile') }}</span>
                </span>
                <span class="row-suffix"><span class="settings-badge">{{ t('ui.locked') }}</span></span>
              </div>
              <SwitchRow
                v-else
                :model-value="Boolean(sourceSettings.defaultPermissions[perm.key])"
                :title="t('ui.permissionByDefault', { permission: perm.label })"
                :subtitle="t('ui.allowPermissionByDefaultDescription')"
                @update:model-value="fieldLocked(perm.key, $event)"
              />
              <SwitchRow
                :model-value="Boolean(sourceSettings.enforcedPermissions[perm.key])"
                :title="t('ui.enforcePermissionForAll', { permission: perm.label })"
                :subtitle="t('ui.enforcePermissionDescription')"
                @update:model-value="enforcedChanged(perm.key, $event)"
              />
            </template>
          </template>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="access-rules-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="access-rules-title" class="heading prefs-group-title">{{ t('access.rules') }}</h2>
            <p class="prefs-group-desc">{{ t('ui.accessRulesDescription') }}</p>
          </div>
          <button type="button" class="btn suggested" :disabled="!selectedSource" @click="openAddRule">
            <AppIcon name="add" :size="14" />
            <span>{{ t('ui.addRule') }}</span>
          </button>
        </div>

        <BoxedList v-if="!selectedSource">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.selectSourceToViewRules') }}</span></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="rulesLoading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingAccessRules') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="rulesError">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadAccessRules') }}</span>
              <span class="row-subtitle">{{ rulesError }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="loadRules">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="!ruleRows.length">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.noAccessRules') }}</span>
              <span class="row-subtitle">{{ t('ui.noAccessRulesDescription') }}</span>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-for="row in ruleRows" :key="row.path" class="row">
            <span class="file-icon">
              <AppIcon name="folder" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">
                {{ row.path }}
                <span v-if="!row.rule.pathExists" class="settings-badge settings-badge-deny">{{ t('ui.missingPath') }}</span>
              </span>
              <span class="row-subtitle">
                {{ t('ui.ruleSummary', { behavior: sourceDenyLabel(row.rule), allow: row.allowCount, deny: row.denyCount }) }}
              </span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="openMigrate(row.path)">{{ t('ui.migrateAccessRule') }}</button>
              <button type="button" class="btn flat settings-btn-compact" @click="openEditRule(row.path)">{{ t('general.edit') }}</button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>

    <AccessRuleDialog
      v-model:open="dialogOpen"
      :source="selectedSource"
      :path="dialogPath"
      @changed="onRuleChanged"
      @toast="emit('toast', $event)"
    />

    <InputDialog
      v-model:open="migrateOpen"
      :title="t('ui.migrateAccessRuleTitle', { path: migrateOldPath })"
      :label="t('ui.newPathLabel')"
      :placeholder="t('ui.newPathPlaceholder')"
      :confirm-label="t('ui.migrateAccessRule')"
      :busy="migrating"
      @submit="submitMigrate"
    />
  </div>
</template>
