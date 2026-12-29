import { expect, test } from 'vitest'
import { familyLayout } from './familyLayout'
import { visibleFamily } from './visibleFamily'
import { dragPosition, dragScene, dragOrigins, movePortraits } from './portraitDrag'

test('Смещение от точки захвата зависит от общего масштаба', () => {
  expect(dragPosition({ x: 40, y: 50 }, { x: 310, y: 215 }, { x: 250, y: 245 }, 1.5)).toEqual({ x: 0, y: 70 })
})

test('Движение меняет входящие и исходящие линии, сохраняя раскладку и соседнюю связь', () => {
  const layout = familyLayout({
    treeId: 'f', personId: 'a', marriages: [],
    cards: [...'abcd'].map(personId => ({ personId, id: 'c' + personId, name: personId, variants: [], revision: 1 })),
    links: ['ab', 'bc', 'ad'].map(([childId, parentId]) => ({ childId, parentId })),
  }, 100)
  const view = visibleFamily(layout, layout.initial)
  const scene = dragScene(view, new Map())
  const end = { x: 234, y: 123 }
  Object.freeze(scene.paths[2])
  const group = new Set(['a', 'b', 'c'])
  const origins = dragOrigins(scene, 'b', group)
  expect([...origins.keys()]).toEqual(['b', 'c'])
  const start = origins.get('b')!
  const delta = { x: end.x - start.x, y: end.y - start.y }
  movePortraits(scene, origins, end)
  movePortraits(scene, origins, delta)
  const c = origins.get('c')!
  const moved = { x: c.x + delta.x, y: c.y + delta.y }
  expect(scene.points.get('c')).toMatchObject(moved)
  expect(scene.points.get('a')).toMatchObject({ x: 0 })
  expect(scene.paths[0].d).toMatch(/234 123$/)
  expect(scene.paths[1].d).toMatch(/^M234 123 /)
  expect(view.paths[0].d).not.toEqual(scene.paths[0].d)
  expect(dragScene(view, new Map([['b', end], ['c', moved]])).paths).toEqual(scene.paths)
})
