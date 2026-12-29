import { t as translate } from '../i18n/index.js'

// Only shortcuts that actually work in this prototype are listed.
export function getShortcuts(t = translate) {
  return [
    {
      title: t('ui.generalSection'),
      items: [
        { title: t('ui.preferences'), keys: ['Ctrl', ','] },
        { title: t('ui.keyboardShortcuts'), keys: ['Ctrl', 'Shift', '?'] },
        { title: t('ui.searchFiles'), keys: ['Ctrl', 'Shift', 'F'] },
        { title: t('ui.openMainMenu'), keys: ['F10'] },
        { title: t('ui.closeDialogOrSearch'), keys: ['Esc'] },
      ],
    },
    {
      title: t('general.files'),
      items: [
        { title: t('ui.goBack'), keys: ['Alt', '←'] },
        { title: t('ui.toggleSidebar'), keys: ['Ctrl', 'B'] },
        { title: t('general.rename', { suffix: '' }), keys: ['F2'] },
        { title: t('ui.refreshListing'), keys: ['F4'] },
        { title: t('general.delete', { suffix: '' }), keys: ['Delete'] },
        { title: `${t('ui.viewGrid')} ${t('ui.viewList')}`, keys: ['Ctrl', 'F1–F3'] },
        { title: t('general.help', { suffix: '' }), keys: ['F1'] },
        { title: t('ui.moveBetweenControls'), keys: ['Tab'] },
        { title: t('ui.activateControl'), keys: ['Enter'] },
      ],
    },
  ]
}
