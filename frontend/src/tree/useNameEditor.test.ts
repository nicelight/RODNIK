import { computed, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { useNameEditor } from './useNameEditor'

test('FT-001-AC-002 · поздний ответ для А не заменяет свежие данные и ввод', async () => {
  const card = { id: 'a', personId: 'first', revision: 1, name: 'А', variants: ['A'] }
  const family = ref({ treeId: 'tree', personId: 'first', links: [], marriages: [],
    cards: [card, { ...card, id: 'b', personId: 'second', name: 'Б' }] })
  const selected = ref(0)
  const target = computed(() => family.value.cards[selected.value])
  const editor = useNameEditor(family, target, vi.fn())
  const responses: ((value: Response) => void)[] = []
  vi.stubGlobal('fetch', () => new Promise<Response>(resolve => responses.push(resolve)))
  const respond = async (index: number, revision: number) => {
    responses[index](Response.json({ tree: { cards: [{ ...card, revision, name: 'А' + revision }] } }))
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
    await respond(0, 2)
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
