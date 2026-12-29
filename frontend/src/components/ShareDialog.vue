<script setup>
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdwDialog from './AdwDialog.vue'
import HeaderBar from './HeaderBar.vue'
import BoxedList from './BoxedList.vue'
import SwitchRow from './SwitchRow.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  itemName: { type: String, default: '' },
  busy: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'submit'])
const { t } = useI18n()
const headingId = uid('share-heading')
const dialogRef = ref(null)
const title = ref('')
const password = ref('')
const allowModify = ref(false)
const allowDelete = ref(false)
const allowCreate = ref(false)

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    if (isOpen) {
      title.value = props.itemName ? t('ui.shareItemTitle', { name: props.itemName }) : t('general.share')
      password.value = ''
      allowModify.value = false
      allowDelete.value = false
      allowCreate.value = false
      dialogRef.value?.show()
    } else {
      dialogRef.value?.close()
    }
  },
  { immediate: true },
)

function cancel() {
  emit('update:open', false)
}

function submit() {
  if (props.busy) return
  emit('submit', {
    title: title.value.trim(),
    password: password.value,
    allowModify: allowModify.value,
    allowDelete: allowDelete.value,
    allowCreate: allowCreate.value,
  })
}
</script>

<template>
  <AdwDialog ref="dialogRef" :labelledby="headingId" variant="default" @cancel="cancel">
    <HeaderBar>
      <template #start>
        <button type="button" class="btn flat" @click="cancel">{{ t('general.cancel') }}</button>
      </template>
      <template #title>
        <span :id="headingId">{{ t('general.share') }}</span>
      </template>
      <template #end>
        <button type="button" class="btn suggested" :disabled="busy" @click="submit">
          {{ busy ? t('ui.sharing') : t('general.share') }}
        </button>
      </template>
    </HeaderBar>
    <div class="share-dialog-body">
      <BoxedList>
        <label class="field-row">
          <span class="field-label">{{ t('ui.title') }}</span>
          <input v-model="title" class="entry" type="text" :placeholder="t('general.shareTitle')" :aria-label="t('general.shareTitle')" spellcheck="false" />
        </label>
        <label class="field-row">
          <span class="field-label">{{ t('ui.passwordOptional') }}</span>
          <input v-model="password" class="entry" type="password" :placeholder="t('ui.passwordEmptyHint')" :aria-label="t('ui.sharePassword')" autocomplete="new-password" spellcheck="false" />
        </label>
        <SwitchRow v-model="allowModify" :title="t('share.allowModify')" />
        <SwitchRow v-model="allowCreate" :title="t('share.allowCreate')" />
        <SwitchRow v-model="allowDelete" :title="t('share.allowDelete')" />
      </BoxedList>
    </div>
  </AdwDialog>
</template>
