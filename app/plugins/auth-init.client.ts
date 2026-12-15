// Start in parallel with routing. Only pages that need an identity join it.
import { listenForAuthChanges } from '~/shared/auth-sync'

export default defineNuxtPlugin((app) => {
  // Reload only when another tab changed identity; never on our own login/logout.
  const stopListening = listenForAuthChanges(() => window.location.reload())
  app.vueApp.onUnmount(stopListening)
  const auth = useAuthStore()
  void auth.initialize().catch(() => { /* a protected guard offers retry */ })
})
