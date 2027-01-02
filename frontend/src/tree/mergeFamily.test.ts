import { expect, test } from 'vitest'
import { mergeFamily } from './mergeFamily'
import type { components } from '../record-api'

test('Поздний снимок дополняет связи, сохраняя добавление, правку вариантов и развод', () => {
  const first = { id: 'ca', personId: 'a', name: 'Вера', variants: ['Веранда'], revision: 1 }
  const second = { ...first, id: 'cb', personId: 'b', name: 'Али', variants: [] }
  const marriage = { id: 'm', firstId: 'a', secondId: 'b', active: true }
  const tree: NonNullable<components['schemas']['FamilyTree']> = {
    treeId: 'tree', personId: 'a', cards: [first, second], links: [], marriages: [marriage],
  }
  const snapshot = structuredClone(tree)
  const child = { ...second, id: 'cc', personId: 'c', name: 'Лола' }
  const edge = { parentId: 'a', childId: 'c', role: 'primary', certainty: 'confirmed' } as const
  mergeFamily(tree, { cards: [child], links: [edge] })
  const updated = { ...first, variants: [], revision: 2 }
  mergeFamily(tree, { cards: [updated], marriages: [{ ...marriage, active: false }] })
  const other = { ...edge, parentId: 'b', childId: 'a' }
  snapshot.links.push(other)
  mergeFamily(tree, snapshot)
  mergeFamily(tree, { links: [edge, other] })
  expect(tree.cards).toEqual([updated, second, child])
  expect(tree.links).toEqual([edge, other])
  expect(tree.marriages).toEqual([{ ...marriage, active: false }])
  expect(mergeFamily(tree, { cards: [first, second] })).toEqual(['cb'])
})

test('FT-005 W5 · равная ревизия обновляет только URL того же материала, старый ответ не откатывает',()=>{
  const first = 'https://storage.test/p?X-Amz-Date=20270102T120000Z&X-Amz-Expires=300'
  const fresh = 'https://storage.test/p?X-Amz-Date=20270102T120600Z&X-Amz-Expires=300'
  const card:components['schemas']['FamilyCard']={id:'ca',personId:'a',name:'Али',variants:['Ali'],revision:3,portrait:{state:'manual',materialId:'m',thumbnailUrl:first}}
  const tree:NonNullable<components['schemas']['FamilyTree']>={treeId:'tree',personId:'a',cards:[card],links:[],marriages:[]}
  const cards=tree.cards
  mergeFamily(tree,{cards:[{...card,name:'Старое имя',variants:[],portrait:{state:'manual',materialId:'m',thumbnailUrl:fresh}}]})
  expect(tree.cards).toBe(cards)
  expect(tree.cards[0]).toMatchObject({name:'Али',variants:['Ali'],revision:3,portrait:{materialId:'m',thumbnailUrl:fresh}})
  mergeFamily(tree,{cards:[{...card,portrait:{state:'manual',materialId:'m',thumbnailUrl:first}}]})
  mergeFamily(tree,{cards:[{...card,portrait:{state:'manual',materialId:'other',thumbnailUrl:first}}]})
  mergeFamily(tree,{cards:[{...card,revision:2,portrait:{state:'manual',materialId:'m',thumbnailUrl:first}}]})
  expect(tree.cards[0].portrait?.thumbnailUrl).toBe(fresh)
  mergeFamily(tree,{cards:[{...card,revision:4,portrait:{state:'cleared'}}]})
  mergeFamily(tree,{cards:[{...card,revision:3,portrait:{state:'manual',materialId:'m',thumbnailUrl:fresh}}]})
  expect(tree.cards[0].portrait).toEqual({state:'cleared'})
})
