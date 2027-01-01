<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { t } from 'i18next'
import type { operations } from '../record-api'
import { feedbackDraft, invitationProblemKey, reportInvitationIssue, type CardInvitations } from '../access/invitationIssues'
import InvitationFeedback from '../access/InvitationFeedback.vue'

const props = defineProps<{
  treeId: string; cardId: string; cardName: string
  invitations: Map<string, CardInvitations>
  session: AbortSignal
  sessionEnded: (feedback?: Promise<string>) => void
  verifyAccess: () => void
}>()
const state: CardInvitations = props.invitations.get(props.cardId) ?? reactive({})
const issue = computed(() => state.issue)
const message = ref('')
const link = ref('')
const status = ref<'listing' | 'failed' | 'writing' | 'ready'>('listing')
const copied = ref(false)
const ownIds = ref<string[]>([])
const issuedId = ref('')
const controller = new AbortController()
let active = true
function failed(error: string, key?: Promise<string>) {
  const problem = reactive({ error, key: '', draft: feedbackDraft() })
  state.issue = problem
  void key?.then(value => { problem.key = value })
}

onBeforeUnmount(() => {
  active = false
  controller.abort()
  if (!state.writing && !state.listDenied && !state.issue) props.invitations.delete(props.cardId)
})

async function loadInvitations() {
  status.value = 'listing'
  try {
    const query = new URLSearchParams({ treeId: props.treeId, cardId: props.cardId })
    const response = await fetch('/api/access/invitations?' + query, { cache: 'no-store', signal: controller.signal })
    if (!active) return
    if (response.status === 401) return props.sessionEnded()
    if (response.status === 403) {
      status.value = 'failed'
      // При возврате после проверки прав ждём явного повтора чтения.
      state.listDenied = true
      props.verifyAccess()
      return
    }
    if (response.status !== 200) throw new Error()
    const ids: operations['listInvitations']['responses'][200]['content']['application/json'] = await response.json()
    if (!active) return
    ownIds.value = ids
    if (issuedId.value && !ids.includes(issuedId.value)) clearIssued()
    status.value = 'ready'
    state.listDenied = false
  } catch {
    if (active) status.value = 'failed'
  }
}
onMounted(async () => {
  // При повторном открытии карточки сверяем список только после завершения её записи.
  props.invitations.set(props.cardId, state)
  await state.writing
  if (!active) return
  if (state.listDenied) { status.value = 'failed'; return }
  await loadInvitations()
})

async function submit(id?: string) {
  if (status.value !== 'ready' || (!id && message.value)) return
  status.value = 'writing'
  state.issue = undefined
  state.writing = id ? revoke(id) : invite()
  try {
    await state.writing
  } finally {
    state.writing = undefined
    if (active && status.value === 'writing') status.value = 'ready'
  }
}

async function uncertain(step: 'issue' | 'revoke') {
  if (props.session.aborted) return
  failed(t(step === 'issue' ? 'issueUnknown' : 'revokeUnknown'), reportInvitationIssue(step, 'client_network'))
  if (active) await loadInvitations()
}

// Запись переживает форму. Потеря доступа относится ко всему сеансу.
function denied(response: Response, error: string) {
  if (response.status === 401) {
    props.sessionEnded(invitationProblemKey(response))
    return true
  }
  if (response.status === 403) {
    failed(t(error), invitationProblemKey(response))
    props.verifyAccess()
    return true
  }
  return false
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
    if (denied(response, 'invitationRevokeUnavailable')) return
    if (response.status !== 204) {
      failed(t('invitationRevokeUnavailable'), invitationProblemKey(response))
      // A concurrent acceptance/revoke can make this listing stale.
      if (active) await loadInvitations()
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
    if (denied(response, 'inviteDenied')) return
    if (response.status !== 201) {
      failed(t('inviteUnavailable'), invitationProblemKey(response))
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
async function copy() {
  copied.value = false
  const id = issuedId.value
  try {
    await navigator.clipboard.writeText(message.value)
    if (id === issuedId.value) copied.value = true
  } catch {
    if (active && id === issuedId.value) failed(t('inviteManualCopy'))
  }
}
</script>
<template>
  <section :aria-label="t('inviteRelative')">
    <strong>{{ t('inviteFor', { name: cardName }) }}</strong>
    <button v-if="!message" type="button" :disabled="status !== 'ready'" @click="submit()">{{ t('inviteRelative') }}</button>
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
          <button :disabled="status !== 'ready'" type="button" @click="submit(id)">{{ t('revokeInvitation', { id }) }}</button>
        </li>
      </ul>
    </div>
    <div v-if="issue?.error || status === 'failed'" role="alert">
      {{ issue?.error }}
      <template v-if="status === 'failed'">
        {{ t('invitationListUnavailable') }}
        <button type="button" @click="loadInvitations">{{ t('retry') }}</button>
      </template>
    </div>
    <InvitationFeedback v-if="issue?.key" :key="issue.key" :feedback-key="issue.key" :draft="issue.draft" />
  </section>
</template>
<style scoped>
section { display: grid; gap: .5rem; }
label { display: grid; gap: .25rem; min-width: 0; }
textarea, input { width: 100%; box-sizing: border-box; }
ul { display: grid; gap: .35rem; padding: 0; list-style: none; }
li button { max-width: 100%; overflow-wrap: anywhere; }
</style>
