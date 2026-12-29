<script setup>
import { computed } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BoxedList from '../components/BoxedList.vue'
import ComboRow from '../components/ComboRow.vue'
import { ACCENTS, THEMES } from '../composables/useTheme.js'
import { appState, isAdmin } from '../store/app.js'

const props = defineProps({
  category: { type: String, default: 'appearance' },
  theme: { type: String, default: 'system' },
  accent: { type: String, default: 'blue' },
})

const emit = defineEmits(['update:theme', 'update:accent', 'toast', 'logout'])

const themeOptions = THEMES.map((item) => ({ value: item.id, label: item.label }))
const user = computed(() => appState.user || {})
const userName = computed(() => user.value.username || 'Account')
const userRole = computed(() => (isAdmin() ? 'Administrator' : 'User'))

function logout() {
  emit('logout')
}
</script>

<template>
  <div class="prefs-page" id="main-view" role="tabpanel" :aria-label="`${category} Settings`">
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
          </BoxedList>
        </section>
      </template>

      <template v-else>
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
                <span class="row-title">{{ userName }}</span>
                <span class="row-subtitle">{{ userRole }}</span>
              </span>
            </div>
            <div class="row">
              <span class="row-text">
                <span class="row-title">Sign Out</span>
                <span class="row-subtitle">End the current session and return to the login screen</span>
              </span>
              <span class="row-suffix">
                <button type="button" class="btn destructive" @click="logout">Sign Out</button>
              </span>
            </div>
          </BoxedList>
        </section>
      </template>
    </div>
  </div>
</template>
