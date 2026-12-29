import { onUnmounted, watch } from 'vue'
import type { paths } from '../record-api'

export function usePresenceHeartbeat(signedIn: () => boolean, onSessionChange: () => void) {
  const logout = new BroadcastChannel('rodnik-logout')
  onUnmounted(() => logout.close())

  watch(signedIn, (active, _, onCleanup) => {
    if (!active) return
    let current = true
    const timer = window.setInterval(send, 300_000)
    function stop() {
      current = false
      window.clearInterval(timer)
      logout.onmessage = null
    }
    async function send() {
      try {
        const response = await fetch('/api/access/heartbeat' satisfies keyof paths, {
          method: 'POST', headers: { 'X-Rodnik': '1' },
        })
        if (current && response.status === 401) onSessionChange()
      } catch {
        // После сетевого сбоя повторим в обычный срок.
      }
    }
    logout.onmessage = onSessionChange
    onCleanup(stop)
    void send()
  })
  return (event: 'login' | 'logout') => logout.postMessage(event)
}
