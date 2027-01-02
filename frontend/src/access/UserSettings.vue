<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from 'i18next'
import type { components, paths } from '../record-api'
import { bindTelegramBack } from './telegramBack'

type Choice = components['schemas']['AccountPalette']
type Palette = Choice['palette']
const endpoint = '/api/access/palette' satisfies keyof paths
const colors: Palette[] = ['honey', 'spring', 'leaf']
const emit = defineEmits<{ logout: [], expired: [] }>()
const trigger = ref<HTMLButtonElement>()
const closeButton = ref<HTMLButtonElement>()
const dialog = ref<HTMLDialogElement>()
const section = ref<'account' | 'interface'>('account')
const selected = ref<Palette>('honey')
const pending = ref(false)
const error = ref('')
let retryChoice: Palette | undefined
let active = true
let releaseBack: (() => void) | undefined

function apply(color: Palette) {
  selected.value = color
  document.documentElement.dataset.palette = color
}

async function request(color?: Palette) {
  const response = await fetch(endpoint, color ? {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Rodnik': '1' },
    body: JSON.stringify({ palette: color } satisfies Choice),
  } : undefined)
  if (response.status === 401 && active) emit('expired')
  if (!response.ok) return
  const result: Choice = await response.json()
  return result.palette
}

async function update(color?: Palette) {
  if (pending.value || (color && (selected.value === color || error.value === 'paletteUnknown'))) return
  pending.value = true
  const previous = selected.value
  if (color) apply(color)
  let saved: Palette | undefined
  let verifying = error.value === 'paletteUnknown'
  error.value = ''
  try {
    saved = await request(color)
  } catch {
    // Сервер мог записать выбор до потери ответа.
    if (active && color) saved = await request().catch(() => undefined)
    if (color) verifying = true
  }
  if (!active) return
  pending.value = false
  if (!saved && verifying) {
    apply(previous)
    retryChoice = undefined
    error.value = 'paletteUnknown'
    return
  }
  apply(saved ?? previous)
  if (!saved || (color && saved !== color)) {
    retryChoice = color
    error.value = color ? 'paletteWriteError' : 'paletteReadError'
  }
}

function retry() {
  // Сообщение и кнопка повтора исчезнут при отправке запроса.
  closeButton.value?.focus()
  void update(retryChoice)
}

function open() {
  section.value = 'account'
  history.pushState({ ...history.state, settings: true }, '')
  window.addEventListener('popstate', popped)
  releaseBack = bindTelegramBack(close)
  dialog.value!.showModal()
}

function popped() {
  dismiss()
}

function close() {
  dismiss()
  if (history.state?.settings) history.back()
}

function dismiss() {
  window.removeEventListener('popstate', popped)
  releaseBack?.()
  dialog.value?.close()
  trigger.value?.focus({ preventScroll: true })
}

function keyboard(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  const buttons = dialog.value!.querySelectorAll('button')
  const first = buttons[0], last = buttons[buttons.length - 1]
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target.focus()
  }
}

onMounted(() => update())
onBeforeUnmount(() => {
  active = false
  if (dialog.value?.open) close()
  delete document.documentElement.dataset.palette
})
</script>

<template>
  <button ref="trigger" class="gear" :aria-label="t('settings')" aria-haspopup="dialog" @click="open">
    <svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true">
      <polygon points="10,2 14,2 14.6,4.6 16.8,5.8 19.3,5 21.3,8.5 19.3,10.4 19.3,13.6 21.3,15.5 19.3,19 16.8,18.2 14.6,19.4 14,22 10,22 9.4,19.4 7.2,18.2 4.7,19 2.7,15.5 4.7,13.6 4.7,10.4 2.7,8.5 4.7,5 7.2,5.8 9.4,4.6"/>
      <circle cx="12" cy="12" r="3.5"/>
    </svg>
  </button>
  <dialog ref="dialog" aria-labelledby="settings-title" @cancel.prevent="close" @keydown.stop="keyboard">
    <header>
      <h2 id="settings-title">{{ t('settings') }}</h2>
      <button ref="closeButton" class="close" :aria-label="t('closeSettings')" autofocus @click="close">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
      </button>
    </header>
    <div class="content">
      <nav :aria-label="t('settings')">
        <button v-for="name in (['account', 'interface'] as const)" :key="name"
                :aria-pressed="section === name" @click="section = name">{{ t(name) }}</button>
      </nav>
      <template v-if="section === 'account'">
        <h3>{{ t('sessionTitle') }}</h3>
        <p>{{ t('sessionHint') }}</p>
        <button class="logout" @click="emit('logout')">
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><polyline points="10,3 4,3 4,21 10,21"/><line x1="9" y1="12" x2="21" y2="12"/><polyline points="16,7 21,12 16,17"/></svg>
          {{ t('signOut') }}
        </button>
      </template>
      <template v-else>
        <h3>{{ t('paletteTitle') }}</h3>
        <p>{{ t('paletteHint') }}</p>
        <button v-for="color in colors" :key="color" class="choice" :aria-pressed="selected === color"
                :aria-disabled="pending || error === 'paletteUnknown'" @click="update(color)">
          <span :style="{ background: 'var(--' + color + ')' }"></span>
          {{ t(color) }}
          <svg v-if="selected === color" width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><polyline points="4,12 9,17 20,6"/></svg>
        </button>
        <p v-if="error" role="alert">{{ t(error) }} <button @click="retry">{{ t('retry') }}</button></p>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
:global(html:has(dialog[open])) { overflow: hidden }
button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .62em;
  min-height: 44px;
  padding: 0 .8em;
  border: 1px solid transparent;
  border-radius: 2em;
  background: transparent;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round }
.gear, .close { width: 44px; padding: 0; color: var(--accent) }
.gear {
  position: absolute;
  z-index: 21;
  top: max(6px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  border-color: var(--accent-border);
  background: #071925db;
}
dialog {
  width: min(24em, 100vw - 2rem);
  max-width: none;
  max-height: calc(100dvh - 2rem);
  box-sizing: border-box;
  padding: 0;
  border: 1px solid var(--accent-border);
  border-radius: 1.3em;
  box-shadow: 0 16px 68px #020c17a6;
  background: #091f2efa;
  color: #fff7e8;
  text-align: left;
  font: 400 clamp(16px, 4.6vw, 19px)/1.41 'IBM Plex Sans', sans-serif;
}
dialog[open] { display: flex; flex-direction: column }
dialog::backdrop { background: #020e19a8 }
header { display: flex; align-items: center; justify-content: space-between; padding: .8em .8em .62em 1.3em }
h2 { margin: 0; font: 500 1.38em/1.2 'IBM Plex Sans', sans-serif }
.content { padding: .38em 1.3em 1.3em; overflow: auto; overscroll-behavior: contain }
nav { display: flex; padding: 4px; border-radius: 2em; background: #04121ebd }
nav button { flex: 1; padding: 0 4px }
nav [aria-pressed=true] { background: var(--accent); color: #071925 }
h3 { font-weight: 500; margin: 1.3em 0 .38em }
p { margin: 0 0 1em; font-size: .94em; color: #bdcdd4 }
.choice { width: 100%; justify-content: start; border-radius: .8em; padding: .62em .8em; margin-top: .38em }
.choice span { border-radius: 50%; width: 1.3em; aspect-ratio: 1 }
.choice svg { margin-left: auto }
.choice[aria-pressed=true] { background: color-mix(in srgb, var(--accent) 10%, transparent) }
.choice[aria-pressed=true], .logout { color: var(--accent); border-color: var(--accent-border) }
[role=alert] { margin: .8em 0 0; color: #fff7e8 }
[role=alert] button { color: var(--accent); text-decoration: underline; padding: 0 }
button:hover { border-color: var(--accent) }
button:focus-visible { outline: 2px solid white; outline-offset: 2px }
</style>
