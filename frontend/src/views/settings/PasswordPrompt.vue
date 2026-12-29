<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from '../../components/AdwDialog.vue'
import HeaderBar from '../../components/HeaderBar.vue'
import BoxedList from '../../components/BoxedList.vue'
import { uid } from '../../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  message: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'submit'])
const headingId = uid('password-heading')
const dialogRef = ref(null)
const inputEl = ref(null)
const password = ref('')
const { t } = useI18n()

const dialogTitle = computed(() => props.title || t('ui.confirmPassword'))
const dialogMessage = computed(() => props.message || t('ui.confirmPasswordDefaultMessage'))

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      password.value = ''
      dialogRef.value?.show()
      await nextTick()
      inputEl.value?.focus()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function cancel() {
  if (props.busy) return
  emit('update:open', false)
}

function submit() {
  if (props.busy) return
  emit('submit', password.value)
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="small" @cancel="cancel">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" :disabled="busy" @click="cancel">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ dialogTitle }}</span>
      </template>
      <template #end>
        <button type="button" class="btn flat suggested" :disabled="busy || !password" @click="submit">
          {{ busy ? t('ui.confirming') : t('general.confirm') }}
        </button>
      </template>
    </HeaderBar>
    <div class="settings-dialog-body">
      <p v-if="dialogMessage" class="settings-dialog-message">{{ dialogMessage }}</p>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
      <BoxedList>
        <label class="field-row">
          <span class="field-label">{{ t('general.password') }}</span>
          <input
            ref="inputEl"
            v-model="password"
            class="entry"
            type="password"
            autocomplete="current-password"
            :aria-label="t('ui.currentAccountPassword')"
            @keydown.enter.prevent="submit" spellcheck="false" />
        </label>
      </BoxedList>
    </div>
  </AdwDialog>
</template>
