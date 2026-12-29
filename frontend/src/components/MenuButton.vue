<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import { uid } from '../utils/id.js'

const props = defineProps({
  sections: { type: Array, required: true },
  buttonLabel: { type: String, default: '' },
  icon: { type: String, default: 'menu' },
})

const emit = defineEmits(['select'])
const { t } = useI18n()
const effectiveButtonLabel = computed(() => props.buttonLabel || t('ui.mainMenu'))

const rootEl = ref(null)
const buttonEl = ref(null)
const menuEl = ref(null)
const open = ref(false)
const itemEls = ref([])
const menuId = uid('menu')

const indexedSections = computed(() => {
  let index = 0
  return props.sections.map((section) =>
    section.map((item) => ({ ...item, _index: index++ })),
  )
})

function setItemEl(el, index) {
  if (el) itemEls.value[index] = el
  else delete itemEls.value[index]
}

function enabledItems() {
  return itemEls.value.filter((el) => el && !el.disabled)
}

async function openMenu() {
  if (open.value) return
  open.value = true
  await nextTick()
  const items = enabledItems()
  items[0]?.focus()
}

function closeMenu(restoreFocus = true) {
  if (!open.value) return
  open.value = false
  itemEls.value = []
  if (restoreFocus) buttonEl.value?.focus()
}

function toggle() {
  open.value ? closeMenu() : openMenu()
}

function activate(item) {
  if (item.disabled) return
  closeMenu()
  emit('select', item.action, item)
}

function onMenuKeydown(event) {
  const items = enabledItems()
  if (!items.length) return
  const current = items.indexOf(document.activeElement)
  let next = null
  if (event.key === 'ArrowDown') next = current === items.length - 1 ? 0 : current + 1
  else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = items.length - 1
  else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closeMenu()
    return
  } else if (event.key === 'Tab') {
    closeMenu(false)
    return
  }
  if (next !== null) {
    event.preventDefault()
    items[next]?.focus()
  }
}

function onDocumentPointerDown(event) {
  if (!open.value) return
  if (rootEl.value && !rootEl.value.contains(event.target)) closeMenu(false)
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointerDown, true))

defineExpose({ open: openMenu, close: closeMenu, isOpen: () => open.value })
</script>

<template>
  <div ref="rootEl" class="menu-anchor">
    <button
      ref="buttonEl"
      type="button"
      class="icon-button"
      :aria-label="effectiveButtonLabel"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="toggle"
      @keydown.down.prevent="openMenu"
    >
      <AppIcon :name="icon" />
    </button>

    <div
      v-if="open"
      :id="menuId"
      ref="menuEl"
      class="menu-popover"
      role="menu"
      :aria-label="effectiveButtonLabel"
      @keydown="onMenuKeydown"
    >
      <template v-for="(section, sectionIndex) in indexedSections" :key="sectionIndex">
        <div v-if="sectionIndex > 0" class="menu-separator" role="separator" />
        <template v-for="item in section" :key="item.label">
          <a
            v-if="item.href"
            class="menu-item"
            role="menuitem"
            :href="item.href"
            target="_blank"
            rel="noopener noreferrer"
            @click="closeMenu(false)"
          >
            <AppIcon v-if="item.icon" :name="item.icon" />
            <span>{{ item.label }}</span>
          </a>
          <button
            v-else
            :ref="(el) => setItemEl(el, item._index)"
            type="button"
            class="menu-item"
            :class="{ danger: item.danger }"
            role="menuitem"
            :disabled="item.disabled"
            @click="activate(item)"
          >
            <AppIcon v-if="item.icon" :name="item.icon" />
            <span>{{ item.label }}</span>
          </button>
        </template>
      </template>
    </div>
  </div>
</template>
