<script setup lang="ts">
import UserSettings from './UserSettings.vue'
import type { TelegramBackButton } from './telegramBack'
import StageSignIn from './StageSignIn.vue'
import FamilyTree from '../tree/FamilyTree.vue'
import TreeInvitation from './TreeInvitation.vue'
import InvitationFeedback from './InvitationFeedback.vue'
import { captureInvitation, takeInvitation } from './invitationToken'
import { invitationProblemKey, reportInvitationIssue } from './invitationIssues'
import { usePresenceHeartbeat } from './presenceHeartbeat'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from 'i18next'
import type { operations, paths } from '../record-api'

type Attempt = operations['beginTelegram']['responses'][200]['content']['application/json']
type Proof = operations['confirmTelegram']['requestBody']['content']['application/json']
type Registration = operations['registerTelegram']['requestBody']['content']['application/json']
type Login = {
  auth(options: { client_id: number; nonce: string; scope: string[] },
       callback: (result?: { id_token?: string }) => void): void
}
declare global {
  interface Window { Telegram?: { Login?: Login; WebApp?: { BackButton?: TelegramBackButton; initData?: string } } }
}

const props = defineProps<{ stage?: boolean }>()
const screen = ref<'waiting' | 'login' | 'warning' | 'account' | 'changed' | 'retry' | 'leaving' | 'logoutUnknown'>('waiting')
const invitationToken = ref(takeInvitation())
const feedbackKey = ref('')
let loginRevision=0
let active=true
const current=(revision:number)=>active&&revision===loginRevision
function beginAction(preserveFeedback=false) {
  if(!preserveFeedback) feedbackKey.value=''
  return ++loginRevision
}
function discardInvitation() {
  invitationToken.value = ''
  if(history.state?.invitationLayer) history.replaceState({...history.state,invitationLayer:false},'')
  beginAction()
}
function closeInvitation() {
  if(history.state?.invitationLayer) history.back()
  else discardInvitation()
}
watch([screen,invitationToken],([current,token])=>{
  if(current==='account'&&token&&!history.state?.invitationLayer)history.pushState({...history.state,invitationLayer:true},'')
})
onBeforeUnmount(()=>{active=false;discardInvitation()})
async function failedLogin(revision:number,response?:Response){
  if(!current(revision))return false
  const token=invitationToken.value
  if(!token)return true
  const key=response ? await invitationProblemKey(response) : await reportInvitationIssue('login','client_network')
  if(!current(revision)||token!==invitationToken.value)return false
  feedbackKey.value=key
  return true
}
async function showLoginFailure(revision:number,response?:Response){
  if(await failedLogin(revision,response)&&current(revision))screen.value='retry'
}
function clearProfileAddress() {
  const url = new URL(location.href)
  url.searchParams.delete('treeId')
  url.searchParams.delete('cardId')
  history.replaceState({ ...history.state, profileHistory: false }, '', url.pathname + url.search + url.hash)
}
function sessionChanged(feedback?: Promise<string>) {
  clearProfileAddress()
  discardInvitation()
  message.value = ''
  screen.value = 'changed'
  const revision = loginRevision
  void feedback?.then(key => { if (current(revision)) feedbackKey.value = key })
}
const notifySession = usePresenceHeartbeat(() => screen.value === 'account', () => {
  if (screen.value === 'account' || screen.value === 'leaving' || screen.value === 'logoutUnknown') sessionChanged()
})
const message = ref('')
const ageConfirmed = ref(false)
let attempt: Attempt

function post(path: keyof paths, body?: Proof | Registration) {
  return fetch(path, {
    method: 'POST',
    headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json', ...(invitationToken.value ? {'X-Rodnik-Invitation':'1'} : {}) },
    body: JSON.stringify(body),
  })
}

async function prepare(preserveFeedback=false, checkingLogout=false) {
  const revision=beginAction(preserveFeedback)
  ageConfirmed.value = false
  screen.value = checkingLogout ? 'leaving' : 'waiting'
  message.value = ''
  try {
    const session = await fetch('/api/access/session')
    if(!current(revision))return
    if (session.status === 204) {
      if (checkingLogout) message.value = t('logoutFailed')
      feedbackKey.value=''
      screen.value = 'account'
      return
    }
    if (session.status !== 401) throw new Error()
    if (checkingLogout) {
      notifySession('logout')
      checkingLogout = false
    }
    if (props.stage) {
      screen.value = 'login'
      return
    }
    const response = await post('/api/access/telegram')
    if(!current(revision))return
    if (!response.ok) {await showLoginFailure(revision,response);return}
    const next = await response.json()
    if(!current(revision))return
    attempt = next
    if (!window.Telegram?.Login) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script')
        script.src = 'https://oauth.telegram.org/js/telegram-login.js'
        script.onload = () => resolve()
        script.onerror = reject
        document.head.append(script)
      })
    }
    if(!current(revision))return
    if (!window.Telegram?.Login) throw new Error()
    screen.value = 'login'
  } catch {
    if (checkingLogout && current(revision)) {
      screen.value = 'logoutUnknown'
      return
    }
    await showLoginFailure(revision)
  }
}

async function cancel() {
  const revision=beginAction()
  screen.value = 'waiting'
  try {
    const response = await post('/api/access/telegram/cancel')
    if(!current(revision))return
    if (!response.ok) {await showLoginFailure(revision,response);return}
    if (invitationToken.value) void reportInvitationIssue('login','cancelled')
    await prepare()
    if(current(revision+1))message.value = t('cancelled')
  } catch {
    await showLoginFailure(revision)
  }
}

async function complete(action: Promise<Response>) {
  const revision=beginAction()
  screen.value = 'waiting'
  message.value = ''
  try {
    const response = await action
    if(!current(revision))return
    if (response.status === 202) {
      ageConfirmed.value = false
      screen.value = 'warning'
    }
    else if (response.status === 204) {
      notifySession('login')
      screen.value = 'account'
    } else await showLoginFailure(revision,response)
  } catch {
    await showLoginFailure(revision)
  }
}

async function login() {
  const revision=beginAction()
  screen.value = 'waiting'
  message.value = ''
  try {
    // Keep the SDK call synchronous in the click handler (popup activation).
    // Its callback and any delayed issue report belong to this attempt alone.
    window.Telegram!.Login!.auth({
      client_id: attempt.clientId, nonce: attempt.nonce, scope: ['profile'],
    }, result => {
      if(!current(revision))return
      if (!result?.id_token) return void cancel()
      void complete(post('/api/access/telegram/confirm', { idToken: result.id_token }))
    })
  } catch {
    // Do not expose Retry while a failed attempt's feedback key is pending.
    await showLoginFailure(revision)
  }
}

async function logout() {
  clearProfileAddress()
  discardInvitation()
  const revision=loginRevision
  message.value = ''
  screen.value = 'leaving'
  try {
    const response = await post('/api/access/logout')
    if(!current(revision))return
    if (!response.ok && response.status !== 401) throw new Error()
    notifySession('logout')
    await prepare()
  } catch {
    if(!current(revision))return
    await prepare(false, true)
  }
}

async function invitationExpired(key?:string) {
  discardInvitation()
  feedbackKey.value=key ?? ''
  const revision=loginRevision+1
  await prepare(true)
  if(current(revision))message.value=t('sessionChanged')
}
function reopenInvitation() {
  captureInvitation()
  const token = takeInvitation()
  if (!token) {
    if(invitationToken.value && screen.value==='account' && !history.state?.invitationLayer)discardInvitation()
    return
  }
  // The newly entered same-document fragment already created a Back entry.
  if(screen.value==='account')history.replaceState({...history.state,invitationLayer:true},'')
  // A fresh preview checks the session itself. Keep the active heartbeat.
  const signedIn = screen.value === 'account'
  invitationToken.value = token
  if (!signedIn) void prepare()
}

onMounted(() => {
  // Consume same-document fragments before Vue Router records the URL.
  window.addEventListener('popstate', reopenInvitation, true)
  void prepare()
})
onBeforeUnmount(() => window.removeEventListener('popstate', reopenInvitation, true))
</script>

<template>
  <section aria-live="polite">
    <p v-if="message">{{ message }}</p>
    <StageSignIn v-if="stage && screen === 'login'" @signed-in="beginAction(); notifySession('login'); screen = 'account'" />
    <button v-else-if="screen === 'login'" @click="login">{{ t('signIn') }}</button>
    <template v-else-if="screen === 'warning'">
      <p>{{ t('warning') }}</p>
      <label class="age-confirmation">
        <input v-model="ageConfirmed" type="checkbox" />
        {{ t('ageConfirmed') }}
      </label>
      <button :disabled="!ageConfirmed" @click="complete(post('/api/access/telegram/register', { nonce: attempt.nonce, ageConfirmed }))">
        {{ t('register') }}
      </button>
      <button class="secondary" @click="cancel">{{ t('cancel') }}</button>
    </template>
    <template v-else-if="screen === 'account'">
      <TreeInvitation v-if="invitationToken" :key="invitationToken" :token="invitationToken" @close="closeInvitation" @accepted="discardInvitation" @expired="invitationExpired" />
      <FamilyTree :suspended="!!invitationToken" @changed="sessionChanged" />
      <UserSettings @logout="logout" @expired="invitationExpired" />
    </template>
    <template v-else-if="screen === 'logoutUnknown'">
      <p role="alert">{{ t('logoutUnknown') }}</p>
      <button @click="prepare(false, true)">{{ t('retry') }}</button>
    </template>
    <template v-else-if="screen === 'changed'">
      <p>{{ t('sessionChanged') }}</p>
      <button @click="prepare()">{{ t('retry') }}</button>
    </template>
    <template v-else-if="screen === 'retry'">
      <p>{{ t('unavailable') }}</p>
      <button @click="prepare()">{{ t('retry') }}</button>
    </template>
    <p v-else>{{ t('waiting') }}</p>
    <InvitationFeedback v-if="feedbackKey && screen !== 'waiting' && screen !== 'account'" :key="feedbackKey" :feedback-key="feedbackKey" />
    <a v-if="!invitationToken && (screen === 'login' || screen === 'retry')" :href="stage ? '/' : '/stage'">
      {{ t(stage ? 'signIn' : 'stageSignIn') }}
    </a>
  </section>
</template>

<style scoped>
section {
  align-self: end;
  display: grid;
  justify-items: center;
  gap: .62em;
  margin: 0 1rem clamp(0px, 5vh, 55px);
  font: 400 var(--text)/var(--leading) 'IBM Plex Sans', sans-serif;
  text-align: center;
}
a { color: #fff7e8; text-underline-offset: .2em }
p {
  background: #071925e6;
  max-width: 38ch;
  margin: 0;
  padding: .8em 1em;
  border-radius: 1em;
}
button {
  background: #f5d49c;
  color: #071925;
  font: inherit;
  border: 1px solid transparent;
  padding: .62em 1.3em;
  border-radius: 3em;
  cursor: pointer;
}
button:hover { background: #ffe8c4 }
button:disabled { opacity: .65; cursor: default }
.age-confirmation {
  display: flex;
  align-items: center;
  gap: .5em;
  background: #071925e6;
  padding: .5em .8em;
  border-radius: 1em;
  cursor: pointer;
}
.age-confirmation input { inline-size: 1.1em; block-size: 1.1em; accent-color: #f5d49c }
.age-confirmation input:focus-visible { outline: 3px solid white; outline-offset: 2px }
button.secondary { background: #071925cc; color: #fff7e8; border-color: #bdcdd4 }
button.secondary:hover { background: #102737 }
button:focus-visible { outline: 3px solid white; outline-offset: 4px }
@media (max-height: 740px) { section { margin-bottom: 0 } }
</style>
