import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerNaiveComponents } from './services/naiveComponents'
import App from './App.vue'
import router from './router'
import { useAppStore } from './store/app'
import { managedFileLocation } from './services/fileNavigation'
import { installRecoverableLayoutErrorBoundary } from './services/recoverableRuntimeErrors'
import { installSaveShortcutGuard } from './services/saveShortcut'
import { installHorizontalWheelNavigation } from './services/horizontalWheel'
import { installContextMenuPolicy } from './services/contextMenuPolicy'
import { installAppTooltipPolicy } from './services/appTooltipPolicy'
import { OperationTimeoutError, withTimeout } from './services/tauriRuntime'
import { showRuntimeErrorNotice } from './services/runtimeErrorNotice'

declare global {
  interface Window {
    __longeditRecovery?: {
      report(error: unknown): void
      setRuntimeHandler(handler?: (error: unknown) => void): void
      markReady(): void
    }
  }
}

import 'vfonts/Inter.css'
import 'vfonts/FiraCode.css'
import './styles/tokens.scss'
import './styles/themes.scss'
import './styles/motion.scss'
import './styles/vditor-content-themes.scss'
import './styles/display-preferences.scss'
import './styles/workflow-surfaces.scss'
import './styles/workspace-design.scss'

const removeRecoverableLayoutErrorBoundary = installRecoverableLayoutErrorBoundary()
const removeSaveShortcutGuard = installSaveShortcutGuard()
const removeHorizontalWheelNavigation = installHorizontalWheelNavigation()
const removeContextMenuPolicy = installContextMenuPolicy()
const removeAppTooltipPolicy = installAppTooltipPolicy()
const reportRuntimeError = (error: unknown) => showRuntimeErrorNotice(error,
  () => { void router.push({ name: 'Settings', query: { category: 'library' } }).catch(reportRuntimeError) },
  () => { void router.push({ name: 'LibraryMode' }).catch(reportRuntimeError) })
window.__longeditRecovery?.setRuntimeHandler(reportRuntimeError)
import.meta.hot?.dispose(() => {
  removeRecoverableLayoutErrorBoundary()
  removeSaveShortcutGuard()
  removeHorizontalWheelNavigation()
  removeContextMenuPolicy()
  removeAppTooltipPolicy()
  window.__longeditRecovery?.setRuntimeHandler(undefined)
})

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
const store = useAppStore(pinia)

registerNaiveComponents(app)

app.config.errorHandler = (err, _instance, info) => {
  console.error('[Long编辑 Error]', err, '\nInfo:', info)

  queueMicrotask(() => {
    if (window.__longeditRecovery) window.__longeditRecovery.report(err)
    else reportRuntimeError(err)
  })
}

const bootstrap = async () => {
  app.use(router)
  app.mount('#app')
  if (document.querySelector('#app .app-container')) window.__longeditRecovery?.markReady()
  await store.loadConfig()
  try {
    const ready = router.isReady()
    try {
      await withTimeout(ready, 8000, 'router:isReady')
    } catch (cause) {
      if (!(cause instanceof OperationTimeoutError)) throw cause
      // Slow first navigation is recoverable. Keep awaiting the original
      // promise so the initial document is still restored once it resolves.
      const dismiss = reportRuntimeError(new Error('启动仍在进行，请稍候。'))
      try { await ready } finally { dismiss?.() }
    }
    if (router.currentRoute.value.name === 'LibraryMode' && typeof router.currentRoute.value.query.path !== 'string' && store.activeTabId) {
      await router.replace(managedFileLocation(store.activeTabId, router.currentRoute.value.query))
    }
  } catch (cause) {
    console.error('[Long编辑 Bootstrap Recovery]', cause)
    reportRuntimeError(cause)
  }
}

void bootstrap().catch(error => {
  if (window.__longeditRecovery) window.__longeditRecovery.report(error)
  else reportRuntimeError(error)
})
