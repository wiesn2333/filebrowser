import { ref, watchEffect } from 'vue'
import { globalVars } from '../config.js'

export const THEMES = [
  { id: 'system', label: 'ui.themeSystem' },
  { id: 'light', label: 'ui.themeLight' },
  { id: 'dark', label: 'ui.themeDark' },
  { id: 'halloween', label: 'ui.halloweenTheme' },
]

// Mirrors the nine Libadwaita named accent colors.
export const ACCENTS = [
  { id: 'blue', label: 'ui.accentBlue', color: '#3584e4' },
  { id: 'teal', label: 'ui.accentTeal', color: '#2190a4' },
  { id: 'green', label: 'ui.accentGreen', color: '#3a944a' },
  { id: 'yellow', label: 'ui.accentYellow', color: '#c88800' },
  { id: 'orange', label: 'ui.accentOrange', color: '#ed5b00' },
  { id: 'red', label: 'ui.accentRed', color: '#e62d42' },
  { id: 'pink', label: 'ui.accentPink', color: '#d56199' },
  { id: 'purple', label: 'ui.accentPurple', color: '#9141ac' },
  { id: 'slate', label: 'ui.accentSlate', color: '#6f8396' },
]

function read(key, fallback) {
  try {
    const value = localStorage.getItem(key)
    if (value !== null) return value
  } catch {
    /* storage can be unavailable in private contexts */
  }
  return fallback
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

const THEME_KEY = 'filebrowser:theme'
const ACCENT_KEY = 'filebrowser:accent'

function backendTheme() {
  if (globalVars.darkMode === 'dark') return 'dark'
  if (globalVars.darkMode === 'light') return 'light'
  return 'system'
}

export function useTheme() {
  const savedTheme = read(THEME_KEY, backendTheme())
  const theme = ref(THEMES.some((t) => t.id === savedTheme) ? savedTheme : 'system')
  const savedAccent = read(ACCENT_KEY, 'blue')
  const accent = ref(ACCENTS.some((a) => a.id === savedAccent) ? savedAccent : 'blue')

  watchEffect(() => {
    const root = document.documentElement
    if (theme.value === 'halloween') {
      root.dataset.theme = 'dark'
      root.classList.add('halloween-theme')
    } else {
      root.classList.remove('halloween-theme')
      if (theme.value === 'system') root.removeAttribute('data-theme')
      else root.dataset.theme = theme.value
    }
    root.dataset.accent = accent.value
    write(THEME_KEY, theme.value)
    write(ACCENT_KEY, accent.value)
  })

  return { theme, accent }
}
