import type { Point } from './portraitDrag'

type Portrait = Point & { central: boolean, card: { personId: string } }

export function selectionBox(a: Point, b: Point) {
  return {
    left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y),
  }
}

export function portraitsInside(people: readonly Portrait[], box: ReturnType<typeof selectionBox>) {
  const ids = new Set<string>()
  for (const { central, x, y, card } of people) {
    if (!central && x >= box.left && x <= box.left + box.width &&
        y >= box.top && y <= box.top + box.height) ids.add(card.personId)
  }
  return ids
}
