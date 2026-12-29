import { test, expect } from 'vitest'
import { portraitScale, treeScale, wheelPixels } from './treeZoom'

test('FT-001-AC-005 · относительные пределы сохраняются при отдалении', () => {
  const small = portraitScale(1, 900)
  const big = portraitScale(small, -2000)
  expect([80 * small, 80 * big]).toEqual([40, 160])
  const zoom = treeScale(1, 400)
  expect([80 * big * zoom, 80 * zoom]).toEqual([128, 64])
  expect([treeScale(1, 4000), treeScale(1, -4000)]).toEqual([.65, 1.6])
  expect(wheelPixels(50, 1)).toBe(wheelPixels(1, 2))
  expect(wheelPixels(100, 0)).toBe(100)
})

test('FT-001-AC-010 · каждый диаметр ограничен независимо', () => {
  const resize = (sizes: number[], delta: number) => sizes.map(size => portraitScale(size, delta))
  const up = resize([1, 2], -200)
  expect(up).toEqual([1.2, 2])
  const down = resize(up, 800)
  expect(down).toEqual([.5, 1.2])
  expect(resize(down, 800)).toEqual([.5, .5])
})
