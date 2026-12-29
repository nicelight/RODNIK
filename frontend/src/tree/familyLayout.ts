import { overlap } from '../../../docs/design/rodnik-preferences.json'
import type { components } from '../record-api'

type Family = NonNullable<components['schemas']['FamilyTree']>

export function centralPeople(tree: Family) {
  const owner = tree.personId
  const spouses = new Set<string>()
  for (const { firstId, secondId, active } of tree.marriages) {
    if (!active) continue
    if (firstId === owner) spouses.add(secondId)
    if (secondId === owner) spouses.add(firstId)
  }
  return spouses.size === 1 ? [owner, ...spouses] : [owner]
}

// От владельца по кратчайшему пути. Вниз по экрану идём к родителям.
function generations(tree: Family, center: string[]) {
  const neighbors = new Map<string, [string, number][]>()
  for (const card of tree.cards) neighbors.set(card.personId, [])
  for (const { parentId, childId } of tree.links) {
    neighbors.get(childId)?.push([parentId, 1])
    neighbors.get(parentId)?.push([childId, -1])
  }
  for (const { firstId, secondId } of tree.marriages) {
    neighbors.get(firstId)?.push([secondId, 0])
    neighbors.get(secondId)?.push([firstId, 0])
  }
  const levels = new Map(center.map(id => [id, 0]))
  // Отдельно добавленные семьи ещё не связаны с центральной карточкой.
  // Видны первые два шага от центра и от начала каждой отдельной семьи.
  const initial = new Set<string>()
  const queue = center.map(id => ({ id, depth: 0 }))
  let cursor = 0
  for (const seed of [tree.personId, ...neighbors.keys()]) {
    if (!levels.has(seed)) {
      levels.set(seed, 0)
      queue.push({ id: seed, depth: 0 })
    }
    while (cursor < queue.length) {
      const { id, depth } = queue[cursor++]
      if (depth <= 2) initial.add(id)
      const level = levels.get(id)!
      for (const [next, step] of neighbors.get(id) ?? []) {
        if (levels.has(next)) continue
        levels.set(next, level + step)
        queue.push({ id: next, depth: depth + 1 })
      }
    }
  }
  return { levels, neighbors, initial }
}

type View = {
  positions?: ReadonlyMap<string, { x: number, y: number }>
  width?: number
  labelHeights?: ReadonlyMap<string, number>
}

export function familyLayout(tree: Family, diameter: number, hidden: ReadonlySet<string> = new Set(),
                             { labelHeights = new Map(), width = Infinity, positions: manual }: View = {}) {
  const center = centralPeople(tree)
  const { levels, neighbors, initial } = generations(tree, center)
  const rows = new Map<number, Family['cards']>()
  for (const card of tree.cards) {
    if (center.includes(card.personId) || hidden.has(card.personId)) continue
    const level = levels.get(card.personId) ?? 0
    if (!rows.has(level)) rows.set(level, [])
    rows.get(level)!.push(card)
  }

  const halfDistance = center.length === 2 ? diameter * (100 - overlap) / 200 : 0
  // С каждой стороны от оси оставляем одинаковое число колонок.
  const columns = center.length + 2 * Math.ceil((rows.get(0)?.length ?? 0) / 2)
  const step = Math.max(diameter + 8, Math.min(diameter * 1.4, (width - 8) / columns))
  const top = Math.min(0, ...rows.keys())
  const bottom = Math.max(0, ...rows.keys())
  const offsets = new Map<number, number>()
  let height = 0
  for (let level = top; level <= bottom; level++) {
    offsets.set(level, height + diameter / 2 + 8)
    let tallest = 0
    if (level === 0) {
      for (const id of center) tallest = Math.max(tallest, labelHeights.get(id) ?? 0)
    }
    for (const card of rows.get(level) ?? []) {
      tallest = Math.max(tallest, labelHeights.get(card.personId) ?? 0)
    }
    height += diameter + Math.max(52, tallest + 21)
  }
  const people = center.map((id, i) => ({
    card: tree.cards.find(c => c.personId === id)!,
    x: (i * 2 - 1) * halfDistance || 0,
    y: offsets.get(0)!,
    labelHeight: labelHeights.get(id) ?? 24, diameter, manual: false, central: true, labelWidth: step - 8,
  }))
  for (const [level, cards] of rows) {
    cards.forEach((card, i) => {
      // В среднем ряду свободные места чередуются справа и слева от центра.
      const x = level === 0
        ? (i % 2 ? -1 : 1) * step * ((center.length + 1) / 2 + Math.floor(i / 2))
        : step * (i - (cards.length - 1) / 2)
      people.push({
        card, x, y: offsets.get(level)!, ...manual?.get(card.personId), manual: manual?.has(card.personId) ?? false,
        labelHeight: labelHeights.get(card.personId) ?? 24, diameter: Math.max(44, diameter * .72), central: false,
        labelWidth: level !== 0 && cards.length === 1 ? Math.min(width - 32, 2 * step) : step - 8,
      })
    })
  }

  const positions = new Map(people.map(person => [person.card.personId, person]))
  const edges = tree.links.flatMap(({ parentId, childId }) => {
    const a = positions.get(childId)
    const b = positions.get(parentId)
    if (!a || !b) return []
    return [familyCurve(a, b)]
  })
  return { people, initial, neighbors, edges, paths: edges.map(e => e.d), height, pair: center.length === 2 }
}

type Point = { x: number, y: number, card: { personId: string } }

export function familyCurve(a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const x1 = a.x + .38*dx - .2*dy
  const y1 = a.y + .38*dy + .2*dx
  const x2 = a.x + .62*dx + .2*dy
  const y2 = a.y + .62*dy - .2*dx
  return {
    childId: a.card.personId, parentId: b.card.personId, startY: a.y, endY: b.y,
    d: `M${a.x} ${a.y} C${x1} ${y1} ${x2} ${y2} ${b.x} ${b.y}`,
    left: Math.min(a.x, x1, x2, b.x), right: Math.max(a.x, x1, x2, b.x),
    top: Math.min(a.y, y1, y2, b.y), bottom: Math.max(a.y, y1, y2, b.y),
  }
}
