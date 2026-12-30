import { expect, test } from 'vitest'
import { centralPeople, divorcePresentation, familyCurve, familyLayout } from './familyLayout'

const tree = {
  treeId: 'f', personId: 'a',
  cards: ['a', 'z', 'b', 'c', 'd', 'e', 'g', 'h'].map(personId => ({
    id: 'c' + personId, personId, name: 'Али', revision: 1, variants: [],
  })),
  links: [{ childId: 'c', parentId: 'a', certainty: 'confirmed' as const, role: 'primary' as const }, { childId: 'a', parentId: 'd', certainty: 'confirmed' as const, role: 'primary' as const }, { childId: 'd', parentId: 'g', certainty: 'confirmed' as const, role: 'primary' as const }],
  marriages: [
    { id: '1', firstId: 'a', secondId: 'e', active: false },
    { id: '2', firstId: 'z', secondId: 'a', active: true },
    { id: '3', firstId: 'a', secondId: 'z', active: true },
    { id: '4', firstId: 'a', secondId: 'b', active: true },
  ],
}

test('Состав центра считается до скрытия, по разным ID и только действующим бракам', () => {
  const original = structuredClone(tree)
  const center = (layout: ReturnType<typeof familyLayout>) =>
    layout.people.filter(p => p.central).map(p => [p.card.personId, p.x])
  const single = familyLayout(tree, 100)
  expect(center(single)).toEqual([['a', 0]])
  const hidden = familyLayout(tree, 100, new Set(['b']))
  expect(hidden.people.some(p => p.card.personId === 'b')).toBe(false)
  expect(center(hidden)).toEqual(center(single))
  expect(center(familyLayout({ ...tree, personId: 'z' }, 100))).toEqual([['z', -31], ['a', 31]])
  expect(center(familyLayout({ ...tree, marriages: tree.marriages.slice(0, 3) }, 100))).toEqual([['a', -31], ['z', 31]])
  expect(center(familyLayout({ ...tree, marriages: [] }, 100))).toEqual([['a', 0]])
  expect(tree).toEqual(original)
})

test('Поколения по ролям концов связи независимо от порядка карточек', () => {
  const { people } = familyLayout({ ...tree, cards: [...tree.cards].reverse() }, 100)
  const y = (id: string) => people.find(p => p.card.personId === id)!.y
  expect(y('c')).toBeLessThan(y('a'))
  expect(y('a')).toBeLessThan(y('d'))
  expect(y('d')).toBeLessThan(y('g'))
})

test('Высокая подпись сдвигает нижние поколения и их связи', () => {
  const before = familyLayout(tree, 100)
  const after = familyLayout(tree, 100, undefined, { labelHeights: new Map([['a', 120]]) })
  const y = (layout: typeof before, id: string) => layout.people.find(p => p.card.personId === id)!.y
  expect(y(after, 'a')).toBe(y(before, 'a'))
  expect(y(after, 'd') - y(after, 'a')).toBeGreaterThan(220)
  expect(y(after, 'g') - y(after, 'd')).toBe(y(before, 'g') - y(before, 'd'))
  expect(after.paths[1]).not.toBe(before.paths[1])
})

test('FT-001-AC-012 · одна S-кривая с противоположными смещениями 20% на 38% и 62%', () => {
  const child = { card: { personId: 'c' }, x: 12, y: -10 }
  const parent = { card: { personId: 'p' }, x: 112, y: 40 }
  expect(familyCurve(child, parent)).toMatchObject({
    childId: 'c', parentId: 'p', d: 'M12 -10 C40 29 84 1 112 40',
  })
})


test('FT-003-AC-002 · повторный союз не переносит метку развода на действующий центр', () => {
  const old = { id: 'old', firstId: 'a', secondId: 'b', active: false }
  const current = { id: 'current', firstId: 'b', secondId: 'a', active: true }
  const other = { id: 'other', firstId: 'a', secondId: 'e', active: false }
  const family = { ...tree, marriages: [old, current, other] }
  expect(centralPeople(family)).toEqual(['a', 'b'])
  expect([...divorcePresentation(family, 'a').markers]).toEqual([['e', other]])
  expect(divorcePresentation(family, 'a', old.id)).toEqual({ markers: new Map(), historical: old })
  expect(divorcePresentation(family, 'a', current.id)).toEqual({ markers: new Map() })
  expect([...divorcePresentation(family, 'e').markers]).toEqual([['e', other]])
  const noCurrent = { ...family, marriages: [old, other] }
  expect(centralPeople(noCurrent)).toEqual(['a'])
  expect(divorcePresentation(noCurrent, 'a', old.id).markers.get('b')).toEqual(old)
})
