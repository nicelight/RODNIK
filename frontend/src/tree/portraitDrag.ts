import { familyCurve } from './familyLayout'
import { includePortrait, type visibleFamily } from './visibleFamily'

export type Point = { x: number, y: number }
type View = ReturnType<typeof visibleFamily>

export function dragPosition(origin: Point, down: Point, pointer: Point, scale: number) {
  return { x: origin.x + (pointer.x - down.x) / scale, y: origin.y + (pointer.y - down.y) / scale }
}

// Подвижная проекция отделена от исходной раскладки и кэша раскрытых ветвей.
export function dragScene(view: View, positions: ReadonlyMap<string, Point>) {
  const bounds = { width: view.width, top: view.top, height: view.height }
  const people = view.people.map(p => {
    if (p.central) return p
    const position = positions.get(p.card.personId)
    const point = { ...p, ...position }
    if (position) includePortrait(bounds, point)
    return point
  })
  const points = new Map(people.map(p => [p.card.personId, p]))
  const paths = view.paths.map(edge => {
    const a = points.get(edge.childId)!
    const b = points.get(edge.parentId)!
    return positions.has(edge.childId) || positions.has(edge.parentId) ? familyCurve(a, b, edge.certainty, edge.role) : { ...edge }
  })
  const incident = new Map<string, typeof paths>()
  for (const edge of paths) {
    for (const id of [edge.childId, edge.parentId]) {
      if (!incident.has(id)) incident.set(id, [])
      incident.get(id)!.push(edge)
    }
  }
  return { ...view, ...bounds, people, paths, points, incident }
}

type Scene = ReturnType<typeof dragScene>

export function dragOrigins(scene: Scene, id: string, group: ReadonlySet<string>) {
  const origins = new Map<string, Point>()
  for (const key of group.has(id) ? group : [id]) {
    const person = scene.points.get(key)
    if (person && !person.central) origins.set(key, { x: person.x, y: person.y })
  }
  return origins
}

export function movePortraits(scene: Scene, origins: ReadonlyMap<string, Point>, delta: Point) {
  for (const [id, origin] of origins) {
    const person = scene.points.get(id)
    if (!person || person.central) continue
    person.x = origin.x + delta.x
    person.y = origin.y + delta.y
  }
  // Обновляем общую линию один раз, когда оба её конца уже на месте.
  for (const id of origins.keys()) {
    for (const edge of scene.incident.get(id) ?? []) {
      if (id === edge.parentId && origins.has(edge.childId)) continue
      Object.assign(edge, familyCurve(scene.points.get(edge.childId)!, scene.points.get(edge.parentId)!, edge.certainty, edge.role))
    }
  }
}
