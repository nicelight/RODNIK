<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { t } from 'i18next'
import type { operations } from '../record-api'

const props = defineProps<{ treeId: string; cardId: string; cardName: string; busy: boolean }>()
const emit = defineEmits<{ expired: [] }>()
const message = ref('')
const link = ref('')
const error = ref('')
const pending = ref(false)
const copied = ref(false)
let active = true
onBeforeUnmount(() => { active = false })
async function invite() {
  if (pending.value || props.busy || message.value) return
  pending.value = true
  error.value = ''
  try {
    const body: operations['createInvitation']['requestBody']['content']['application/json'] = { treeId: props.treeId, cardId: props.cardId }
    const response = await fetch('/api/tree/invitations', {
      method: 'POST', cache: 'no-store',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!active) return
    if (response.status === 401) return emit('expired')
    if (response.status !== 201) {
      error.value = t(response.status === 403 ? 'inviteDenied' : 'inviteUnavailable')
      return
    }
    const { token }: operations['createInvitation']['responses'][201]['content']['application/json'] = await response.json()
    if (!active) return
    const url = new URL('/', window.location.origin)
    url.hash = token
    link.value = url.toString()
    message.value = t('inviteText', { link: link.value })
  } catch {
    if (active) error.value = t('inviteUnavailable')
  } finally { pending.value = false }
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
    <button v-if="!message" type="button" :disabled="busy || pending" @click="invite">{{ t('inviteRelative') }}</button>
    <template v-else>
      <label>{{ t('inviteMessage') }}
        <textarea :value="message" readonly />
      </label>
      <label>{{ t('inviteLink') }}
        <input :value="link" readonly>
      </label>
      <button type="button" @click="copy">{{ t('copyInvitation') }}</button>
      <span v-if="copied" role="status">{{ t('inviteCopied') }}</span>
    </template>
    <div v-if="error" role="alert">{{ error }}</div>
  </section>
</template>
<style scoped>
section { display: grid; gap: .5rem; }
label { display: grid; gap: .25rem; min-width: 0; }
textarea, input { width: 100%; box-sizing: border-box; }
</style>
