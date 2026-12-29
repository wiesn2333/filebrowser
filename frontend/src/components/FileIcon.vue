<script setup>
import { computed } from 'vue'

import folderIcon from '../assets/adwaita-icons/folder.svg'
import textIcon from '../assets/adwaita-icons/text-x-generic.svg'
import htmlIcon from '../assets/adwaita-icons/text-html.svg'
import scriptIcon from '../assets/adwaita-icons/text-x-script.svg'
import documentIcon from '../assets/adwaita-icons/x-office-document.svg'
import spreadsheetIcon from '../assets/adwaita-icons/x-office-spreadsheet.svg'
import presentationIcon from '../assets/adwaita-icons/x-office-presentation.svg'
import imageIcon from '../assets/adwaita-icons/image-x-generic.svg'
import videoIcon from '../assets/adwaita-icons/video-x-generic.svg'
import audioIcon from '../assets/adwaita-icons/audio-x-generic.svg'
import packageIcon from '../assets/adwaita-icons/package-x-generic.svg'
import modelIcon from '../assets/adwaita-icons/model.svg'
import genericIcon from '../assets/adwaita-icons/application-x-generic.svg'
import executableIcon from '../assets/adwaita-icons/application-x-executable.svg'
import fontIcon from '../assets/adwaita-icons/font-x-generic.svg'

const props = defineProps({
  item: { type: Object, required: true },
  size: { type: [Number, String], default: 24 },
})

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|tiff?|heic|heif|avif|raw|cr2|nef|arw|dng)$/i
const VIDEO_EXT = /\.(mp4|webm|mkv|mov|avi|m4v|ogv|wmv|flv|3gp)$/i
const AUDIO_EXT = /\.(mp3|wav|flac|ogg|oga|m4a|aac|opus|wma|midi?)$/i
const ARCHIVE_EXT = /\.(zip|tar|gz|tgz|bz2|xz|7z|rar|zst|lz|lzma)$/i
const MODEL_EXT = /\.(glb|gltf|obj|stl|ply|fbx|dae|3mf|usdz|usd|vrm|vtk|pcd|xyz|vox)$/i
const FONT_EXT = /\.(ttf|otf|woff2?|eot)$/i
const EXEC_EXT = /\.(exe|msi|appimage|deb|rpm|apk|bin|sh|bat|cmd)$/i
const DOC_EXT = /\.(doc|docx|odt|rtf|pages|pdf|epub|mobi|azw3?)$/i
const SHEET_EXT = /\.(xls|xlsx|ods|numbers)$/i
const SLIDES_EXT = /\.(ppt|pptx|odp|key)$/i
const SCRIPT_EXT = /\.(js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|c|cc|cpp|h|hpp|java|kt|swift|php|pl|lua|r|sql|css|scss|less|json|xml|ya?ml|toml|ini|conf|sh|bash|zsh)$/i

const iconUrl = computed(() => {
  const item = props.item || {}
  if (item.isDir || item.type === 'directory') return folderIcon
  const name = String(item.name || '').toLowerCase()
  const type = String(item.type || '').toLowerCase()

  if (type.startsWith('image/') || IMAGE_EXT.test(name)) return imageIcon
  if (type.startsWith('video/') || VIDEO_EXT.test(name)) return videoIcon
  if (type.startsWith('audio/') || AUDIO_EXT.test(name)) return audioIcon
  if (type === 'model' || MODEL_EXT.test(name)) return modelIcon
  if (type.startsWith('font/') || FONT_EXT.test(name)) return fontIcon
  if (type.includes('zip') || type.includes('archive') || ARCHIVE_EXT.test(name)) return packageIcon
  if (type.includes('html') || /\.(html?|xhtml)$/i.test(name)) return htmlIcon
  if (type.includes('spreadsheet') || type.includes('excel') || SHEET_EXT.test(name) || /\.csv$/i.test(name)) return spreadsheetIcon
  if (type.includes('presentation') || type.includes('powerpoint') || SLIDES_EXT.test(name)) return presentationIcon
  if (type.includes('word') || type.includes('document') || type.includes('pdf') || DOC_EXT.test(name)) return documentIcon
  if (type.includes('executable') || type.includes('x-sharedlib') || EXEC_EXT.test(name)) return executableIcon
  if (type.startsWith('text/') || SCRIPT_EXT.test(name)) {
    if (SCRIPT_EXT.test(name) && !/\.(txt|md|markdown|log)$/i.test(name)) return scriptIcon
    return textIcon
  }
  if (type === 'application/octet-stream' || !type) return genericIcon
  return genericIcon
})
</script>

<template>
  <img
    class="file-type-icon"
    :src="iconUrl"
    :width="size"
    :height="size"
    alt=""
    draggable="false"
  />
</template>
