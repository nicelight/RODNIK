import type { dragScene, Point } from './portraitDrag'

type Scene = ReturnType<typeof dragScene>

export function overlapsNeighbor(scene: Scene, origins: ReadonlyMap<string, Point>, sizes: ReadonlyMap<string, number>) {
  const radius = (p: Scene['people'][number]) => p.diameter * (p.central ? 1 : sizes.get(p.card.personId) ?? 1) / 2
  for (const id of origins.keys()) {
    const person = scene.points.get(id)
    if (!person) continue
    const r = radius(person)
    if (scene.people.some(other => !origins.has(other.card.personId) &&
      (other.x - person.x) ** 2 + (other.y - person.y) ** 2 < (r + radius(other)) ** 2)) return true
  }
  return false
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
