<script setup>
import { computed } from 'vue'

import add from '../icons/add.svg'
import appearance from '../icons/appearance.svg'
import applicationsSystem from '../icons/applications-system.svg'
import audioXGeneric from '../icons/audio-x-generic.svg'
import avatarDefault from '../icons/avatar-default.svg'
import back from '../icons/back.svg'
import check from '../icons/check.svg'
import close from '../icons/close.svg'
import completed from '../icons/completed.svg'
import dialogError from '../icons/dialog-error.svg'
import dialogInformation from '../icons/dialog-information.svg'
import dialogWarning from '../icons/dialog-warning.svg'
import documentNew from '../icons/document-new.svg'
import documentOpen from '../icons/document-open.svg'
import documentSave from '../icons/document-save.svg'
import documentSend from '../icons/document-send.svg'
import documentEdit from '../icons/document-edit.svg'
import editCopy from '../icons/edit-copy.svg'
import folderDownload from '../icons/folder-download.svg'
import goJump from '../icons/go-jump.svg'
import down from '../icons/down.svg'
import driveHarddisk from '../icons/drive-harddisk.svg'
import editDelete from '../icons/edit-delete.svg'
import emblemSystem from '../icons/emblem-system.svg'
import folder from '../icons/folder.svg'
import folderNew from '../icons/folder-new.svg'
import folderSavedSearch from '../icons/folder-saved-search.svg'
import goNext from '../icons/go-next.svg'
import goPrevious from '../icons/go-previous.svg'
import help from '../icons/help.svg'
import imageXGeneric from '../icons/image-x-generic.svg'
import info from '../icons/info.svg'
import keyboard from '../icons/keyboard.svg'
import list from '../icons/list.svg'
import listDragHandle from '../icons/list-drag-handle.svg'
import mediaPlaybackStart from '../icons/media-playback-start.svg'
import listAdd from '../icons/list-add.svg'
import listRemove from '../icons/list-remove.svg'
import mailSend from '../icons/mail-send.svg'
import menu from '../icons/menu.svg'
import networkServer from '../icons/network-server.svg'
import next from '../icons/next.svg'
import offline from '../icons/offline.svg'
import openMenu from '../icons/open-menu.svg'
import viewMoreHorizontal from '../icons/view-more-horizontal.svg'
import panDown from '../icons/pan-down.svg'
import panEnd from '../icons/pan-end.svg'
import panUp from '../icons/pan-up.svg'
import preferences from '../icons/preferences.svg'
import preferencesSystem from '../icons/preferences-system.svg'
import search from '../icons/search.svg'
import sidebarShow from '../icons/sidebar-show.svg'
import star from '../icons/star.svg'
import starFilled from '../icons/star-filled.svg'
import starred from '../icons/starred.svg'
import systemSearch from '../icons/system-search.svg'
import systemUsers from '../icons/system-users.svg'
import textXGeneric from '../icons/text-x-generic.svg'
import trash from '../icons/trash.svg'
import undo from '../icons/undo.svg'
import userHome from '../icons/user-home.svg'
import utilitiesTerminal from '../icons/utilities-terminal.svg'
import videoXGeneric from '../icons/video-x-generic.svg'
import viewGrid from '../icons/view-grid.svg'
import viewReveal from '../icons/view-reveal.svg'
import viewConceal from '../icons/view-conceal.svg'
import viewFilter from '../icons/view-filter.svg'
import viewList from '../icons/view-list.svg'
import viewRefresh from '../icons/view-refresh.svg'
import windowClose from '../icons/window-close.svg'
import zoomIn from '../icons/zoom-in.svg'
import zoomOut from '../icons/zoom-out.svg'

// Real Adwaita symbolic icons (see icons/README.md); rendered as CSS masks
// so they inherit currentColor like GTK symbolic icons.
const ICONS = {
  add,
  appearance,
  'applications-system': applicationsSystem,
  'audio-x-generic': audioXGeneric,
  'avatar-default': avatarDefault,
  back,
  check,
  close,
  'circle-check': completed,
  completed,
  'dialog-error': dialogError,
  'dialog-information': dialogInformation,
  'dialog-warning': dialogWarning,
  'document-new': documentNew,
  'document-open': documentOpen,
  'document-save': documentSave,
  'document-send': documentSend,
  'document-edit': documentEdit,
  'edit-copy': editCopy,
  'folder-download': folderDownload,
  'go-jump': goJump,
  down,
  'drive-harddisk': driveHarddisk,
  'edit-delete': editDelete,
  'emblem-system': emblemSystem,
  folder,
  'folder-new': folderNew,
  'folder-saved-search': folderSavedSearch,
  'go-next': goNext,
  'go-previous': goPrevious,
  help,
  'image-x-generic': imageXGeneric,
  info,
  keyboard,
  list,
  'list-drag-handle': listDragHandle,
  'list-add': listAdd,
  'list-remove': listRemove,
  'media-playback-start': mediaPlaybackStart,
  'mail-send': mailSend,
  menu,
  'network-server': networkServer,
  next,
  offline,
  'open-menu': openMenu,
  'view-more-horizontal': viewMoreHorizontal,
  'pan-down': panDown,
  'pan-end': panEnd,
  'pan-up': panUp,
  preferences,
  'preferences-system': preferencesSystem,
  search,
  'sidebar-show': sidebarShow,
  star,
  'star-filled': starFilled,
  starred,
  'system-search': systemSearch,
  'system-users': systemUsers,
  'text-x-generic': textXGeneric,
  tasks: list,
  trash,
  undo,
  'user-home': userHome,
  'utilities-terminal': utilitiesTerminal,
  'video-x-generic': videoXGeneric,
  'view-grid': viewGrid,
  'view-reveal': viewReveal,
  'view-conceal': viewConceal,
  'view-filter': viewFilter,
  'view-list': viewList,
  'view-refresh': viewRefresh,
  'window-close': windowClose,
  'zoom-in': zoomIn,
  'zoom-out': zoomOut,
  'chevron-down': down,
  'chevron-right': next,
  palette: appearance,
}

const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 16 },
})

const url = computed(() => ICONS[props.name] ?? ICONS['dialog-information'])
const style = computed(() => {
  const px = `${props.size}px`
  const mask = `url("${url.value}")`
  return {
    width: px,
    height: px,
    WebkitMaskImage: mask,
    maskImage: mask,
  }
})
</script>

<template>
  <span class="icon" :style="style" aria-hidden="true"></span>
</template>
