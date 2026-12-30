<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from 'i18next'
import type { operations } from '../record-api'
import { invitationProblemKey, reportInvitationIssue } from '../access/invitationIssues'
import InvitationFeedback from '../access/InvitationFeedback.vue'

const props = defineProps<{ treeId: string; cardId: string; cardName: string; busy: boolean }>()
const emit = defineEmits<{ expired: [key?: string] }>()
const message = ref('')
const link = ref('')
const error = ref('')
const feedbackKey = ref('')
const pending = ref(false)
const copied = ref(false)
const ownIds = ref<string[]>([])
const issuedId = ref('')
const listing = ref(false)
const revokePending = ref(false)
let active = true
onBeforeUnmount(() => { active = false })
async function loadInvitations() {
  listing.value = true
  try {
    const query = new URLSearchParams({ treeId: props.treeId, cardId: props.cardId })
    const response = await fetch('/api/access/invitations?' + query, { cache: 'no-store' })
    if (!active) return
    if (response.status === 401) return emit('expired')
    if (response.status !== 200) {
      error.value = t('invitationListUnavailable')
      return
    }
    const ids: operations['listInvitations']['responses'][200]['content']['application/json'] = await response.json()
    if (active) {
      ownIds.value = ids
      if (error.value === t('invitationListUnavailable')) error.value = ''
    }
  } catch {
    if (active) error.value = t('invitationListUnavailable')
  } finally { listing.value = false }
}
onMounted(loadInvitations)
async function revoke(id: string) {
  if (pending.value || revokePending.value || props.busy || listing.value) return
  revokePending.value = true
  error.value = ''
  feedbackKey.value = ''
  try {
    const body: operations['revokeInvitation']['requestBody']['content']['application/json'] = { id }
    const response = await fetch('/api/access/invitations/revoke', {
      method: 'POST', cache: 'no-store',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!active) return
    if (response.status === 401) return await expire(response)
    if (response.status !== 204) {
      const key=await invitationProblemKey(response)
      if (!active) return
      feedbackKey.value=key
      error.value = t('invitationRevokeUnavailable')
      // A concurrent acceptance/revoke can make this listing stale.
      await loadInvitations()
      if (issuedId.value && !ownIds.value.includes(issuedId.value)) clearIssued()
      return
    }
    ownIds.value = ownIds.value.filter(item => item !== id)
    if (id === issuedId.value) clearIssued()
  } catch {
    const key=await reportInvitationIssue('revoke','client_network')
    if (active) {feedbackKey.value=key;error.value = t('invitationRevokeUnavailable')}
  } finally { revokePending.value = false }
}
function clearIssued() {
  issuedId.value = ''
  message.value = ''
  link.value = ''
  copied.value = false
}
async function invite() {
  if (pending.value || props.busy || message.value || listing.value || revokePending.value) return
  pending.value = true
  error.value = ''
  feedbackKey.value = ''
  try {
    const body: operations['createInvitation']['requestBody']['content']['application/json'] = { treeId: props.treeId, cardId: props.cardId }
    const response = await fetch('/api/tree/invitations', {
      method: 'POST', cache: 'no-store',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!active) return
    if (response.status === 401) return await expire(response)
    if (response.status !== 201) {
      const key=await invitationProblemKey(response)
      if (!active) return
      feedbackKey.value=key
      error.value = t(response.status === 403 ? 'inviteDenied' : 'inviteUnavailable')
      return
    }
    const { id, token }: operations['createInvitation']['responses'][201]['content']['application/json'] = await response.json()
    if (!active) return
    issuedId.value = id
    ownIds.value.push(id)
    const url = new URL('/', window.location.origin)
    url.hash = token
    link.value = url.toString()
    message.value = t('inviteText', { id, link: link.value, interpolation: { escapeValue: false } })
  } catch {
    const key=await reportInvitationIssue('issue','client_network')
    if (active) {feedbackKey.value=key;error.value = t('inviteUnavailable')}
  } finally { pending.value = false }
}
async function expire(response:Response){
  clearIssued();ownIds.value=[];feedbackKey.value=''
  const key=await invitationProblemKey(response)
  if(active) emit('expired',key)
}
async function copy() {
  copied.value = false
  try {
    await navigator.clipboard.writeText(message.value)
    copied.value = true
  } catch {
    error.value = t('inviteManualCopy')
  }
}
</script>
<template>
  <section :aria-label="t('inviteRelative')">
    <strong>{{ t('inviteFor', { name: cardName }) }}</strong>
    <button v-if="!message" type="button" :disabled="busy || pending || listing || revokePending" @click="invite">{{ t('inviteRelative') }}</button>
    <template v-else>
      <label>{{ t('inviteMessage') }}
        <textarea rows="5" :value="message" readonly />
      </label>
      <label>{{ t('inviteLink') }}
        <input :value="link" readonly>
      </label>
      <button type="button" @click="copy">{{ t('copyInvitation') }}</button>
      <span v-if="copied" role="status">{{ t('inviteCopied') }}</span>
    </template>
    <div v-if="ownIds.length">
      <strong>{{ t('ownInvitations') }}</strong>
      <ul>
        <li v-for="id in ownIds" :key="id">
          <button :disabled="busy || pending || listing || revokePending" type="button" @click="revoke(id)">{{ t('revokeInvitation', { id }) }}</button>
        </li>
      </ul>
    </div>
    <button v-if="error === t('invitationListUnavailable')" :disabled="listing" type="button" @click="loadInvitations">{{ t('retry') }}</button>
    <div v-if="error" role="alert">{{ error }}</div>
    <InvitationFeedback v-if="feedbackKey && error" :key="feedbackKey" :feedback-key="feedbackKey" />
  </section>
</template>
<style scoped>
section { display: grid; gap: .5rem; }
label { display: grid; gap: .25rem; min-width: 0; }
textarea, input { width: 100%; box-sizing: border-box; }
ul { display: grid; gap: .35rem; padding: 0; list-style: none; }
li button { max-width: 100%; overflow-wrap: anywhere; }
</style>
