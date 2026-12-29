<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BoxedList from '../../components/BoxedList.vue'
import LoadingSpinner from '../../components/LoadingSpinner.vue'
import AlertDialog from '../../components/AlertDialog.vue'
import InputDialog from '../../components/InputDialog.vue'
import UserEditDialog from './UserEditDialog.vue'
import UserDefaultsDialog from './UserDefaultsDialog.vue'
import SidebarLinkDefaultsDialog from './SidebarLinkDefaultsDialog.vue'
import ToolAccessDefaultsDialog from './ToolAccessDefaultsDialog.vue'
import PasswordPrompt from './PasswordPrompt.vue'
import { appState, loadSources } from '../../store/app.js'
import { deleteUser, listUsers, updateUser } from '../../api/admin.js'
import { useProtectedAction } from './useProtectedAction.js'

const emit = defineEmits(['toast'])
const { t } = useI18n()

const users = ref([])
const loading = ref(false)
const error = ref('')
const editOpen = ref(false)
const editingUser = ref(null)
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const resetOpen = ref(false)
const resetTarget = ref(null)
const userDefaultsOpen = ref(false)
const sidebarDefaultsOpen = ref(false)
const toolDefaultsOpen = ref(false)

const sources = computed(() =>
  Object.entries(appState.sources || {}).map(([name, info]) => ({
    name,
    label: info?.name || name,
  })),
)

function showError(message) {
  error.value = message
  emit('toast', message)
}

const protectedAction = useProtectedAction((message) => emit('toast', message))
const { passwordOpen, passwordBusy, passwordError, run, submitPassword, cancelPassword } = protectedAction

async function ensureSources() {
  if (!Object.keys(appState.sources || {}).length) {
    await loadSources()
  }
}

async function loadUsers() {
  loading.value = true
  error.value = ''
  try {
    const data = await listUsers()
    users.value = Array.isArray(data) ? data : []
  } catch (err) {
    if (err?.status === 403) error.value = t('ui.adminPermissionViewUsers')
    else showError(err?.message || t('ui.failedToLoadUsers'))
  } finally {
    loading.value = false
  }
}

async function openEdit(user) {
  await ensureSources()
  editingUser.value = user || null
  editOpen.value = true
}

function openDelete(user) {
  deleteTarget.value = user
  deleteOpen.value = true
}

async function confirmDelete() {
  deleteOpen.value = false
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  try {
    await run(async (actorPassword) => {
      await deleteUser(target.username, actorPassword)
      emit('toast', t('ui.deletedUser', { username: target.username }))
      await loadUsers()
    })
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToDeleteUser'))
  }
}

function openReset(user) {
  resetTarget.value = user
  resetOpen.value = true
}

async function submitReset(password) {
  resetOpen.value = false
  const target = resetTarget.value
  resetTarget.value = null
  const nextPassword = String(password || '').trim()
  if (!target || !nextPassword) {
    emit('toast', t('ui.enterNewPassword'))
    return
  }
  try {
    await run(async (actorPassword) => {
      await updateUser(target.username, ['password'], { password: nextPassword }, actorPassword)
      emit('toast', t('ui.passwordResetFor', { username: target.username }))
    })
  } catch (err) {
    emit('toast', err?.message || t('ui.failedToResetPassword'))
  }
}

function roleSubtitle(user) {
  const parts = [user.loginMethod || 'password']
  parts.push(user.permissions?.admin ? t('settings.permissions.admin') : t('general.user'))
  const scopes = Array.isArray(user.scopes) ? user.scopes : []
  if (scopes.length) {
    parts.push(
      scopes
        .map((scope) => `${scope.name}${scope.scope && scope.scope !== '/' ? `:${scope.scope}` : ''}`)
        .join(', '),
    )
  } else {
    parts.push(t('ui.noScopes'))
  }
  return parts.join(' · ')
}

function permissionBadges(user) {
  const p = user.permissions || {}
  return [
    p.admin ? t('general.admin') : null,
    p.share ? t('general.share') : null,
    p.api ? 'API' : null,
    p.realtime ? t('ui.realtime') : null,
  ].filter(Boolean)
}

function onPasswordOpenChange(value) {
  if (!value) cancelPassword()
}

onMounted(async () => {
  await ensureSources()
  await loadUsers()
})
</script>

<template>
  <div
    class="prefs-page"
    id="main-view"
    role="tabpanel"
    :aria-label="t('ui.settingsAriaLabel', { name: t('general.users') })"
  >
    <div class="prefs-clamp">
      <section class="prefs-group" aria-labelledby="users-title">
        <div class="prefs-group-header settings-header-with-action">
          <div>
            <h2 id="users-title" class="heading prefs-group-title">{{ t('general.users') }}</h2>
            <p class="prefs-group-desc">{{ t('ui.usersDescription') }}</p>
          </div>
          <button type="button" class="btn suggested" @click="openEdit(null)">
            <AppIcon name="add" :size="14" />
            <span>{{ t('general.newUser') }}</span>
          </button>
        </div>

        <BoxedList v-if="loading">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.loadingUsers') }}</span></span>
            <span class="row-suffix"><LoadingSpinner size="small" /></span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="error">
          <div class="row">
            <span class="row-text">
              <span class="row-title">{{ t('ui.couldNotLoadUsers') }}</span>
              <span class="row-subtitle">{{ error }}</span>
            </span>
            <span class="row-suffix">
              <button type="button" class="btn flat" @click="loadUsers">{{ t('general.retry') }}</button>
            </span>
          </div>
        </BoxedList>

        <BoxedList v-else-if="!users.length">
          <div class="row">
            <span class="row-text"><span class="row-subtitle">{{ t('ui.noUsersFound') }}</span></span>
          </div>
        </BoxedList>

        <BoxedList v-else>
          <div v-for="user in users" :key="user.username" class="row">
            <span class="file-icon">
              <AppIcon name="avatar-default" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">
                {{ user.username }}
                <span v-for="badge in permissionBadges(user)" :key="badge" class="settings-badge">{{ badge }}</span>
              </span>
              <span class="row-subtitle">{{ roleSubtitle(user) }}</span>
            </span>
            <span class="row-suffix settings-row-actions">
              <button type="button" class="btn flat settings-btn-compact" @click="openEdit(user)">{{ t('general.edit') }}</button>
              <button type="button" class="btn flat settings-btn-compact" @click="openReset(user)">{{ t('general.reset') }}</button>
              <button
                type="button"
                class="btn flat destructive settings-btn-compact"
                :disabled="user.username === appState.user?.username"
                @click="openDelete(user)"
              >
                {{ t('general.delete') }}
              </button>
            </span>
          </div>
        </BoxedList>
      </section>

      <section class="prefs-group" aria-labelledby="users-defaults-title">
        <div class="prefs-group-header">
          <h2 id="users-defaults-title" class="heading prefs-group-title">{{ t('ui.defaults') }}</h2>
          <p class="prefs-group-desc">{{ t('ui.defaultsDescription') }}</p>
        </div>
        <BoxedList>
          <button type="button" class="row action-row" @click="userDefaultsOpen = true">
            <span class="file-icon">
              <AppIcon name="user-home" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('settings.userDefaults') }}</span>
              <span class="row-subtitle">{{ t('settings.userDefaultsDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
          <button type="button" class="row action-row" @click="sidebarDefaultsOpen = true">
            <span class="file-icon">
              <AppIcon name="sidebar-show" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('sidebar.sidebarLinkDefaults') }}</span>
              <span class="row-subtitle">{{ t('sidebar.sidebarLinkDefaultsDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
          <button type="button" class="row action-row" @click="toolDefaultsOpen = true">
            <span class="file-icon">
              <AppIcon name="utilities-terminal" :size="20" />
            </span>
            <span class="row-text">
              <span class="row-title">{{ t('tools.toolAccessDefaults') }}</span>
              <span class="row-subtitle">{{ t('tools.toolAccessDefaultsDescription') }}</span>
            </span>
            <span class="row-suffix"><AppIcon name="go-next" /></span>
          </button>
        </BoxedList>
      </section>
    </div>

    <UserEditDialog
      v-model:open="editOpen"
      :user="editingUser"
      :sources="sources"
      @saved="loadUsers"
      @toast="emit('toast', $event)"
    />

    <AlertDialog
      :open="deleteOpen"
      :heading="t('ui.deleteUser')"
      :body="deleteTarget ? t('ui.deleteUserConfirm', { username: deleteTarget.username }) : ''"
      :confirm-label="t('general.delete')"
      destructive
      @update:open="deleteOpen = $event"
      @confirm="confirmDelete"
    />

    <InputDialog
      :open="resetOpen"
      :title="t('ui.resetPassword')"
      :label="resetTarget ? t('ui.newPasswordFor', { username: resetTarget.username }) : t('ui.newPasswordLabel')"
      :placeholder="t('ui.enterNewPassword')"
      :confirm-label="t('general.reset')"
      input-type="password"
      @update:open="resetOpen = $event"
      @submit="submitReset"
    />

    <PasswordPrompt
      :open="passwordOpen"
      :busy="passwordBusy"
      :error="passwordError"
      :title="t('ui.confirmPassword')"
      :message="t('ui.confirmPasswordManageUsers')"
      @update:open="onPasswordOpenChange"
      @submit="submitPassword"
    />

    <UserDefaultsDialog
      v-model:open="userDefaultsOpen"
      @toast="emit('toast', $event)"
    />
    <SidebarLinkDefaultsDialog
      v-model:open="sidebarDefaultsOpen"
      @toast="emit('toast', $event)"
    />
    <ToolAccessDefaultsDialog
      v-model:open="toolDefaultsOpen"
      @toast="emit('toast', $event)"
    />
  </div>
</template>
