import { familyCurve } from './familyLayout'
import { portraitWidth, type visibleFamily } from './visibleFamily'

export type Point = { x: number, y: number }
type View = ReturnType<typeof visibleFamily>

export function dragPosition(origin: Point, down: Point, pointer: Point, scale: number) {
  return { x: origin.x + (pointer.x - down.x) / scale, y: origin.y + (pointer.y - down.y) / scale }
}

// Подвижная проекция отделена от исходной раскладки и кэша раскрытых ветвей.
export function dragScene(view: View, positions: ReadonlyMap<string, Point>) {
  let width = view.width
  const people = view.people.map(p => {
    if (p.central) return p
    const position = positions.get(p.card.personId)
    const point = { ...p, ...position }
    if (position) width = Math.max(width, portraitWidth(point))
    return point
  })
  const points = new Map(people.map(p => [p.card.personId, p]))
  const paths = view.paths.map(edge => {
    const a = points.get(edge.childId)!
    const b = points.get(edge.parentId)!
    return positions.has(edge.childId) || positions.has(edge.parentId) ? familyCurve(a, b) : { ...edge }
  })
  const incident = new Map<string, typeof paths>()
  for (const edge of paths) {
    for (const id of [edge.childId, edge.parentId]) {
      if (!incident.has(id)) incident.set(id, [])
      incident.get(id)!.push(edge)
    }
  }
  return { ...view, width, people, paths, points, incident }
}

export function movePortrait(scene: ReturnType<typeof dragScene>, id: string, position: Point) {
  const person = scene.points.get(id)
  if (!person || person.central) return
  Object.assign(person, position)
  for (const edge of scene.incident.get(id) ?? []) {
    Object.assign(edge, familyCurve(scene.points.get(edge.childId)!, scene.points.get(edge.parentId)!))
  }
}
