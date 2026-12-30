import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router/index.js'
import i18n from './i18n/index.js'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/app.css'
import { initPwaInstall } from './utils/pwaInstall.js'

initPwaInstall()

const app = createApp(App)
app.use(i18n)
app.use(router)
router.isReady().then(() => app.mount('#app'))
