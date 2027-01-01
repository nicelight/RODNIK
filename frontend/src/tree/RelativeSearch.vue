<script setup lang="ts">
import { ref, watch } from 'vue'
import { t } from 'i18next'
import type { operations, paths } from '../record-api'

type Search = operations['findRelative']
type Matches = Search['responses'][200]['content']['application/json']
const props = defineProps<{ treeId: string, busy: boolean }>()
const emit = defineEmits<{ choose: [card: Matches[number]], expired: [], denied: [] }>()
const name = ref('')
const matches = ref<Matches>([])
const message = ref('')

watch(name, async (value, _, cleanup) => {
  matches.value = []
  message.value = ''
  if (!value.trim()) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  const { signal } = controller
  message.value = t('waiting')
  try {
    const query: Search['parameters']['query'] = { treeId: props.treeId, name: value }
    const path = '/api/tree/search' satisfies keyof paths
    const response = await fetch(path + '?' + new URLSearchParams(query), {
      signal, headers: { 'X-Rodnik': '1' },
    })
    if (signal.aborted) return
    if (response.status === 401) return emit('expired')
    if (response.status === 403) return emit('denied')
    if (!response.ok) throw new Error()
    const cards: Matches = await response.json()
    if (signal.aborted) return
    matches.value = cards
    message.value = cards.length ? '' : t('noRelatives')
  } catch {
    if (!signal.aborted) message.value = t('searchFailed')
  }
})
</script>

<template>
  <div role="search" @keydown.esc="name = ''">
    <input v-model="name" type="search" autocomplete="off" :placeholder="t('findRelative')"
           :aria-label="t('findRelative')" :disabled="busy" />
    <div v-if="message || matches.length" class="results">
      <span v-if="message">{{ message }}</span>
      <button v-for="card in matches" :key="card.id" :disabled="busy"
              @click="name = ''; emit('choose', card)">
        {{ card.name || t('unknownName') }}
        <small v-if="card.variants.length">{{ card.variants.join(' · ') }}</small>
      </button>
    </div>
  </div>
</template>

<style scoped>
[role=search] { position: relative; width: min(22em, 92vw); z-index: 1 }
input, button {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: .38em 1em;
  color: #fff7e8;
  font: inherit;
  text-align: left;
  border-radius: 1.4em;
  border: 1px solid var(--accent-border);
  background: #071925e6;
}
input::placeholder, small { color: #bdcdd4 }
.results {
  position: absolute;
  inset: calc(100% + .38em) 0 auto;
  max-height: 38dvh;
  overflow: auto;
  background: #071925;
  border: 1px solid var(--accent-border);
  border-radius: 1em;
  box-shadow: 0 8px 20px #02132199;
}
button { display: block; cursor: pointer; border: none; border-radius: 0; overflow-wrap: anywhere }
button:hover, button:focus-visible { background: #193849 }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px }
small, span { display: block }
span { padding: .62em }
</style>
