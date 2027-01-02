import { expect,test } from 'vitest'
import { entriesOf,entryChanges,entriesMatch } from './profileEntries'
test('FT-005 W3 · ID, частичное изменение, новое значение и порядок независимых записей',()=>{
 const base=entriesOf({education:[{id:'id1',institution:'A',specialty:'B'},{id:'id2',institution:'C'}],work:[{id:'work1',organization:'D'}]})
 const draft=entriesOf(base)
 draft.education=[{institution:'E',startDate:{precision:'year',value:'1980'}},{...draft.education![0],specialty:null}]
 expect(entryChanges(base,draft)).toEqual({education:{
  add:[{institution:'E',startDate:{precision:'year',value:'1980'}}],
  update:[{id:'id1',specialty:null}],remove:['id2'],order:[{added:0},{id:'id1'}]
 }})
 const returned=entriesOf({education:[{id:'new',institution:'E',startDate:{precision:'year',value:'1980'}},{id:'id1',institution:'A'}]})
 expect(entriesMatch(['education'],draft,returned)).toBe(true)
 returned.education![1].id='other'
 expect(entriesMatch(['education'],draft,returned)).toBe(false)
})
test('FT-005 W3 · no-op не создаёт историю, смена порядка не переписывает данные',()=>{
 const base=entriesOf({interests:[{id:'a',name:'A'},{id:'b',name:'B'}]})
 const draft=entriesOf(base)
 expect(entryChanges(base,draft)).toEqual({})
 draft.interests!.reverse()
 expect(entryChanges(base,draft)).toEqual({interests:{order:[{id:'b'},{id:'a'}]}})
})

test('FT-005 W3 · одинаковые новые строки не доказывают исход потерянной записи',()=>{
 const expected=entriesOf({work:[{organization:'A'},{organization:'A'}]})
 const returned=entriesOf({work:[{id:'1',organization:'A'},{id:'2',organization:'A'}]})
 expect(entriesMatch(['work'],expected,returned)).toBe(false)
})
