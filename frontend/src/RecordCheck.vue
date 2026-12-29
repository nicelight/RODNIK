<script setup lang="ts">
import { ref } from 'vue'
import type { components, operations, paths } from './record-api'

type CreateRecord = operations['createRecord']
type TestRecord = components['schemas']['TestRecord']
const records = '/_test/records' satisfies keyof paths

const value = ref('')
const id = ref('')
const result = ref<TestRecord>()
const busy = ref(false)
const error = ref('')

async function submit(action: 'save' | 'read') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  result.value = undefined
  try {
    let response: Response
    if (action === 'save') {
      const body: CreateRecord['requestBody']['content']['application/json'] = { value: value.value }
      const headers: CreateRecord['parameters']['header'] = { 'X-Rodnik': '1' }
      response = await fetch(records, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    } else {
      response = await fetch(`${records}/${encodeURIComponent(id.value)}`)
    }
    if (response.status === 404) {
      error.value = 'Запись не найдена. Проверьте ID.'
      return
    }
    if (!response.ok) throw new Error()
    const record: TestRecord = await response.json()
    if (!record.id || !record.value) throw new Error()
    result.value = record
    id.value = record.id
  } catch {
    error.value = action === 'save' ? 'Не удалось сохранить запись.' : 'Не удалось открыть запись.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main>
    <h1>Проверка записи</h1>
    <p>Локальный режим RODNIK. Используйте только вымышленные данные.</p>

    <form @submit.prevent="submit('save')">
      <label for="value">Тестовое значение</label>
      <input id="value" v-model="value" required :disabled="busy">
      <button :disabled="busy">Сохранить</button>
    </form>

    <form @submit.prevent="submit('read')">
      <label for="id">ID записи</label>
      <input id="id" v-model="id" required :disabled="busy" autocomplete="off">
      <button :disabled="busy">Открыть</button>
    </form>

    <p v-if="error" role="alert">{{ error }}</p>
    <div role="status">
      <dl v-if="result">
        <dt>ID</dt>
        <dd>{{ result.id }}</dd>
        <dt>Значение</dt>
        <dd>{{ result.value }}</dd>
      </dl>
    </div>
  </main>
</template>

<style>
body {
  margin: 0;
  font: 1rem/1.5 system-ui, sans-serif;
  color: #182925;
}

main {
  max-width: 34rem;
  margin: clamp(2rem, 10vh, 6rem) auto;
  padding: 0 1.25rem;
}

h1 {
  font-size: 1.625rem;
  margin: 0;
}

p { margin: .5rem 0 0; color: #495d57; }

form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 8rem;
  gap: .5rem;
  margin-top: 1.625rem;
}

label { grid-column: 1 / -1; font-weight: 600; }

input, button {
  font: inherit;
  border-radius: .375rem;
  padding: .625rem;
}

input { min-width: 0; border: 1px solid #748681; }
button { border: 0; background: #14624e; color: white; cursor: pointer; }
button:hover { background: #0f4d3e; }
button:disabled { opacity: .6; cursor: wait; }
[role="alert"] { color: #a62318; }
dl { margin: 2rem 0; border-top: 1px solid #c4cfcb; }
dt { margin-top: 1rem; color: #495d57; }
dd { margin: .25rem 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }

@media (max-width: 30rem) {
  form { grid-template-columns: 1fr; }
}
</style>
