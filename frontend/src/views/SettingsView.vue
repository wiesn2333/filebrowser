<script setup>
import { ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import ComboRow from '../components/ComboRow.vue'
import SwitchRow from '../components/SwitchRow.vue'
import SpinRow from '../components/SpinRow.vue'
import { ACCENTS, THEMES } from '../composables/useTheme.js'

const props = defineProps({
  category: { type: String, default: 'appearance' },
  theme: { type: String, default: 'system' },
  accent: { type: String, default: 'blue' },
})

const emit = defineEmits([
  'update:theme',
  'update:accent',
  'toast',
  'logout',
  'open-tool',
])

const themeOptions = THEMES.map((item) => ({ value: item.id, label: item.label }))
const viewMode = ref('normal')
const viewModeOptions = [
  { value: 'compact', label: 'Compact List' },
  { value: 'list', label: 'List' },
  { value: 'normal', label: 'Normal' },
  { value: 'icons', label: 'Icons' },
  { value: 'gallery', label: 'Gallery' },
]
const showHidden = ref(false)
const singleClick = ref(true)
const autoplay = ref(true)
const popupPreview = ref(true)
const maxUploads = ref(3)
const preserveModified = ref(false)

const categoryTitles = {
  appearance: 'Appearance',
  behavior: 'Behavior',
  account: 'Account',
  users: 'Users',
  shares: 'Shares',
}

function action(label) {
  emit('toast', label)
}
</script>

<template>
  <div class="prefs-page" id="main-view" role="tabpanel" :aria-label="`${categoryTitles[category] || 'Settings'} Settings`">
    <div class="prefs-clamp">
      <template v-if="category === 'appearance'">
        <section class="prefs-group" aria-labelledby="appearance-title">
          <div class="prefs-group-header">
            <h2 id="appearance-title" class="heading prefs-group-title">Appearance</h2>
          </div>
          <BoxedList>
            <ComboRow
              :model-value="theme"
              :options="themeOptions"
              title="Style"
              subtitle="Choose a light or dark appearance"
              @update:model-value="emit('update:theme', $event)"
            />
            <div class="row">
              <span class="row-text">
                <span class="row-title">Accent Color</span>
                <span class="row-subtitle">Used for highlights and selected items</span>
              </span>
              <span class="row-suffix">
                <span class="accent-picker" role="radiogroup" aria-label="Accent Color">
                  <label
                    v-for="item in ACCENTS"
                    :key="item.id"
                    class="accent-swatch"
                    :style="{ '--swatch-color': item.color }"
                    :title="item.label"
                  >
                    <input
                      type="radio"
                      name="accent-color"
                      :value="item.id"
                      :checked="accent === item.id"
                      :aria-label="`${item.label} accent color`"
                      @change="emit('update:accent', item.id)"
                    />
                  </label>
                </span>
              </span>
            </div>
            <ComboRow
              v-model="viewMode"
              :options="viewModeOptions"
              title="Default View Mode"
              subtitle="Layout used when opening a folder"
            />
          </BoxedList>
        </section>

        <section class="prefs-group" aria-labelledby="thumbnails-title">
          <div class="prefs-group-header">
            <h2 id="thumbnails-title" class="heading prefs-group-title">Thumbnails</h2>
          </div>
          <BoxedList>
            <SwitchRow v-model="showHidden" title="Show Hidden Files" subtitle="Include dotfiles in listings" />
            <div class="row property">
              <span class="row-text"><span class="row-title">Gallery Size</span></span>
              <span class="row-subtitle numeric">5 / 9</span>
            </div>
          </BoxedList>
        </section>
      </template>

      <template v-else-if="category === 'behavior'">
        <section class="prefs-group" aria-labelledby="behavior-title">
          <div class="prefs-group-header">
            <h2 id="behavior-title" class="heading prefs-group-title">Behavior</h2>
          </div>
          <BoxedList>
            <SwitchRow v-model="singleClick" title="Open on Single Click" subtitle="Open files and folders with one click" />
            <SwitchRow v-model="popupPreview" title="Popup Image Preview" subtitle="Show a floating preview on hover" />
            <SwitchRow v-model="autoplay" title="Autoplay Media" subtitle="Start audio and video automatically" />
          </BoxedList>
        </section>

        <section class="prefs-group" aria-labelledby="uploads-title">
          <div class="prefs-group-header">
            <h2 id="uploads-title" class="heading prefs-group-title">File Loading</h2>
          </div>
          <BoxedList>
            <SpinRow
              v-model="maxUploads"
              :min="1"
              :max="10"
              title="Concurrent Uploads"
              subtitle="Maximum number of files uploaded at once"
            />
            <SwitchRow v-model="preserveModified" title="Preserve Modification Time" subtitle="Keep original timestamps on upload" />
          </BoxedList>
        </section>
      </template>

      <template v-else-if="category === 'account'">
        <section class="prefs-group" aria-labelledby="account-title">
          <div class="prefs-group-header">
            <h2 id="account-title" class="heading prefs-group-title">Account</h2>
          </div>
          <BoxedList>
            <div class="row">
              <span class="file-icon" style="width: 34px; height: 34px; display: flex; align-items: center; justify-content: center">
                <AppIcon name="avatar-default" :size="22" />
              </span>
              <span class="row-text">
                <span class="row-title">Ada Lovelace</span>
                <span class="row-subtitle">ada · Administrator</span>
              </span>
            </div>
            <button type="button" class="row action-row" @click="action('Change password dialog would open here')">
              <span class="row-text"><span class="row-title">Change Password…</span></span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
            <button type="button" class="row action-row" @click="action('Two-factor authentication setup would open here')">
              <span class="row-text"><span class="row-title">Set Up Two-Factor Authentication…</span></span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
            <button type="button" class="row action-row" @click="action('Passkey management would open here')">
              <span class="row-text"><span class="row-title">Passkeys…</span></span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
          </BoxedList>
        </section>
        <section class="prefs-group" aria-labelledby="session-title">
          <div class="prefs-group-header">
            <h2 id="session-title" class="heading prefs-group-title">Session</h2>
          </div>
          <BoxedList>
            <div class="row">
              <span class="row-text">
                <span class="row-title">Sign Out</span>
                <span class="row-subtitle">End the current session and return to the login screen</span>
              </span>
              <span class="row-suffix">
                <button type="button" class="btn destructive" @click="emit('logout')">Sign Out</button>
              </span>
            </div>
          </BoxedList>
        </section>
      </template>

      <template v-else-if="category === 'users'">
        <section class="prefs-group" aria-labelledby="users-title">
          <div class="prefs-group-header">
            <h2 id="users-title" class="heading prefs-group-title">Users &amp; Access</h2>
          </div>
          <BoxedList>
            <button type="button" class="row action-row" @click="action('User management table would open here')">
              <span class="file-icon"><AppIcon name="system-users" /></span>
              <span class="row-text">
                <span class="row-title">Users</span>
                <span class="row-subtitle">3 users · 1 administrator</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
            <button type="button" class="row action-row" @click="action('Access rules would open here')">
              <span class="file-icon"><AppIcon name="emblem-system" /></span>
              <span class="row-text">
                <span class="row-title">Access Rules</span>
                <span class="row-subtitle">Source permissions and path rules</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
            <button type="button" class="row action-row" @click="action('Group management would open here')">
              <span class="file-icon"><AppIcon name="system-users" /></span>
              <span class="row-text">
                <span class="row-title">Groups</span>
                <span class="row-subtitle">2 groups</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
          </BoxedList>
        </section>
      </template>

      <template v-else-if="category === 'shares'">
        <section class="prefs-group" aria-labelledby="shares-title">
          <div class="prefs-group-header">
            <h2 id="shares-title" class="heading prefs-group-title">Shares</h2>
          </div>
          <BoxedList>
            <button type="button" class="row action-row" @click="action('Share management table would open here')">
              <span class="file-icon"><AppIcon name="document-send" /></span>
              <span class="row-text">
                <span class="row-title">Shared Links</span>
                <span class="row-subtitle">2 active shares</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
            <button type="button" class="row action-row" @click="action('Share defaults dialog would open here')">
              <span class="file-icon"><AppIcon name="preferences-system" /></span>
              <span class="row-text">
                <span class="row-title">Share Defaults…</span>
                <span class="row-subtitle">Default permissions and expiration</span>
              </span>
              <span class="row-suffix"><AppIcon name="go-next" /></span>
            </button>
          </BoxedList>
        </section>
      </template>
    </div>
  </div>
</template>
