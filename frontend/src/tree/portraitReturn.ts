import type { dragScene, Point } from './portraitDrag'

type Scene = ReturnType<typeof dragScene>

export function overlapsNeighbor(scene: Scene, id: string, sizes: ReadonlyMap<string, number>) {
  const person = scene.points.get(id)!
  const radius = (p: Scene['people'][number]) => p.diameter * (p.central ? 1 : sizes.get(p.card.personId) ?? 1) / 2
  const r = radius(person)
  return scene.people.some(other => other.card.personId !== id &&
    (other.x - person.x) ** 2 + (other.y - person.y) ** 2 < (r + radius(other)) ** 2)
}

export const returnDuration = 2000

export function returnPosition(origin: Point, released: Point, elapsed: number): Point {
  if (elapsed >= returnDuration) return origin
  const t = elapsed / returnDuration
  // Два колебания. Огибающая ограничивает первый перелёт и сводит смещение к нулю.
  const fraction = Math.cos(4 * Math.PI * t) * (1 - t) / (1 + 25 * t)
  return {
    x: origin.x + (released.x - origin.x) * fraction,
    y: origin.y + (released.y - origin.y) * fraction,
  }
}
