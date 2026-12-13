// Start in parallel with routing. Only pages that need an identity join it.
export default defineNuxtPlugin((app) => {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel('printy-identity')
    channel.onmessage = ({ data }) => {
      if (data === 'changed') window.location.reload()
    }
    app.vueApp.onUnmount(() => channel.close())
  }
  const auth = useAuthStore()
  void auth.initialize().catch(() => { /* a protected guard offers retry */ })
})
