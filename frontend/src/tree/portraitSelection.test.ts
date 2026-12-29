import { expect, test } from 'vitest'
import { portraitsInside, selectionBox } from './portraitSelection'

test('Рамка в обратном направлении включает центры на границе и пропускает закреплённую пару', () => {
  const people = [-3, -2, -1, 1, 2, 3].map(x => ({
    x, y: x, central: Math.abs(x) === 1, card: { personId: String(x) },
  }))
  const box = selectionBox({ x: 2, y: 4 }, { x: -5, y: -2 })
  expect([...portraitsInside(people, box)]).toEqual(['-2', '2'])
})
