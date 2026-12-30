import { overlap } from '../../../docs/design/rodnik-preferences.json'
import type { components } from '../record-api'

type Family = NonNullable<components['schemas']['FamilyTree']>
type Certainty = components['schemas']['ParentLink']['certainty']
type ParentRole = components['schemas']['ParentLink']['role']
type Neighbor = [id: string, step: number, terminal?: boolean]

type Marriage = components['schemas']['Marriage']

export function marriageCounterpart(marriage: Marriage, personId: string) {
  if (marriage.firstId === personId) return marriage.secondId
  if (marriage.secondId === personId) return marriage.firstId
}

function currentSpouses(tree: Family, personId: string) {
  const spouses = new Set<string>()
  for (const marriage of tree.marriages) {
    if (!marriage.active) continue
    const other = marriageCounterpart(marriage, personId)
    if (other) spouses.add(other)
  }
  return spouses
}

// Общий селектор для дерева и будущего личного таймлайна: только факты
// полного дерева, независимо от раскладки, фотографии и видимости ветви.
export function centralPeople(tree: Family) {
  const owner = tree.personId
  const spouses = currentSpouses(tree, owner)
  return spouses.size === 1 ? [owner, ...spouses] : [owner]
}

// Метка принадлежит записи брака. Действующую пару нельзя пометить
// как разведённую из-за прошлой записи или развода с третьим человеком.
export function divorcePresentation(tree: Family, anchor: string, selectedId?: string):
  { markers: Map<string, Marriage>, historical?: Marriage } {
  const markers = new Map<string, Marriage>()
  const current = currentSpouses(tree, anchor)
  const center = centralPeople(tree)
  for (const marriage of tree.marriages) {
    if (marriage.active || (selectedId && marriage.id !== selectedId)) continue
    const other = marriageCounterpart(marriage, anchor)
    if (!other) continue
    if (current.has(other)) {
      if (selectedId) return { markers, historical: marriage }
      continue
    }
    // Не кладём статус прежнего союза поверх другой текущей пары в центре.
    const endpoint = other === tree.personId || (center.length === 2 && center.includes(other)) ? anchor : other
    if (!markers.has(endpoint)) markers.set(endpoint, marriage)
  }
  return { markers }
}

// Прямой дополнительный биологический конец виден, но не является
// переходом для вычисления поколений и раскрытия родословной V1.
function generations(tree: Family, center: string[]) {
  const neighbors = new Map<string, Neighbor[]>()
  for (const card of tree.cards) neighbors.set(card.personId, [])
  for (const { parentId, childId, role } of tree.links) {
    const terminal = role === 'additionalBiological'
    neighbors.get(childId)?.push([parentId, 1, terminal])
    neighbors.get(parentId)?.push([childId, -1, terminal])
  }
  for (const { firstId, secondId } of tree.marriages) {
    neighbors.get(firstId)?.push([secondId, 0])
    neighbors.get(secondId)?.push([firstId, 0])
  }
  // Только определяем корни отдельных компонентов хранения, не поколения:
  // нельзя автоматически открыть вторую родословную как отдельную семью
  // лишь потому, что она связана с первой дополнительным ребром.
  const roots = [...center]
  const connected = new Set(roots)
  const component = [...roots]
  let componentCursor = 0
  for (const seed of [tree.personId, ...neighbors.keys()]) {
    if (!connected.has(seed)) {
      connected.add(seed)
      roots.push(seed)
      component.push(seed)
    }
    while (componentCursor < component.length) {
      for (const [id] of neighbors.get(component[componentCursor++]) ?? []) {
        if (connected.has(id)) continue
        connected.add(id)
        component.push(id)
      }
    }
  }

  const levels = new Map(roots.map(id => [id, 0]))
  const hints = new Map<string, number>()
  const initial = new Set<string>()
  function arrange(seeds: string[], visible: boolean) {
    const queue = seeds.map(id => ({ id, depth: 0 }))
    for (let i = 0; i < queue.length; i++) {
      const { id, depth } = queue[i]
      if (visible && depth <= 2) initial.add(id)
      const level = levels.get(id)!
      for (const [next, step, terminal] of neighbors.get(id) ?? []) {
        if (terminal) {
          // Геометрия доступного прямого конца; не продолжаем его путь.
          if (visible && depth < 2) initial.add(next)
          if (!levels.has(next) && !hints.has(next)) hints.set(next, level + step)
          continue
        }
        if (levels.has(next)) continue
        levels.set(next, level + step)
        queue.push({ id: next, depth: depth + 1 })
      }
    }
  }
  arrange(roots, true)
  // Карточки второй линии не пропадают: размещаем их собственными
  // основными связями, но не раскрываем автоматически через биосвязь.
  for (const seed of [...hints.keys(), ...neighbors.keys()]) {
    if (levels.has(seed)) continue
    levels.set(seed, hints.get(seed) ?? 0)
    arrange([seed], false)
  }
  return { levels, neighbors, initial, roots }
}

type View = {
  positions?: ReadonlyMap<string, { x: number, y: number }>
  width?: number
  labelHeights?: ReadonlyMap<string, number>
}

export function familyLayout(tree: Family, diameter: number, hidden: ReadonlySet<string> = new Set(),
                             { labelHeights = new Map(), width = Infinity, positions: manual }: View = {}) {
  const center = centralPeople(tree)
  const { levels, neighbors, initial, roots } = generations(tree, center)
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
  const edges = tree.links.flatMap(({ parentId, childId, certainty, role }) => {
    const a = positions.get(childId)
    const b = positions.get(parentId)
    if (!a || !b) return []
    return [familyCurve(a, b, certainty, role)]
  })
  return { people, initial, neighbors, roots, center, edges, paths: edges.map(e => e.d), height, pair: center.length === 2 }
}

type Point = { x: number, y: number, card: { personId: string } }

export function familyCurve(a: Point, b: Point, certainty: Certainty = 'confirmed', role: ParentRole = 'primary') {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const x1 = a.x + .38*dx - .2*dy
  const y1 = a.y + .38*dy + .2*dx
  const x2 = a.x + .62*dx + .2*dy
  const y2 = a.y + .62*dy - .2*dx
  return {
    childId: a.card.personId, parentId: b.card.personId, certainty, role, startY: a.y, endY: b.y,
    d: `M${a.x} ${a.y} C${x1} ${y1} ${x2} ${y2} ${b.x} ${b.y}`,
    left: Math.min(a.x, x1, x2, b.x), right: Math.max(a.x, x1, x2, b.x),
    top: Math.min(a.y, y1, y2, b.y), bottom: Math.max(a.y, y1, y2, b.y),
  }
}
