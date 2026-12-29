<script setup>
import { nextTick, ref, watch } from 'vue'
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
      title.value = props.itemName ? `Share ${props.itemName}` : 'Share'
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
        <button type="button" class="btn flat" @click="cancel">Cancel</button>
      </template>
      <template #title>
        <span :id="headingId">Share</span>
      </template>
      <template #end>
        <button type="button" class="btn suggested" :disabled="busy" @click="submit">
          {{ busy ? 'Sharing…' : 'Share' }}
        </button>
      </template>
    </HeaderBar>
    <div class="share-dialog-body">
      <BoxedList>
        <label class="field-row">
          <span class="field-label">Title</span>
          <input v-model="title" class="entry" type="text" placeholder="Share title" aria-label="Share Title" />
        </label>
        <label class="field-row">
          <span class="field-label">Password (optional)</span>
          <input v-model="password" class="entry" type="password" placeholder="Leave empty for no password" aria-label="Share Password" autocomplete="new-password" />
        </label>
        <SwitchRow v-model="allowModify" title="Allow Modifying Files" />
        <SwitchRow v-model="allowCreate" title="Allow Uploading Files" />
        <SwitchRow v-model="allowDelete" title="Allow Deleting Files" />
      </BoxedList>
    </div>
  </AdwDialog>
</template>
