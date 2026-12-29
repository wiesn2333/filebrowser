import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router/index.js'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/app.css'

const app = createApp(App)
app.use(router)
router.isReady().then(() => app.mount('#app'))
