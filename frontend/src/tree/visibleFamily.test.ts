import { expect, test } from 'vitest'
import { familyLayout } from './familyLayout'
import { inViewport, visibleFamily } from './visibleFamily'

test('При раскрытии не меняются ручные позиции, соседние кривые и исходные данные', () => {
  const tree = {
    treeId: 'f', personId: 'a',
    cards: [...'abcdefghi'].map(personId => ({ personId, id: 'c' + personId, name: personId, revision: 1, variants: [] })),
    links: ['ab', 'bc', 'cd', 'ae', 'ef', 'fg', 'hi'].map(([childId, parentId]) => ({ childId, parentId })),
    marriages: [],
  }
  const original = structuredClone(tree)
  const positions = new Map([['f', { x: 213, y: 312 }], ['d', { x: -100, y: 540 }]])
  const layout = familyLayout(tree, 100, undefined, { positions })
  const before = visibleFamily(layout, layout.initial)
  expect(before.people.map(p => p.card.personId).sort()).toEqual([...'abcefhi'])
  const open = new Set(layout.initial)
  for (const [id] of layout.neighbors.get('c')!) open.add(id)
  const after = visibleFamily(layout, open)
  expect(after.people.map(p => p.card.personId).sort()).toEqual([...'abcdefhi'])
  for (const [id, coords] of positions) expect(after.people.find(p => p.card.personId === id)).toMatchObject(coords)
  for (const p of before.people) expect(after.people).toContain(p)
  for (const edge of before.paths) expect(after.paths).toContain(edge)
  expect(after.paths.find(e => e.parentId === 'd')?.d).toMatch(/-100 540$/)
  expect(tree).toEqual(original)
})

test('Через окно проходит связь без видимых концов', () => {
  const tree = {
    treeId: 'f', personId: 'a',
    cards: [...'abc'].map(personId => ({ personId, id: 'c' + personId, name: personId, revision: 1, variants: [] })),
    links: [{ childId: 'a', parentId: 'b' }, { childId: 'b', parentId: 'c' }],
    marriages: [],
  }
  const positions = new Map([['b', { x: 1100, y: 40 }], ['c', { x: 1300, y: 40 }]])
  const layout = familyLayout(tree, 100, undefined, { positions })
  const shown = inViewport(visibleFamily(layout, layout.initial), { x: 400, y: 0, width: 300, height: 100 })
  expect(shown.people.size).toBe(0)
  expect([...shown.paths].map(p => p.parentId)).toEqual(['b'])
})

test('После измерения длинной подписи меняются только линии с подвижным концом ниже неё', () => {
  const tree = {
    treeId: 'f', personId: 'a',
    cards: [...'abcdefgh'].map(personId => ({ personId, id: 'c' + personId, name: personId, revision: 1, variants: [] })),
    links: ['ab', 'bc', 'cd', 'de', 'af', 'fg', 'gh'].map(([childId, parentId]) => ({ childId, parentId })),
    marriages: [],
  }
  const layout = familyLayout(tree, 70)
  const open = new Set([...layout.initial, 'd'])
  const before = visibleFamily(layout, open)
  const heights = new Map([['d', 36]])
  const after = visibleFamily(layout, open, heights, before)
  expect(after.people.find(p => p.card.personId === 'd')?.labelHeight).toBe(36)
  expect(after.paths).toHaveLength(5)
  after.paths.forEach((edge, i) => expect(edge).toBe(before.paths[i]))
  expect(after.curves.size).toBe(0)
  open.add('e')
  const deeper = visibleFamily(layout, open, heights, after)
  expect(deeper.curves.size).toBe(1)
  const moved = deeper.paths.find(e => e.parentId === 'e')!
  expect(moved.endY).toBe(layout.edges.find(e => e.parentId === 'e')!.endY + 5)
  expect(deeper.paths.some(e => e.parentId === 'h')).toBe(false)
  const adjacent = visibleFamily(layout, new Set([...open, 'h']), heights, deeper)
  expect(adjacent.paths.find(e => e.parentId === 'e')).toBe(moved)
})
