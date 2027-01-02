import type { components } from '../record-api'

type Family = NonNullable<components['schemas']['FamilyTree']>
type Facts = Partial<Pick<Family, 'cards' | 'links' | 'marriages'>>
type Card = Family['cards'][number]

// URLs are short-lived S3 descriptors, not durable card facts.
// SigV4 dates have a fixed UTC lexicographic format.
function signedAt(url: string) {
  try { const stamp = new URL(url).searchParams.get('X-Amz-Date')
    return stamp && /^\d{8}T\d{6}Z$/.test(stamp) ? stamp : undefined
  } catch { return undefined }
}
function refreshPortrait(current: Card, incoming: Card) {
  const old=current.portrait, next=incoming.portrait
  if (old?.state !== 'manual' || next?.state !== 'manual' || old.materialId !== next.materialId ||
      current.personId !== incoming.personId || !next.thumbnailUrl || old.thumbnailUrl === next.thumbnailUrl) return
  const previous=old.thumbnailUrl && signedAt(old.thumbnailUrl), fresh=signedAt(next.thumbnailUrl)
  if (previous && (!fresh || fresh < previous)) return
  current.portrait={...old,thumbnailUrl:next.thumbnailUrl}
}

// В открытом дереве V1 карточки и связи только добавляются. Поздний снимок
// может дополнить граф, но не отменить подтверждённую правку или развод.
export function mergeFamily(tree: Family, { cards, links, marriages }: Facts) {
  const accepted: string[] = []
  if (cards?.length) {
    const known = new Map(tree.cards.map(card => [card.id, card]))
    let changed = false
    for (const card of cards) {
      const current = known.get(card.id)
      if (current && current.revision > card.revision) continue
      accepted.push(card.id)
      if (!current || current.revision < card.revision) {
        known.set(card.id, card)
        changed = true
      } else {
        refreshPortrait(current,card)
      }
    }
    if (changed) tree.cards = [...known.values()]
  }
  if (links?.length) {
    const key = (link: Family['links'][number]) => JSON.stringify([link.parentId, link.childId])
    const known = new Set(tree.links.map(key))
    for (const link of links) {
      if (!known.has(key(link))) {
        tree.links.push(link)
        known.add(key(link))
      }
    }
  }
  if (marriages?.length) {
    const known = new Map(tree.marriages.map(m => [m.id, m]))
    for (const marriage of marriages) {
      const current = known.get(marriage.id)
      if (!current) tree.marriages.push(marriage)
      else if (!marriage.active) current.active = false
    }
  }
  return accepted
}
