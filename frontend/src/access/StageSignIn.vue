<script setup lang="ts">
import { ref } from 'vue'
import { t } from 'i18next'
import type { operations, paths } from '../record-api'

type Credentials = operations['signInStage']['requestBody']['content']['application/json']
const emit = defineEmits<{ signedIn: [] }>()
const login = ref('')
const password = ref('')
const busy = ref(false)
const message = ref('')

async function submit() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    const credentials: Credentials = { login: login.value, password: password.value }
    password.value = ''
    const response = await fetch('/api/access/stage' satisfies keyof paths, {
      method: 'POST',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    if (response.status === 204) emit('signedIn')
    else message.value = t(response.status === 401 ? 'invalidCredentials' : 'unavailable')
  } catch {
    message.value = t('unavailable')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form @submit.prevent="submit">
    <strong>{{ t('stageSignIn') }}</strong>
    <label>{{ t('login') }}<input v-model="login" autocomplete="username" required></label>
    <label>{{ t('password') }}<input v-model="password" type="password" autocomplete="current-password" required></label>
    <span v-if="message" role="alert">{{ message }}</span>
    <button :disabled="busy">{{ t(busy ? 'waiting' : 'enter') }}</button>
  </form>
</template>

<style scoped>
form, label { display: grid; gap: .38em }
form {
  background: #071925e6;
  border-radius: 1em;
  padding: 1em;
  max-width: min(18em, calc(100vw - 5em));
  gap: .62em;
}
label { text-align: left; font-size: .9em }
input, button { font: inherit; padding: .62em; border: 0; border-radius: .38em; min-width: 0 }
button { background: #f5d49c; color: #071925; border-radius: 3em; cursor: pointer }
button:hover { background: #ffe8c4 }
:focus-visible { outline: 3px solid white; outline-offset: 3px }
</style>
