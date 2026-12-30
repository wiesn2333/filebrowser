<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import AdwDropdown from '../../components/AdwDropdown.vue'
import SwitchRow from '../../components/SwitchRow.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { addAccessRule, deleteAccessRule, getAccessRule } from '../../api/admin.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  source: { type: String, default: '' },
  path: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'changed', 'toast'])
const headingId = uid('access-rule-heading')
const dialogRef = ref(null)
const { t } = useI18n()

const pathInput = ref('/')
const rule = ref(emptyRule())
const loading = ref(false)
const saving = ref(false)
const cascade = ref(false)
const categoryOptions = computed(() => [
  { value: 'user', label: t('general.user') },
  { value: 'group', label: t('general.group') },
  { value: 'all', label: t('general.allUsers') },
])
const actionOptions = computed(() => [
  { value: 'deny', label: t('access.deny') },
  { value: 'allow', label: t('access.allow') },
])
const addCategory = ref('user')
const addAction = ref('deny')
const addValue = ref('')
const error = ref('')

function emptyRule() {
  return {
    denyAll: false,
    deny: { users: [], groups: [] },
    allow: { users: [], groups: [] },
    sourceDenyDefault: false,
    pathExists: true,
  }
}

const isEdit = computed(() => Boolean(props.path))

const entries = computed(() => {
  const list = []
  const r = rule.value || emptyRule()
  if (r.denyAll) list.push({ allow: false, category: 'all', value: t('general.allUsers') })
  for (const user of r.deny?.users || []) list.push({ allow: false, category: 'user', value: user })
  for (const group of r.deny?.groups || []) list.push({ allow: false, category: 'group', value: group })
  for (const user of r.allow?.users || []) list.push({ allow: true, category: 'user', value: user })
  for (const group of r.allow?.groups || []) list.push({ allow: true, category: 'group', value: group })
  return list
})

function categoryLabel(category) {
  if (category === 'user') return t('general.user')
  if (category === 'group') return t('general.group')
  return t('general.allUsers')
}

async function fetchRule() {
  if (!props.path) {
    rule.value = emptyRule()
    return
  }
  loading.value = true
  error.value = ''
  try {
    const data = await getAccessRule(props.source, props.path)
    rule.value = { ...emptyRule(), ...(data || {}), deny: { users: [], groups: [], ...(data?.deny || {}) }, allow: { users: [], groups: [], ...(data?.allow || {}) } }
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadAccessRule')
    emit('toast', error.value)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      pathInput.value = props.path || '/'
      addCategory.value = 'user'
      addAction.value = 'deny'
      addValue.value = ''
      cascade.value = false
      error.value = ''
      dialogRef.value?.show()
      fetchRule()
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

async function addRule() {
  if (saving.value) return
  const path = String(pathInput.value || '').trim()
  if (!path) {
    emit('toast', t('ui.pathRequired'))
    return
  }
  const category = addCategory.value
  const value = String(addValue.value || '').trim()
  if (category !== 'all' && !value) {
    emit('toast', t('ui.enterUsernameOrGroup'))
    return
  }
  const allow = addAction.value === 'allow'
  if (category === 'all' && allow) {
    emit('toast', t('ui.allowAllNotSupported'))
    return
  }
  saving.value = true
  error.value = ''
  try {
    await addAccessRule(props.source, path, {
      allow,
      ruleCategory: category,
      value: category === 'all' ? '' : value,
    })
    addValue.value = ''
    if (!props.path) {
      // New-path dialog becomes the editor for the path just added.
      emit('changed')
    } else {
      await fetchRule()
    }
    emit('changed')
    emit('toast', t('ui.accessRuleAdded'))
    if (!props.path) emit('update:open', false)
  } catch (err) {
    error.value = err?.message || t('ui.failedToAddAccessRule')
    emit('toast', error.value)
  } finally {
    saving.value = false
  }
}

async function removeEntry(entry) {
  if (saving.value) return
  const path = props.path || pathInput.value
  if (!path) return
  saving.value = true
  error.value = ''
  try {
    await deleteAccessRule(props.source, {
      path,
      allow: entry.allow,
      ruleCategory: entry.category,
      value: entry.category === 'all' ? '' : entry.value,
      cascade: cascade.value,
    })
    await fetchRule()
    emit('changed')
    emit('toast', t('ui.accessRuleRemoved'))
  } catch (err) {
    error.value = err?.message || t('ui.failedToRemoveAccessRule')
    emit('toast', error.value)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="prefs" @cancel="close">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="saving" @click="close">{{ t('general.close') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ isEdit ? t('ui.accessRuleHeading', { path: props.path }) : t('ui.addAccessRule') }}</span>
      </template>
      <template #end>
        <button v-if="!isEdit" type="button" class="btn flat suggested" :disabled="saving" @click="addRule">
          {{ saving ? t('ui.adding') : t('general.add') }}
        </button>
      </template>
    </HeaderBar>

    <div class="settings-dialog-scroll">
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('general.path') }}</h3>
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('general.source') }}</span>
            <input class="entry" type="text" :value="props.source" disabled spellcheck="false" />
          </label>
          <label class="field-row">
            <span class="field-label">{{ t('ui.indexPath') }}</span>
            <input
              v-model="pathInput"
              class="entry"
              type="text"
              placeholder="/"
              :disabled="isEdit" spellcheck="false" />
          </label>
          <div v-if="isEdit && !rule.pathExists" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.pathNotFoundTitle') }}</span>
              <span class="row-subtitle">{{ t('ui.pathNotFoundDescription') }}</span>
            </span>
          </div>
          <div v-if="isEdit" class="row">
            <span class="row-text">
              <span class="row-title">{{ t('access.defaultBehavior') }}</span>
              <span class="row-subtitle">
                {{ rule.sourceDenyDefault ? t('ui.denyByDefaultUnlessAllowed') : t('ui.allowByDefaultUnlessDenied') }}
              </span>
            </span>
          </div>
        </BoxedList>
      </section>

      <section v-if="isEdit" class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('ui.rules') }}</h3>
        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingRules') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>
        <BoxedList v-else-if="!entries.length">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.noExplicitRules') }}</span></span>
          </div>
        </BoxedList>
        <BoxedList v-else>
          <div v-for="(entry, index) in entries" :key="`${entry.allow}:${entry.category}:${entry.value}:${index}`" class="row">
            <span class="row-text">
              <span class="row-title">
                <span class="settings-badge" :class="entry.allow ? 'settings-badge-allow' : 'settings-badge-deny'">
                  {{ entry.allow ? t('access.allow') : t('access.deny') }}
                </span>
                {{ entry.category === 'all' ? entry.value : `${categoryLabel(entry.category)}: ${entry.value}` }}
              </span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat destructive settings-btn-compact" :disabled="saving" @click="removeEntry(entry)">
                {{ t('general.delete') }}
              </button>
            </span>
          </div>
        </BoxedList>
        <BoxedList v-if="entries.length">
          <SwitchRow
            v-model="cascade"
            :title="t('access.cascadeDelete')"
            :subtitle="t('access.cascadeDeleteDescription')"
          />
        </BoxedList>
      </section>

      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ isEdit ? t('ui.addAnotherRule') : t('ui.rule') }}</h3>
        <BoxedList>
          <div class="field-row">
            <span class="field-label">{{ t('ui.target') }}</span>
            <AdwDropdown
              v-model="addCategory"
              :options="categoryOptions"
              :aria-label="t('ui.target')"
            />
          </div>
          <div v-if="addCategory !== 'all'" class="field-row">
            <span class="field-label">{{ t('ui.action') }}</span>
            <AdwDropdown
              v-model="addAction"
              :options="actionOptions"
              :aria-label="t('ui.action')"
            />
          </div>
          <label v-if="addCategory !== 'all'" class="field-row">
            <span class="field-label">{{ addCategory === 'user' ? t('general.username') : t('access.groupName') }}</span>
            <input
              v-model="addValue"
              class="entry"
              type="text"
              :placeholder="addCategory === 'user' ? t('general.username') : t('access.groupName')"
              @keydown.enter.prevent="addRule" spellcheck="false" />
          </label>
          <div class="row">
            <span class="row-text">
              <span class="row-subtitle">
                {{ addCategory === 'all' ? t('ui.denyAllDescription') : t('ui.addRuleDescription') }}
              </span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn suggested" :disabled="saving" @click="addRule">
                {{ saving ? t('ui.saving') : t('ui.addRule') }}
              </button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>
  </AdwDialog>
</template>
