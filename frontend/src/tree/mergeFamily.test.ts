import { expect, test } from 'vitest'
import { mergeFamily } from './mergeFamily'
import type { components } from '../record-api'

test('Поздний снимок дополняет связи, сохраняя добавление, правку вариантов и развод', () => {
  const first = { id: 'ca', personId: 'a', name: 'Вера', variants: ['Веранда'], revision: 1 }
  const second = { ...first, id: 'cb', personId: 'b', name: 'Али', variants: [] }
  const marriage = { id: 'm', firstId: 'a', secondId: 'b', active: true }
  const tree: NonNullable<components['schemas']['FamilyTree']> = {
    treeId: 'tree', personId: 'a', cards: [first, second], links: [], marriages: [marriage],
  }
  const snapshot = structuredClone(tree)
  const child = { ...second, id: 'cc', personId: 'c', name: 'Лола' }
  const edge = { parentId: 'a', childId: 'c', role: 'primary', certainty: 'confirmed' } as const
  mergeFamily(tree, { cards: [child], links: [edge] })
  const updated = { ...first, variants: [], revision: 2 }
  mergeFamily(tree, { cards: [updated], marriages: [{ ...marriage, active: false }] })
  const other = { ...edge, parentId: 'b', childId: 'a' }
  snapshot.links.push(other)
  mergeFamily(tree, snapshot)
  mergeFamily(tree, { links: [edge, other] })
  expect(tree.cards).toEqual([updated, second, child])
  expect(tree.links).toEqual([edge, other])
  expect(tree.marriages).toEqual([{ ...marriage, active: false }])
  expect(mergeFamily(tree, { cards: [first, second] })).toEqual(['cb'])
})
