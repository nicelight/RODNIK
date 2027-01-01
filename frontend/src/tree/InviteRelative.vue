<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from 'i18next'
import type { operations } from '../record-api'
import { invitationProblemKey, reportInvitationIssue } from '../access/invitationIssues'
import InvitationFeedback from '../access/InvitationFeedback.vue'

const props = defineProps<{ treeId: string; cardId: string; cardName: string; busy: boolean; denial?: { message?: string; feedback?: Promise<string> }; writes: Map<string, Promise<void>> }>()
const emit = defineEmits<{ expired: [key?: string], denied: [message?: string, feedback?: Promise<string>], listed: [] }>()
const message = ref('')
const link = ref('')
const error = ref(props.denial?.message ?? '')
const feedbackKey = ref('')
const status = ref<'listing' | 'failed' | 'writing' | 'ready'>(props.denial && !props.denial.message ? 'failed' : 'listing')
const copied = ref(false)
const ownIds = ref<string[]>([])
const issuedId = ref('')
const controller = new AbortController()
let active = true
let revision = 0
onBeforeUnmount(() => { active = false; controller.abort() })

async function loadInvitations() {
  status.value = 'listing'
  try {
    const query = new URLSearchParams({ treeId: props.treeId, cardId: props.cardId })
    const response = await fetch('/api/access/invitations?' + query, { cache: 'no-store', signal: controller.signal })
    if (!active) return
    if (response.status === 401) return emit('expired')
    if (response.status === 403) return emit('denied')
    if (response.status !== 200) throw new Error()
    const ids: operations['listInvitations']['responses'][200]['content']['application/json'] = await response.json()
    if (!active) return
    ownIds.value = ids
    if (issuedId.value && !ids.includes(issuedId.value)) clearIssued()
    status.value = 'ready'
    emit('listed')
  } catch {
    if (active) status.value = 'failed'
  }
}
onMounted(async () => {
  // При повторном открытии карточки сверяем список только после завершения её записи.
  await props.writes.get(props.cardId)
  if (!active || status.value === 'failed') return
  if (props.denial?.feedback) receiveFeedback(props.denial.feedback)
  await loadInvitations()
})

async function submit(id?: string) {
  if (status.value !== 'ready' || props.busy || (!id && message.value)) return
  revision++
  status.value = 'writing'
  error.value = ''
  feedbackKey.value = ''
  const operation = id ? revoke(id) : invite()
  props.writes.set(props.cardId, operation)
  try {
    await operation
  } finally {
    props.writes.delete(props.cardId)
    if (active && status.value === 'writing') status.value = 'ready'
  }
}

async function receiveFeedback(key: Promise<string>) {
  const current = revision
  const result = await key
  if (active && current === revision) feedbackKey.value = result
}

async function uncertain(step: 'issue' | 'revoke') {
  if (!active) return
  void receiveFeedback(reportInvitationIssue(step, 'client_network'))
  error.value = t(step === 'issue' ? 'issueUnknown' : 'revokeUnknown')
  await loadInvitations()
}

async function revoke(id: string) {
  if (id === issuedId.value) clearIssued()
  try {
    const body: operations['revokeInvitation']['requestBody']['content']['application/json'] = { id }
    const response = await fetch('/api/access/invitations/revoke', {
      method: 'POST', cache: 'no-store',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!active) return
    if (response.status === 401) return await expire(response)
    if (response.status === 403) return emit('denied', t('invitationRevokeUnavailable'), invitationProblemKey(response))
    if (response.status !== 204) {
      const key=await invitationProblemKey(response)
      if (!active) return
      feedbackKey.value=key
      error.value = t('invitationRevokeUnavailable')
      // A concurrent acceptance/revoke can make this listing stale.
      await loadInvitations()
      return
    }
    ownIds.value = ownIds.value.filter(item => item !== id)
  } catch {
    await uncertain('revoke')
  }
}
function clearIssued() {
  issuedId.value = ''
  message.value = ''
  link.value = ''
  copied.value = false
}
async function invite() {
  try {
    const body: operations['createInvitation']['requestBody']['content']['application/json'] = { treeId: props.treeId, cardId: props.cardId }
    const response = await fetch('/api/tree/invitations', {
      method: 'POST', cache: 'no-store',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!active) return
    if (response.status === 401) return await expire(response)
    if (response.status === 403) return emit('denied', t('inviteDenied'), invitationProblemKey(response))
    if (response.status !== 201) {
      const key=await invitationProblemKey(response)
      if (!active) return
      feedbackKey.value=key
      error.value = t('inviteUnavailable')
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
    await uncertain('issue')
  }
}
async function expire(response:Response){
  clearIssued();ownIds.value=[];feedbackKey.value=''
  const key=await invitationProblemKey(response)
  if(active) emit('expired',key)
}
async function copy() {
  copied.value = false
  const id = issuedId.value
  try {
    await navigator.clipboard.writeText(message.value)
    if (id === issuedId.value) copied.value = true
  } catch {
    if (id === issuedId.value) error.value = t('inviteManualCopy')
  }
}
</script>
<template>
  <section :aria-label="t('inviteRelative')">
    <strong>{{ t('inviteFor', { name: cardName }) }}</strong>
    <button v-if="!message" type="button" :disabled="busy || status !== 'ready'" @click="submit()">{{ t('inviteRelative') }}</button>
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
          <button :disabled="busy || status !== 'ready'" type="button" @click="submit(id)">{{ t('revokeInvitation', { id }) }}</button>
        </li>
      </ul>
    </div>
    <div v-if="error || status === 'failed'" role="alert">
      {{ error }}
      <template v-if="status === 'failed'">
        {{ t('invitationListUnavailable') }}
        <button type="button" @click="loadInvitations">{{ t('retry') }}</button>
      </template>
    </div>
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
