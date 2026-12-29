import { onUnmounted, watch } from 'vue'
import type { paths } from '../record-api'

export function usePresenceHeartbeat(signedIn: () => boolean) {
  const logout = new BroadcastChannel('rodnik-logout')
  onUnmounted(() => logout.close())

  watch(signedIn, (active, _, onCleanup) => {
    if (!active) return
    const timer = window.setInterval(send, 300_000)
    function stop() {
      window.clearInterval(timer)
      logout.onmessage = null
    }
    async function send() {
      try {
        const response = await fetch('/api/access/heartbeat' satisfies keyof paths, {
          method: 'POST', headers: { 'X-Rodnik': '1' },
        })
        if (response.status === 401) window.clearInterval(timer)
      } catch {
        // После сетевого сбоя повторим в обычный срок.
      }
    }
    logout.onmessage = stop
    onCleanup(stop)
    void send()
  })
  return () => logout.postMessage('logout')
}
