// Consume the fragment before router construction or Telegram script loading.
// This is page memory only, never storage, URL query, or a cookie.
let pending = ''
export function captureInvitation() {
  if (window.location.hash && window.location.pathname === '/') {
    pending = window.location.hash.slice(1)
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }
}
export function takeInvitation() {
  const token = pending
  pending = ''
  return token
}
