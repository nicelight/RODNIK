import { computed, ref, watch, type Ref } from 'vue'
import { mergeFamily } from '../tree/mergeFamily'
import type { components } from '../record-api'
type Family = components['schemas']['FamilyTree']
type Profile = components['schemas']['PersonProfile']

export function usePersonProfile(family: Ref<Family | undefined>, id: Ref<string | undefined>,
                                 visible: Ref<boolean>, lifetime: AbortSignal, expired: () => void,
                                 denied: () => void) {
  const result = ref<Omit<Profile, 'card'>>()
  const state = ref<'waiting' | 'ready' | 'error'>('waiting')
  const retry = ref(0)
  let rejectedIdentity = ''
  let staleIdentity = ''
  const knownRevision = computed(() => family.value?.cards.find(card => card.id === id.value)?.revision)
  watch([() => family.value?.treeId, () => family.value?.personId, id, visible, knownRevision, retry],
    async ([treeId, viewerPersonId, cardId, shown, revision], _, cleanup) => {
      result.value = undefined
      state.value = 'waiting'
      if (!treeId || !viewerPersonId || !cardId || !shown || lifetime.aborted) return
      const identity = JSON.stringify([treeId, viewerPersonId, cardId, revision, retry.value])
      if (rejectedIdentity === identity) { state.value = 'error'; return }
      const controller = new AbortController()
      cleanup(() => controller.abort())
      const active = () => !controller.signal.aborted && !lifetime.aborted
      try {
        const query = new URLSearchParams({ treeId, viewerPersonId })
        const response = await fetch('/api/tree/cards/' + encodeURIComponent(cardId) + '?' + query,
          { signal: controller.signal, cache: 'no-store' })
        if (!active()) return
        if (response.status === 401) return expired()
        if (response.status === 403) {
          rejectedIdentity = identity
          state.value = 'error'
          return denied()
        }
        if (!response.ok) throw new Error()
        const data: Profile = await response.json()
        if (!active()) return
        if (!data.card || data.card.id !== cardId || !Number.isSafeInteger(data.card.revision)) throw new Error()
        if (revision !== undefined && data.card.revision < revision) {
          const current = JSON.stringify([treeId, viewerPersonId, cardId, revision])
          if (staleIdentity === current) { state.value = 'error'; return }
          staleIdentity = current
          retry.value++
          return
        }
        if (family.value) mergeFamily(family.value, { cards: [data.card] })
        staleIdentity = ''
        if (!active()) return
        const { card: _, ...details } = data
        result.value = details
        state.value = 'ready'
      } catch {
        if (active()) state.value = 'error'
      }
    }, { immediate: true, flush: 'sync' })
  return { result, state, retry: () => { staleIdentity = ''; retry.value++ } }
}
