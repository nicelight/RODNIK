import { expect, test } from 'vitest'
import { familyLayout } from './familyLayout'
import { branchReach, foldsToReveal, inViewport, openedBranches, visibleFamily } from './visibleFamily'

test('При раскрытии не меняются ручные позиции, соседние кривые и исходные данные', () => {
  const tree = {
    treeId: 'f', personId: 'a',
    cards: [...'abcdefghi'].map(personId => ({ personId, id: 'c' + personId, name: personId, revision: 1, variants: [] })),
    links: ['ab', 'bc', 'cd', 'ae', 'ef', 'fg', 'hi'].map(([childId, parentId]) => ({ childId, parentId, certainty: 'confirmed' as const, role: 'primary' as const })),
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
    links: [{ childId: 'a', parentId: 'b', certainty: 'confirmed' as const, role: 'primary' as const }, { childId: 'b', parentId: 'c', certainty: 'confirmed' as const, role: 'primary' as const }],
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
    links: ['ab', 'bc', 'cd', 'de', 'af', 'fg', 'gh'].map(([childId, parentId]) => ({ childId, parentId, certainty: 'confirmed' as const, role: 'primary' as const })),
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


test('FT-003-AC-002 · сворачивание супруги сохраняет общий путь, ручные позиции и состав центра', () => {
  const tree = {
    treeId: 'f', personId: 'a',
    cards: [...'abcdefgh'].map(personId => ({ personId, id: 'c' + personId, name: personId, revision: 1, variants: [] })),
    // b и c — супруги. d имеет родителей a и c; e — только c.
    // f — родитель a, а g/h — отдельная семья.
    links: ['da', 'dc', 'ec', 'af', 'gh'].map(([childId, parentId]) =>
      ({ childId, parentId, certainty: 'confirmed' as const, role: 'primary' as const })),
    marriages: [{ id: 'first', firstId: 'a', secondId: 'b', active: true },
      { id: 'second', firstId: 'a', secondId: 'c', active: true }],
  }
  const positions = new Map([['f', { x: 130, y: 320 }]])
  const layout = familyLayout(tree, 90, undefined, { positions })
  const folded = new Set(['c'])
  const revealed = new Set<string>()
  const open = openedBranches(layout, revealed, folded)
  expect([...layout.center]).toEqual(['a'])
  expect([...open].sort()).toEqual([...'abdfgh'])
  const view = visibleFamily(layout, open)
  expect(view.people.find(p => p.card.personId === 'f')).toMatchObject(positions.get('f')!)
  expect(view.paths.map(p => p.childId + p.parentId)).toContain('da')
  expect(view.paths.map(p => p.childId + p.parentId)).not.toContain('dc')
  expect(foldsToReveal(layout, folded, 'e')).toEqual(['c'])
  expect(foldsToReveal(layout, folded, 'd')).toEqual([])
  const restored = openedBranches(layout, revealed, new Set())
  expect([...restored].sort()).toEqual([...'abcdefgh'])
  const afterDivorce = familyLayout({ ...tree, marriages: [{ ...tree.marriages[0], active: false }, tree.marriages[1]] },
    90, undefined, { positions })
  expect(afterDivorce.center).toEqual(['a', 'c'])
  const afterView = visibleFamily(afterDivorce, openedBranches(afterDivorce, revealed, folded))
  expect(afterView.people.filter(p => p.central).map(p => p.card.personId)).toEqual(['a', 'c'])
  expect(afterView.people.find(p => p.card.personId === 'f')).toMatchObject(positions.get('f')!)
})


test('FT-003-AC-003 · дополнительный биологический край только прямой; альтернативный основной путь сохраняется', () => {
  const tree = {
    treeId: 'f', personId: 'a',
    cards: [...'abcdefghi'].map(personId => ({ personId, id: 'c' + personId, name: personId, revision: 1, variants: [] })),
    // b — основной родитель a, c — его мать. d — биородитель a; e — другой ребёнок d, f — родитель d.
    // g также непосредственно связан с d дополнительным ребром; h/i — независимая семья.
    links: ['ab', 'bc', 'ed', 'df', 'ih'].map(([childId, parentId]) =>
      ({ childId, parentId, certainty: 'confirmed' as const, role: 'primary' as const })),
    marriages: [],
  }
  const additional = [{ childId: 'a', parentId: 'd', certainty: 'unconfirmed' as const, role: 'additionalBiological' as const },
    { childId: 'd', parentId: 'g', certainty: 'confirmed' as const, role: 'additionalBiological' as const }]
  const family = { ...tree, links: [...tree.links, ...additional] }
  const layout = familyLayout(family, 90)
  expect([...layout.initial].sort()).toEqual([...'abcdhi'])
  expect(layout.people).toHaveLength(family.cards.length)
  expect(layout.edges).toHaveLength(family.links.length)
  const view = visibleFamily(layout, layout.initial)
  expect(view.paths).toContainEqual(expect.objectContaining({ childId: 'a', parentId: 'd', role: 'additionalBiological', certainty: 'unconfirmed' }))
  expect(view.people.map(p => p.card.personId)).not.toContain('e')
  const base = branchReach(layout, new Set(), new Set())
  expect(base.visible.has('d')).toBe(true)
  expect(base.expanded.has('d')).toBe(false)
  expect(base.visible.has('e')).toBe(false)
  expect(base.visible.has('g')).toBe(false)
  expect(foldsToReveal(layout, new Set(['d']), 'd')).toEqual(['d'])
  // Только самостоятельный выбор d разрешает посмотреть его собственные факты.
  const explicit = new Set(['d'])
  expect(branchReach(layout, new Set(), explicit).expanded.has('d')).toBe(true)
  expect(branchReach(layout, new Set(), explicit).visible.has('e')).toBe(true)
  const independent = openedBranches(layout, new Set(['e', 'f']), new Set(), explicit)
  expect(independent.has('e')).toBe(true)
  expect(openedBranches(layout, new Set(['e', 'f']), new Set(['d']), explicit).has('e')).toBe(false)
  // Общий основной родитель даёт настоящий альтернативный путь к e.
  const alternate = familyLayout({ ...family, links: [...family.links,
    { childId: 'e', parentId: 'b', certainty: 'confirmed', role: 'primary' }] }, 90)
  expect(alternate.initial.has('e')).toBe(true)
  expect(branchReach(alternate, new Set(), new Set()).expanded.has('d')).toBe(true)
  expect(openedBranches(alternate, new Set(), new Set(['d'])).has('e')).toBe(true)
})
