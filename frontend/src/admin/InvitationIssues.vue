<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import i18next, { t } from 'i18next'
import type { components, operations, paths } from '../record-api'

type Reason = NonNullable<NonNullable<operations['listInvitationIssues']['parameters']['query']>['reason']>
const emit = defineEmits<{ denied: [] }>()
const endpoint = '/api/access/admin/invitation-issues' satisfies keyof paths
const reasons = ['invalid_request','no_session','forbidden','unknown_token','wrong_purpose','revoked','used','occupied','already_member','age_restricted','technical','client_network','cancelled','closed'] satisfies Reason[]
const accountId = ref('')
const reason = ref<Reason | ''>('')
const from = ref('')
const to = ref('')
const expanded = ref(false)
const result = ref<components['schemas']['InvitationIssuePage']>()
const error = ref('')
const copiedIssue=ref('')
const copyError=ref('')
const date = new Intl.DateTimeFormat(i18next.language, { dateStyle:'short', timeStyle:'medium' })
const number = new Intl.NumberFormat(i18next.language)
let pending: AbortController | undefined
let applied = new URLSearchParams()

function telegramLink(username: string | null) {
  return username && /^[A-Za-z0-9_]{1,32}$/.test(username) ? 'https://t.me/' + username : ''
}
async function open(page = 1) {
  pending?.abort()
  const request = pending = new AbortController()
  result.value = undefined
  copiedIssue.value='';copyError.value=''
  error.value = ''
  try {
    const query = new URLSearchParams(applied)
    query.set('page', String(page))
    const response = await fetch(endpoint + '?' + query, { cache:'no-store', signal:request.signal })
    if (response.status === 401 || response.status === 403) {
      if (!request.signal.aborted) emit('denied')
      return
    }
    if (response.status === 400) {
      if (!request.signal.aborted) error.value = t('issueInvalidFilter')
      return
    }
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (!request.signal.aborted) result.value = data
  } catch {
    if (!request.signal.aborted) error.value = t('issueListUnavailable')
  }
}
function toggle() {
  expanded.value = !expanded.value
  if (expanded.value) void applyFilters()
  else {
    pending?.abort()
    result.value = undefined
    error.value = ''
  }
}
async function applyFilters() {
  const query = new URLSearchParams()
  try {
    if (accountId.value) query.set('accountId', accountId.value.trim())
    if (reason.value) query.set('reason', reason.value)
    if (from.value) query.set('from', new Date(from.value).toISOString())
    if (to.value) query.set('to', new Date(to.value).toISOString())
  } catch {
    pending?.abort()
    result.value = undefined
    error.value = t('issueInvalidFilter')
    return
  }
  applied = query
  await open()
}
async function copyPhone(issue:components['schemas']['InvitationIssue']){
  copiedIssue.value='';copyError.value=''
  if(!issue.phone)return
  try{await navigator.clipboard.writeText(issue.phone);copiedIssue.value=issue.id}
  catch{copyError.value=issue.id}
}
onUnmounted(() => pending?.abort())
</script>

<template>
  <div class="issue-journal">
    <button type="button" :aria-expanded="expanded" @click="toggle">{{ t('invitationJournal') }}</button>
    <template v-if="expanded">
      <form @submit.prevent="applyFilters">
        <label>{{ t('accountId') }}<input v-model="accountId" inputmode="numeric" /></label>
        <label>{{ t('issueReason') }}
          <select v-model="reason">
            <option value="">{{ t('allReasons') }}</option>
            <option v-for="code in reasons" :key="code" :value="code">{{ t('issueReason_' + code) }}</option>
          </select>
        </label>
        <label>{{ t('issueFrom') }}<input v-model="from" type="datetime-local" /></label>
        <label>{{ t('issueTo') }}<input v-model="to" type="datetime-local" /></label>
        <button type="submit">{{ t('applyFilters') }}</button>
      </form>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="!result">{{ t('waiting') }}</p>
      <template v-else>
        <nav v-if="result.page > 1 || result.total > 50">
          <button type="button" :disabled="result.page === 1" @click="open(result.page - 1)">{{ t('previousPage') }}</button>
          {{ t('pageNumber', { page:number.format(result.page) }) }}
          <button type="button" :disabled="result.page * 50 >= result.total" @click="open(result.page + 1)">{{ t('nextPage') }}</button>
        </nav>
        <p v-if="!result.issues.length">{{ t('issueNoRecords') }}</p>
        <ol v-else :aria-label="t('invitationJournal')">
          <li v-for="issue in result.issues" :key="issue.id">
            <strong>{{ t('issueReason_' + issue.reason) }}</strong>
            <time :datetime="issue.occurredAt">{{ date.format(new Date(issue.occurredAt)) }}</time>
            <span>{{ t('issueStep_' + issue.step) }}</span>
            <span>{{ issue.accountId ? t('accountId') + ': ' + issue.accountId : t('issueUnknownParticipant') }}</span>
            <a v-if="telegramLink(issue.telegramUsername)" :href="telegramLink(issue.telegramUsername)" target="_blank" rel="noopener noreferrer">{{ t('writeTelegram') }}</a>
            <span v-if="!telegramLink(issue.telegramUsername) && !issue.phone">{{ t('contactNotLeft') }}</span>
            <template v-if="issue.phone">
              <p class="contact-text">{{ t('feedbackPhone') }}: {{ issue.phone }}</p>
              <button type="button" @click="copyPhone(issue)">{{ t('feedbackCopyPhone') }}</button>
              <span v-if="copiedIssue===issue.id" role="status">{{ t('feedbackPhoneCopied') }}</span>
              <span v-if="copyError===issue.id" role="status">{{ t('feedbackCopyManual') }}</span>
            </template>
            <p v-if="issue.message" class="contact-text">{{ issue.message }}</p>
          </li>
        </ol>
      </template>
    </template>
  </div>
</template>
<style scoped>
.issue-journal, form, label, li { display:grid; gap:.4em; min-width:0; }
label { font-size:.9em; text-align:left; }
input, select, button { color:#071925; font:inherit; border:0; border-radius:.5em; padding:.45em; min-width:0; box-sizing:border-box; width:100%; }
button { background:#f5d49c; cursor:pointer; }
button:disabled { opacity:.5; cursor:default; }
nav { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.3em; font-size:.85em; }
nav button { width:auto; }
ol { list-style:none; padding:0; margin:0; max-height:40dvh; overflow:auto; }
li { padding:.5em .15em; border-bottom:1px solid #fff7e82e; overflow-wrap:anywhere; }
time, li span { font-size:.8em; }
p { margin:0; }
.contact-text { white-space:pre-wrap; overflow-wrap:anywhere; user-select:text; }
a { color:#f5d49c; overflow-wrap:anywhere; }
:focus-visible { outline:3px solid white; outline-offset:3px; }
</style>
