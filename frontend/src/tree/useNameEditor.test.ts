import { computed, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { useNameEditor } from './useNameEditor'

test.each([200, 503])('FT-001-AC-002 · поздний ответ %i для А не изменяет данные, ошибку и ввод', async status => {
  const card = { id: 'a', personId: 'first', revision: 1, name: 'А', variants: ['A'] }
  const family = ref({ treeId: 'tree', personId: 'first', links: [], marriages: [],
    cards: [card, { ...card, id: 'b', personId: 'second', name: 'Б' }] })
  const selected = ref(0)
  const target = computed(() => family.value.cards[selected.value])
  const editor = useNameEditor(family, target, vi.fn(), vi.fn(), vi.fn())
  const responses: ((value: Response) => void)[] = []
  const signals: AbortSignal[] = []
  vi.stubGlobal('fetch', (_url: string, options: RequestInit) => {
    signals.push(options.signal!)
    return new Promise<Response>(resolve => responses.push(resolve))
  })
  const respond = async (index: number, revision: number) => {
    responses[index](Response.json({ tree: { ...family.value, cards: [{ ...card, revision, name: 'А' + revision }] } }))
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  try {
    editor.openEditor()
    await nextTick()
    editor.draft.value!.name = 'Новое имя'
    expect(target.value.name).toBe('А')
    selected.value = 1
    await nextTick()
    expect(editor.draft.value).toBeUndefined()
    selected.value = 0
    await nextTick()
    await respond(1, 3)
    expect(signals[0].aborted).toBe(true)
    if (status === 200) await respond(0, 4)
    else {
      responses[0](new Response(null, { status }))
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    expect(editor.draft.value?.error).toBe('')
    expect(target.value.name).toBe('А3')
    expect(editor.draft.value?.base.revision).toBe(1)
    expect(editor.draft.value?.name).toBe('Новое имя')
    expect(editor.conflict.value).toBe(true)
    editor.draft.value!.name = 'А'
    await nextTick()
    expect(editor.draft.value?.name).toBe('А3')
    expect(editor.changed.value).toBe(false)
  } finally {
    vi.unstubAllGlobals()
  }
})
