<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import GroupEditDialog from './GroupEditDialog.vue'
import { deleteGroup, getGroupsWithMembers } from '../../api/admin.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const groups = ref([])
const members = ref({})
const loading = ref(false)
const error = ref('')
const editOpen = ref(false)
const editingGroup = ref('')
const editingMembers = ref([])
const deleteOpen = ref(false)
const deleteTarget = ref('')

const rows = computed(() =>
  groups.value.map((name) => ({
    name,
    members: Array.isArray(members.value[name]) ? members.value[name] : [],
  })),
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await getGroupsWithMembers()
    groups.value = Array.isArray(data?.groups) ? data.groups : []
    members.value = data?.members && typeof data.members === 'object' ? data.members : {}
  } catch (err) {
    error.value = err?.message || t('ui.failedToLoadGroups')
    emit('toast', error.value)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingGroup.value = ''
  editingMembers.value = []
  editOpen.value = true
}

function openEdit(row) {
  editingGroup.value = row.name
  editingMembers.value = [...row.members]
  editOpen.value = true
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
    await deleteGroup(name)
    emit('toast', t('ui.deletedGroup', { name }))
    await load()
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToDeleteGroup'))
  }
}

onMounted(load)
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: t('general.groups') })"
  >
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="groups-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="groups-title" class="heading prefs-group-title">{{ t('general.groups') }}</h2>
            <p class="prefs-group-desc">{{ t('ui.groupsDescription') }}</p>
          </div>
          <button type="button" class="btn suggested" @click="openCreate">
            <AppIcon name="add" :size="14" />
            <span>{{ t('access.newGroup') }}</span>
          </button>
        </div>

        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingGroups') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadGroups') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="load">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="!rows.length">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.noGroups') }}</span>
              <span class="row-subtitle">{{ t('ui.noGroupsDescription') }}</span>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-for="row in rows" :key="row.name" class="row">
            <span class="file-icon">
              <AppIcon name="system-users" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ row.name }}</span>
              <span class="row-subtitle">
                {{ row.members.length ? row.members.join(', ') : t('ui.noMembers') }}
              </span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="openEdit(row)">{{ t('general.edit') }}</button>
              <button type="button" class="btn flat destructive settings-btn-compact" @click="openDelete(row.name)">{{ t('general.delete') }}</button>
            </span>
          </div>
        </BoxedList>
      </section>
    </div>

    <GroupEditDialog
      v-model:open="editOpen"
      :group="editingGroup"
      :members="editingMembers"
      @saved="load"
      @toast="emit('toast', $event)"
    />

    <AlertDialog
      :open="deleteOpen"
      :heading="t('ui.deleteGroup')"
      :body="deleteTarget ? t('access.deleteGroupConfirm', { name: deleteTarget }) : ''"
      :confirm-label="t('general.delete')"
      destructive
      @update:open="deleteOpen = $event"
      @confirm="confirmDelete"
    />
  </div>
</template>
