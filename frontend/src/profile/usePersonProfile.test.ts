import { effectScope, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { usePersonProfile } from './usePersonProfile'
import type { components } from '../record-api'
const card = (id: string, revision: number, name = id) => ({ id, personId: 'p' + id, revision, name, variants: [] })
test('FT-005 W1 · A→B→A, старый ответ и отказ не меняют новое открытие', async () => {
  const family = ref<components['schemas']['FamilyTree']>({ treeId: 't', personId: 'pa',
    cards: [card('a', 1), card('b', 1)], links: [], marriages: [] })
  const id = ref<string | undefined>('a'), shown = ref(true)
  const scope = effectScope()
  const expired = vi.fn(), denied = vi.fn()
  const requests: { resolve: (r: Response) => void, signal: AbortSignal, url: string }[] = []
  vi.stubGlobal('fetch', (url: string, options: RequestInit) => new Promise<Response>(resolve =>
    requests.push({ resolve, signal: options.signal!, url })))
  const controller = new AbortController()
  const profile = scope.run(() => usePersonProfile(family, id, shown, controller.signal, expired, denied))!
  const settle = async () => { await new Promise(resolve => setTimeout(resolve, 0)); await nextTick() }
  try {
    expect(requests[0].url).toContain('viewerPersonId=pa')
    id.value = 'b'
    await nextTick()
    id.value = 'a'
    await nextTick()
    requests[2].resolve(Response.json({ card: card('a', 1), gender: 'female' }))
    await settle()
    requests[0].resolve(new Response(null, { status: 401 }))
    requests[1].resolve(Response.json({ card: card('b', 9), gender: 'male' }))
    await settle()
    expect(requests[0].signal.aborted).toBe(true)
    expect(requests[1].signal.aborted).toBe(true)
    expect(profile.result.value?.gender).toBe('female')
    expect(family.value!.cards[1].revision).toBe(1)
    expect(expired).not.toHaveBeenCalled()
    shown.value = false
    await nextTick()
    expect(profile.result.value).toBeUndefined()
  } finally { scope.stop(); controller.abort(); vi.unstubAllGlobals() }
})

test('FT-005 W1 · r3 в дереве не допускает запоздалую полную r2', async () => {
  const family = ref<components['schemas']['FamilyTree']>({ treeId: 't', personId: 'pa',
    cards: [card('a', 3)], links: [], marriages: [] })
  const id = ref<string | undefined>('a'), shown = ref(true)
  const scope = effectScope()
  const responses = [Response.json({ card: card('a', 2), gender: 'male' }), Response.json({ card: card('a', 3), gender: 'female' })]
  vi.stubGlobal('fetch', vi.fn(async () => responses.shift()!))
  const controller = new AbortController()
  const profile = scope.run(() => usePersonProfile(family, id, shown, controller.signal, vi.fn(), vi.fn()))!
  try {
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(profile.result.value?.gender).toBe('female')
    expect(family.value!.cards[0].revision).toBe(3)
    expect(fetch).toHaveBeenCalledTimes(2)
  } finally { scope.stop(); controller.abort(); vi.unstubAllGlobals() }
})
