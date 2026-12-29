import { expect, test } from 'vitest'
import { familyLayout } from './familyLayout'
import { visibleFamily } from './visibleFamily'
import { dragScene, movePortrait } from './portraitDrag'
import { overlapsNeighbor, returnPosition } from './portraitReturn'

test('Проверяем только переносимый круг по текущим радиусам, касание разрешено', () => {
  const layout = familyLayout({
    treeId: 'f', personId: 'a',
    cards: [...'abcd'].map(personId => ({ personId, id: 'c' + personId, name: personId, variants: [], revision: 1 })),
    marriages: [{ id: 'm', firstId: 'a', secondId: 'b', active: true }],
    links: ['c', 'd'].map(parentId => ({ childId: 'a', parentId })),
  }, 100)
  const scene = dragScene(visibleFamily(layout, layout.initial), new Map())
  const sizes = new Map([['c', .5], ['d', 2]])
  const { x, y } = scene.points.get('d')!
  movePortrait(scene, 'c', { x: x + 54, y: y + 72 })
  expect(overlapsNeighbor(scene, 'c', sizes)).toBe(false)
  movePortrait(scene, 'c', { x: x + 54, y: y + 71 })
  expect(overlapsNeighbor(scene, 'c', sizes)).toBe(true)
  for (const id of ['a', 'b']) {
    const center = scene.points.get(id)!
    movePortrait(scene, 'c', { x: center.x * 2, y: center.y })
    expect(overlapsNeighbor(scene, 'c', sizes)).toBe(true)
  }
})

test('Возврат вдоль смещения заканчивается ровно через две секунды', () => {
  const origin = { x: -15, y: 20 }
  const released = { x: 85, y: -180 }
  expect(returnPosition(origin, released, 0)).toEqual(released)
  const p = returnPosition(origin, released, 500)
  expect(p.x).toBeLessThan(origin.x)
  expect(p.y - origin.y).toBeCloseTo(-2 * (p.x - origin.x))
  expect(returnPosition(origin, released, 1999)).not.toEqual(origin)
  for (const ms of [2000, 2016]) expect(returnPosition(origin, released, ms)).toEqual(origin)
})
