<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CheckButton from '../../components/CheckButton.vue'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import { listUsers, saveGroup } from '../../api/admin.js'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  group: { type: String, default: '' },
  members: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'saved', 'toast'])
const headingId = uid('group-edit-heading')
const dialogRef = ref(null)
const { t } = useI18n()

const groupName = ref('')
const selectedMembers = ref([])
const users = ref([])
const loadingUsers = ref(false)
const saving = ref(false)
const error = ref('')

const isEdit = computed(() => Boolean(props.group))

async function loadUsers() {
  loadingUsers.value = true
  try {
    const data = await listUsers()
    users.value = Array.isArray(data) ? data : []
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadUsers')
  } finally {
    loadingUsers.value = false
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      groupName.value = props.group || ''
      selectedMembers.value = [...(props.members || [])]
      error.value = ''
      saving.value = false
      dialogRef.value?.show()
      loadUsers()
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
  const name = String(groupName.value || '').trim()
  if (!name) {
    error.value = t('access.groupNameRequired')
    emit('toast', error.value)
    return
  }
  saving.value = true
  error.value = ''
  try {
    const result = await saveGroup(name, selectedMembers.value, !isEdit.value)
    if (Array.isArray(result?.unknownMembers) && result.unknownMembers.length) {
      emit('toast', t('ui.groupSavedUnknownMembers', { members: result.unknownMembers.join(', ') }))
    } else {
      emit('toast', isEdit.value ? t('ui.groupUpdated') : t('ui.groupCreated'))
    }
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    error.value = err?.message || t('ui.failedToSaveGroup')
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
        <button type="button" class="btn flat" :disabled="saving" @click="close">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ isEdit ? t('ui.editGroupNamed', { name: props.group }) : t('access.newGroup') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="saving" @click="save">
          {{ saving ? t('ui.saving') : t('general.save') }}
        </button>
      </template>
    </HeaderBar>
    <div class="settings-dialog-scroll">
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('general.group') }}</h3>
        <BoxedList>
          <label class="field-row">
            <span class="field-label">{{ t('access.groupName') }}</span>
            <input
              v-model="groupName"
              class="entry"
              type="text"
              :placeholder="t('access.groupName')"
              :disabled="isEdit"
              autocomplete="off" spellcheck="false" />
          </label>
        </BoxedList>
      </section>
      <section class="settings-dialog-section">
        <h3 class="settings-section-title">{{ t('access.groupMembers') }}</h3>
        <BoxedList v-if="loadingUsers">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingUsers') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>
        <BoxedList v-else-if="!users.length">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.noUsersAvailable') }}</span></span>
          </div>
        </BoxedList>
        <BoxedList v-else>
          <CheckButton
            v-for="user in users"
            :key="user.username"
            v-model="selectedMembers"
            :value="user.username"
            class="settings-check-row"
            row
          >
            <span class="row-text">
              <span class="row-title">{{ user.username }}</span>
              <span class="row-subtitle">{{ user.permissions?.admin ? t('settings.permissions.admin') : t('general.user') }}</span>
            </span>
          </CheckButton>
        </BoxedList>
      </section>
    </div>
  </AdwDialog>
</template>
