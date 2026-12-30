import { familyCurve, type familyLayout } from './familyLayout'

type Layout = ReturnType<typeof familyLayout>

type Person = Layout['people'][number]
type Edge = Layout['edges'][number]
type Projection = { adjusted: Map<Person, Person>, curves: Map<Edge, Edge> }

// Свёрнутая ветвь скрывает корень и людей, доступных только через него.
// Дополнительная связь позволяет увидеть непосредственный конец, но
// автоматически проходить через него в другую родословную нельзя.
export function branchReach(layout: Layout, folded: ReadonlySet<string>, extraRoots: ReadonlySet<string>) {
  const blocked = new Set([...folded].filter(id => !layout.center.includes(id)))
  const expanded = new Set([...layout.roots, ...extraRoots].filter(id => !blocked.has(id)))
  const queue = [...expanded]
  const visible = new Set(queue)
  for (let i = 0; i < queue.length; i++) {
    for (const [id, , terminal] of layout.neighbors.get(queue[i]) ?? []) {
      if (blocked.has(id)) continue
      visible.add(id)
      if (terminal || expanded.has(id)) continue
      expanded.add(id)
      queue.push(id)
    }
  }
  return { visible, expanded }
}

export function reachableBranches(layout: Layout, folded: ReadonlySet<string>, extraRoots = new Set<string>()) {
  return branchReach(layout, folded, extraRoots).visible
}

export function openedBranches(layout: Layout, revealed: ReadonlySet<string>, folded: ReadonlySet<string>,
                               extraRoots = new Set<string>()) {
  const open = new Set([...layout.initial, ...revealed, ...layout.center])
  if (!folded.size) return open
  const allowed = reachableBranches(layout, folded, extraRoots)
  return new Set([...open].filter(id => allowed.has(id)))
}

// При явном переходе к скрытому человеку восстанавливаем нужную ветвь,
// не продолжая путь через дополнительную биологическую связь.
export function foldsToReveal(layout: Layout, folded: ReadonlySet<string>, personId: string,
                              extraRoots = new Set<string>()) {
  if (!folded.size || reachableBranches(layout, folded, extraRoots).has(personId)) return []
  const queue = [...new Set([...layout.roots, ...extraRoots])]
  const parent = new Map<string, string | undefined>(queue.map(id => [id, undefined]))
  // Отдельно фиксируем достижимость для продолжения: найденный
  // непосредственно биологический конец может также иметь основной путь.
  const expanded = new Set(queue)
  for (let i = 0; i < queue.length && !parent.has(personId); i++) {
    for (const [id, , terminal] of layout.neighbors.get(queue[i]) ?? []) {
      if (terminal) {
        if (id === personId) parent.set(id, queue[i])
        continue
      }
      if (expanded.has(id)) continue
      parent.set(id, queue[i])
      expanded.add(id)
      queue.push(id)
    }
  }
  if (!parent.has(personId)) return []
  const result: string[] = []
  for (let id: string | undefined = personId; id !== undefined; id = parent.get(id)) {
    if (folded.has(id)) result.push(id)
  }
  return result
}

// Запас до предельного размера исключает скачки при Ctrl + колесе.
export function includePortrait(bounds: { width: number, top: number, height: number }, p: Person) {
  const radius = p.central ? p.diameter / 2 : p.diameter
  const bottom = Math.max(bounds.top + bounds.height, p.y + radius + p.labelHeight + 16)
  bounds.width = Math.max(bounds.width, Math.ceil(Math.abs(p.x) + Math.max(p.labelWidth / 2, radius) + 4) * 2)
  bounds.top = Math.min(bounds.top, p.y - radius - 8)
  bounds.height = bottom - bounds.top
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
    const curve = familyCurve(a, b, e.certainty, e.role)
    curves.set(e, curve)
    return curve
  })
  const bounds = { width: 0, top: people[0]?.y ?? 0, height: 0 }
  for (const p of people) includePortrait(bounds, p)
  return { adjusted, curves, people, paths, ...bounds, height: Math.ceil(bounds.height) }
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
