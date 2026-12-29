<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import i18next, { t } from 'i18next'
import type { components, operations, paths } from '../record-api'

type Group = operations['listAccounts']['parameters']['query']['group']
defineProps<{ counts: components['schemas']['AccountCounts'] }>()
const emit = defineEmits<{ denied: [] }>()
const groups = ['online', 'registered'] as const
const number = new Intl.NumberFormat(i18next.language)
const date = new Intl.DateTimeFormat(i18next.language, { dateStyle: 'short', timeStyle: 'medium' })
const endpoint = '/api/access/admin/accounts' satisfies keyof paths
const selected = ref<Group>()
const result = ref<components['schemas']['AccountPage']>()
const failed = ref(false)
let pending: AbortController | undefined

async function open(group: Group, page = 1) {
  pending?.abort()
  const request = pending = new AbortController()
  selected.value = group
  result.value = undefined
  failed.value = false
  try {
    const query = new URLSearchParams({ group, page: String(page) })
    const response = await fetch(endpoint + '?' + query, { signal: request.signal })
    if (response.status === 401 || response.status === 403) {
      if (!request.signal.aborted) emit('denied')
      return
    }
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (!request.signal.aborted) result.value = data
  } catch {
    if (!request.signal.aborted) failed.value = true
  }
}

onUnmounted(() => pending?.abort())
</script>

<template>
  <dl>
    <template v-for="group in groups" :key="group">
      <dt>{{ t(group) }}</dt>
      <dd>
        <button :aria-label="t(group) + ' ' + number.format(counts[group])"
          :aria-pressed="selected === group" @click="open(group)">
          {{ number.format(counts[group]) }}
        </button>
      </dd>
    </template>
  </dl>
  <template v-if="selected">
    <p v-if="failed" role="alert">{{ t('listUnavailable') }}</p>
    <p v-else-if="!result">{{ t('waiting') }}</p>
    <template v-else>
      <nav v-if="result.page > 1 || result.total > 50">
        <button :disabled="result.page === 1" @click="open(selected, result.page - 1)">{{ t('previousPage') }}</button>
        {{ t('pageNumber', { page: number.format(result.page) }) }}
        <button :disabled="result.page * 50 >= result.total" @click="open(selected, result.page + 1)">{{ t('nextPage') }}</button>
      </nav>
      <p v-if="!result.accounts.length">{{ t('noAccounts') }}</p>
      <div v-else :key="selected + result.page" tabindex="0">
        <table :aria-label="t(selected)">
          <thead><tr><th>{{ t('accountId') }}</th><th>{{ t('lastHeartbeat') }}</th></tr></thead>
          <tbody>
            <tr v-for="account in result.accounts" :key="account.id">
              <td>{{ account.id }}</td>
              <td>{{ account.lastHeartbeatAt ? date.format(new Date(account.lastHeartbeatAt)) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </template>
</template>

<style scoped>
dl, dd, p { margin: 0 }
dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .38em; align-items: center }
dt, td { overflow-wrap: anywhere }
button {
  font: inherit;
  font-variant-numeric: tabular-nums;
  color: #f5d49c;
  background: transparent;
  border: 1px solid #f5d49c88;
  border-radius: 2em;
  min-width: 44px;
  min-height: 44px;
  padding: .24em .62em;
  cursor: pointer;
}
button:disabled { opacity: .45; cursor: default }
button[aria-pressed=true], button:enabled:hover { color: #071925; background: #f5d49c }
:focus-visible { outline: 3px solid white; outline-offset: 3px }
nav { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; font-size: .8em }
div { max-height: 38dvh; overflow: auto }
table { border-spacing: 0; width: 100%; font-size: .8em; font-variant-numeric: tabular-nums }
th, td { text-align: left; padding: .38em .24em; border-bottom: 1px solid #fff7e82e }
th { position: sticky; top: 0; background: #071925; color: #f5d49c; font-weight: 400 }
th:last-child, td:last-child { text-align: right }
</style>
