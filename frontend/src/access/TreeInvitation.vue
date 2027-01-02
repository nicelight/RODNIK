<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { bindTelegramBack } from './telegramBack'
import { t } from 'i18next'
import type { components, operations } from '../record-api'
import { invitationProblemKey, reportInvitationIssue } from './invitationIssues'
import InvitationFeedback from './InvitationFeedback.vue'
const props = defineProps<{ token: string }>()
const emit = defineEmits<{ close: []; expired: [key?: string]; accepted: [] }>()
const preview = ref<components['schemas']['InvitationPreview']>()
const error = ref('')
const feedbackKey = ref('')
const busy = ref(false)
const uncertain = ref(false)
let active = true
onBeforeUnmount(() => { active = false; preview.value = undefined })
const male = new Set(['father','son','grandfather','grandson','brother','husband'])
const female = new Set(['mother','daughter','grandmother','granddaughter','sister','wife'])
const known = (role: string) => male.has(role) || female.has(role)
const question = computed(() => {
  const data = preview.value
  if (!data) return ''
  const { inviterName, inviterRole, recipientRole } = data
  if (inviterName && inviterRole && recipientRole && known(inviterRole) && known(recipientRole)) {
    const who = t('invitationRole_' + inviterRole) + ' ' + inviterName
    return t('invitationQuestion', { who, question: t(male.has(inviterRole) ? 'invitationMaleQuestion' : 'invitationFemaleQuestion', { role: t('invitationTarget_' + recipientRole) }) })
  }
  return inviterName ? t('invitationNamed', {name:inviterName}) : t('invitationUnknown')
})
async function load() {
  if (busy.value) return
  busy.value = true
  preview.value = undefined
  error.value = ''
  feedbackKey.value = ''
  try {
    const response = await fetch('/api/tree/invitations/preview', {
      method: 'POST', cache:'no-store',
      headers:{'X-Rodnik':'1','Content-Type':'application/json'},
      body:JSON.stringify({token:props.token}),
    })
    if (!active) return
    if (response.status === 401) return await expire(response)
    if (response.status !== 200) {
      const key = await invitationProblemKey(response)
      if (active) feedbackKey.value = key
      error.value = response.status === 409 ? t('invitationAlreadyMember') : response.status === 403 || response.status === 400 ? t('invitationInvalid') : t('invitationRetry')
      return
    }
    const result = await response.json()
    if (active) preview.value = result
  } catch {
    const key = await reportInvitationIssue('preview','client_network')
    if (active) {feedbackKey.value=key;error.value = t('invitationRetry')}
  } finally { busy.value = false }
}
// A lost accept response is not a reason to replay the mutation. Verify
// membership through the ordinary session-scoped tree read first.
async function checkMembership() {
  uncertain.value = true
  preview.value = undefined
  try {
    const response = await fetch('/api/tree', { cache: 'no-store' })
    if (!active) return
    if (response.status === 401) return await expire(response)
    if (response.status !== 200) throw new Error()
    const data: operations['readTree']['responses'][200]['content']['application/json'] = await response.json()
    if (!active) return
    uncertain.value = false
    if (data.tree) return emit('accepted')
    error.value = t('invitationAcceptRetry')
  } catch {
    if (active) error.value = t('invitationCheckRetry')
  }
}
async function checkAgain() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await checkMembership() } finally { busy.value = false }
}
async function accept() {
  if (busy.value || !preview.value || uncertain.value) return
  busy.value = true
  error.value = ''
  feedbackKey.value = ''
  try {
    const body: operations['acceptInvitation']['requestBody']['content']['application/json'] = { token: props.token }
    const response = await fetch('/api/tree/invitations/accept', {
      method: 'POST', cache: 'no-store',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!active) return
    if (response.status === 200) return emit('accepted')
    if (response.status === 401) return await expire(response)
    const key=await invitationProblemKey(response)
    if (!active) return
    feedbackKey.value=key
    preview.value = undefined
    if (response.status === 409) error.value = t('invitationAlreadyMember')
    else if (response.status === 400 || response.status === 403) error.value = t('invitationInvalid')
    else await checkMembership()
  } catch {
    const key=await reportInvitationIssue('accept','client_network')
    if (active) {feedbackKey.value=key;await checkMembership()}
  } finally { busy.value = false }
}
async function expire(response:Response) {
  preview.value=undefined
  feedbackKey.value=''
  const key=await invitationProblemKey(response)
  if(active) emit('expired',key)
}
function close() { if(busy.value&&preview.value)return; void reportInvitationIssue('close','closed'); emit('close') }
let releaseBack:(()=>void)|undefined
function bindBack() {
  releaseBack?.()
  releaseBack=undefined
  if(active&&!document.querySelector('dialog[open]')) releaseBack=bindTelegramBack(()=>{
    if(!history.state?.settings&&!document.querySelector('dialog[open]'))close()
  })
}
function invitationPop(){void nextTick(bindBack)}
function invitationEscape(event:KeyboardEvent){
  if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]')){
    event.preventDefault()
    close()
  }
}
onMounted(()=>{
  void load()
  void nextTick(bindBack)
  window.addEventListener('keydown',invitationEscape)
  window.addEventListener('popstate',invitationPop)
})
onBeforeUnmount(()=>{
  releaseBack?.()
  window.removeEventListener('keydown',invitationEscape)
  window.removeEventListener('popstate',invitationPop)
})
</script>
<template>
  <article :aria-label="t('invitationHeading')" class="invitation-preview">
    <template v-if="preview">
      <div class="invitation-portrait">
        <img v-if="preview.thumbnailUrl" :src="preview.thumbnailUrl" :alt="t('invitationPortrait')" referrerpolicy="no-referrer">
        <span v-else aria-hidden="true"></span>
      </div>
      <p>{{ question }}</p>
      <button :disabled="busy" type="button" @click="accept">{{ t('invitationAccept') }}</button>
    </template>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else>{{ t('waiting') }}</p>
    <button v-if="uncertain && error" :disabled="busy" type="button" @click="checkAgain">{{ t('invitationCheck') }}</button>
    <button v-else-if="error === t('invitationRetry') || error === t('invitationAcceptRetry')" :disabled="busy" type="button" @click="load">{{ t('retry') }}</button>
    <InvitationFeedback v-if="feedbackKey && error" :key="feedbackKey" :feedback-key="feedbackKey" />
    <button :disabled="busy && !!preview" type="button" @click="close">{{ t('invitationClosed') }}</button>
  </article>
</template>
<style scoped>
.invitation-preview { display: grid; justify-items: center; gap: .62em; }
.invitation-portrait { width: 88px; aspect-ratio: 1; border-radius: 50%; border: 2px solid var(--accent); background: #173b49; overflow: hidden; }
.invitation-portrait img { width: 100%; height: 100%; object-fit: cover; }
.invitation-preview p { max-width: 38ch; background: #071925e6; padding: .8em 1em; border-radius: 1em; }
.invitation-preview button { background: var(--accent); color: #071925; font: inherit; border: 0; padding: .62em 1.3em; border-radius: 3em; cursor: pointer; }
</style>
