import { familyCurve, type familyLayout } from './familyLayout'

type Layout = ReturnType<typeof familyLayout>

type Person = Layout['people'][number]
type Edge = Layout['edges'][number]
type Projection = { adjusted: Map<Person, Person>, curves: Map<Edge, Edge> }

export function portraitWidth(p: Person) {
  const radius = p.central ? p.diameter / 2 : p.diameter
  return Math.ceil(Math.abs(p.x) + Math.max(p.labelWidth / 2, radius) + 4) * 2
}

// Измеряем только раскрытые подписи. Добавочный отступ нужен под рядом,
// но сам ряд и его связи из-за высоты подписи не сдвигаются.
export function visibleFamily(layout: Layout, open: ReadonlySet<string>,
                              heights: ReadonlyMap<string, number> = new Map(), previous?: Projection) {
  const shown = layout.people.filter(p => open.has(p.card.personId))
  const extra = new Map<number, number>()
  for (const p of shown) {
    const height = heights.get(p.card.personId)
    if (!p.manual && height && height > 31) extra.set(p.y, Math.max(extra.get(p.y) ?? 0, height - 31))
  }
  const offsets = new Map<number, number>()
  let shift = 0
  for (const y of [...new Set(shown.map(p => p.y))].sort((a, b) => a - b)) {
    offsets.set(y, shift)
    shift += extra.get(y) ?? 0
  }
  const adjusted = new Map<Person, Person>()
  const points = new Map<string, Person>()
  const people = shown.map(p => {
    const id = p.card.personId
    const y = p.y + (p.manual ? 0 : offsets.get(p.y)!)
    const labelHeight = heights.get(id) ?? p.labelHeight
    const old = previous?.adjusted.get(p) ?? p
    const point = old.y === y && old.labelHeight === labelHeight ? old : { ...p, y, labelHeight }
    if (point !== p) adjusted.set(p, point)
    points.set(id, point)
    return point
  })
  const curves = new Map<Edge, Edge>()
  const paths = layout.edges.filter(e => open.has(e.parentId) && open.has(e.childId)).map(e => {
    const a = points.get(e.childId)!
    const b = points.get(e.parentId)!
    const prior = previous?.curves.get(e) ?? e
    if (prior.startY === a.y && prior.endY === b.y) {
      if (prior !== e) curves.set(e, prior)
      return prior
    }
    const curve = familyCurve(a, b)
    curves.set(e, curve)
    return curve
  })
  let width = 0
  let top = layout.height
  let bottom = 0
  for (const p of people) {
    // Оставляем место до предельного размера, чтобы соседние узлы не прыгали при Ctrl + колесе.
    const radius = p.central ? p.diameter / 2 : p.diameter
    width = Math.max(width, portraitWidth(p))
    top = Math.min(top, p.y - radius - 8)
    bottom = Math.max(bottom, p.y + radius + p.labelHeight + 16)
  }
  return { adjusted, curves, people, paths, top, width, height: Math.ceil(bottom - top) }
}

type Viewport = { x: number, y: number, width: number, height: number }

export function inViewport(fragment: ReturnType<typeof visibleFamily>, viewport: Viewport, selected?: string) {
  const margin = 160
  const { x, y, width, height } = viewport
  const left = x - margin, right = x + width + margin
  const top = y - margin, bottom = y + height + margin
  const showsPerson = (p: Person) => p.card.personId === selected ||
    (p.x >= left && p.x <= right && p.y + p.labelHeight >= top && p.y <= bottom)
  // Кривая лежит внутри границ её четырёх контрольных точек.
  const showsPath = (e: Edge) =>
    e.left <= right && e.right >= left && e.top <= bottom && e.bottom >= top
  return {
    showsPerson, showsPath,
    people: new Set(fragment.people.filter(showsPerson)),
    paths: new Set(fragment.paths.filter(showsPath)),
  }
}
