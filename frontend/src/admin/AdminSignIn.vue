<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import AccountList from './AccountList.vue'
import InvitationIssues from './InvitationIssues.vue'
import { t } from 'i18next'
import type { components, operations, paths } from '../record-api'

type Credentials = operations['signInAdmin']['requestBody']['content']['application/json']
const admin = '/api/access/admin' satisfies keyof paths
const logout = '/api/access/logout' satisfies keyof paths
const login = ref('')
const password = ref('')
const counts = ref<components['schemas']['AccountCounts']>()
const busy = ref(true)
const message = ref('')
const logoutUnknown = ref(false)

const logoutChannel = new BroadcastChannel('rodnik-logout')
let revision = 0

function clearSession() {
  revision++
  counts.value = undefined
  message.value = ''
  logoutUnknown.value = false
}
logoutChannel.onmessage = clearSession

async function check(checkingLogout = false) {
  const current = ++revision
  try {
    const response = await fetch('/api/access/admin/counts' satisfies keyof paths)
    if (![200, 401, 403].includes(response.status)) throw new Error()
    const result = response.status === 200 ? await response.json() : undefined
    // Выход в другой вкладке мог произойти, пока загружалась сводка.
    if (current !== revision) return
    counts.value = result
    if (checkingLogout) {
      logoutUnknown.value = false
      message.value = result ? t('logoutFailed') : ''
      if (!result) logoutChannel.postMessage('logout')
    }
  } catch {
    if (current !== revision) return
    clearSession()
    logoutUnknown.value = checkingLogout
    message.value = t(checkingLogout ? 'logoutUnknown' : 'unavailable')
  }
}

function onFocus() {
  if (counts.value && !busy.value) void check()
}

async function submit() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  if (logoutUnknown.value) {
    await check(true)
    busy.value = false
    return
  }
  const leaving = counts.value
  if (leaving) {
    clearSession()
    login.value = ''
  }
  const current = revision
  try {
    const credentials: Credentials = { login: login.value, password: password.value }
    password.value = ''
    const response = await fetch(leaving ? logout : admin, {
      method: 'POST',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: leaving ? undefined : JSON.stringify(credentials),
    })
    if (current !== revision) return
    if (leaving && [204, 401, 403].includes(response.status)) {
      clearSession()
      logoutChannel.postMessage('logout')
    } else if (response.status === 401) {
      message.value = t('invalidCredentials')
    } else if (response.status === 204) {
      logoutChannel.postMessage('login')
      await check()
      if (current + 1 === revision && !counts.value) message.value = t('unavailable')
    } else throw new Error()
  } catch {
    if (current !== revision) return
    if (leaving) await check(true)
    else message.value = t('unavailable')
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  window.addEventListener('focus', onFocus)
  await check()
  busy.value = false
})

onBeforeUnmount(() => {
  window.removeEventListener('focus', onFocus)
  clearSession()
  logoutChannel.close()
})
</script>

<template>
  <section aria-live="polite">
    <h2>{{ t(counts ? 'statistics' : 'adminSignIn') }}</h2>
    <p v-if="message" role="alert">{{ message }}</p>
    <AccountList v-if="counts" :counts="counts" @denied="clearSession" />
    <InvitationIssues v-if="counts" @denied="clearSession" />
    <button v-if="counts" :disabled="busy" @click="submit">{{ t('signOut') }}</button>
    <button v-else-if="logoutUnknown" :disabled="busy" @click="submit">{{ t('retry') }}</button>
    <form v-else @submit.prevent="submit">
      <label>{{ t('login') }}<input v-model="login" autocomplete="username" required></label>
      <label>{{ t('password') }}<input v-model="password" type="password" autocomplete="current-password" required></label>
      <button :disabled="busy">{{ t(busy ? 'waiting' : 'enter') }}</button>
    </form>
  </section>
</template>

<style scoped>
section, form, label { display: grid; gap: .62em }
section {
  align-self: center;
  margin: 1em auto;
  width: min(18em, 90vw);
  box-sizing: border-box;
  padding: 1em;
  background: #071925ed;
  font: 400 var(--text)/var(--leading) 'IBM Plex Sans', sans-serif;
  border-radius: 1em;
}
label { gap: .24em; min-width: 0 }
h2, p { margin: 0 }
h2 { font: 500 1.24em/1.24 'IBM Plex Serif', serif }
input, button { font: inherit; padding: .5em .75em; border: 0; border-radius: .5em; color: #071925 }
input { min-width: 0; background: #fff7e8 }
button { margin-top: .38em; cursor: pointer; background: #f5d49c; border-radius: 3em }
button:hover { background: #ffe8c4 }
:focus-visible { outline: 3px solid white; outline-offset: 4px }
</style>
