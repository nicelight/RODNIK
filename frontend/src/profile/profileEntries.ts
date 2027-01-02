import type { ProfileDate } from './profileFields'
export const sections = ['education','work','residence','interests','socialLinks'] as const
export type Section = typeof sections[number]
export const sectionLabels: Record<Section,string> = {
 education:'profileSectionEducation',work:'profileSectionWork',residence:'profileSectionResidence',interests:'profileSectionInterests',socialLinks:'profileSectionSocialLinks'
}
export const entryTextKeys = ['institution','specialty','organization','position','country','city','village','name','url'] as const
export const entryDateKeys = ['startDate','endDate'] as const
type TextKey = typeof entryTextKeys[number]
type DateKey = typeof entryDateKeys[number]
type Key = TextKey | DateKey
export const entryLabels: Record<Key,string> = {institution:'profileEntryInstitution',specialty:'profileEntrySpecialty',organization:'profileEntryOrganization',
 position:'profileEntryPosition',country:'profileEntryCountry',city:'profileEntryCity',village:'profileEntryVillage',name:'profileEntryName',url:'profileEntryUrl',startDate:'profileEntryStartDate',endDate:'profileEntryEndDate'}
export const sectionKeys: Record<Section,readonly Key[]> = {
 education:['institution','specialty','startDate','endDate'],work:['organization','position','startDate','endDate'],
 residence:['country','city','village','startDate','endDate'],interests:['name','startDate','endDate'],socialLinks:['url']
}
export type Entry = Partial<Record<TextKey,string|null> & Record<DateKey,ProfileDate|null>> & {id?:string}
export type Entries = Partial<Record<Section,Entry[]>>
export type EntryOps = {add?:Entry[],update?:Entry[],remove?:string[],order?:({id:string}|{added:number})[]}
export type EntryChanges = Partial<Record<Section,EntryOps>>
function copyEntry(entry:Entry):Entry {
  return Object.fromEntries(Object.entries(entry).map(([k,v])=>[k,typeof v==='object'&&v!==null?{...v}:v]))
}
export function entriesOf(source?: Entries):Entries {
  return Object.fromEntries(sections.map(section=>[section,(source?.[section]??[]).map(copyEntry)]))
}
function data(section:Section,entry:Entry):Entry {
  return Object.fromEntries(sectionKeys[section].filter(k=>entry[k]!=null).map(k=>[k,entry[k]]))
}
export function entryChanges(base:Entries,draft:Entries):EntryChanges {
  const result:EntryChanges={}
  for(const section of sections){
    const before=base[section]??[], after=draft[section]??[]
    const add:Entry[]=[], update:Entry[]=[], remove=before.filter(row=>!after.some(current=>current.id===row.id)).map(row=>row.id!)
    const order:({id:string}|{added:number})[]=[]
    for(const row of after){
      if(!row.id){order.push({added:add.length});add.push(data(section,row));continue}
      const original=before.find(old=>old.id===row.id)
      if(!original)continue
      order.push({id:row.id})
      const delta:Entry={id:row.id}
      for(const key of sectionKeys[section]){
        if(JSON.stringify(row[key]??null)!==JSON.stringify(original[key]??null))Object.assign(delta,{[key]:row[key]??null})
      }
      if(Object.keys(delta).length>1)update.push(delta)
    }
    const normal=[...before.filter(row=>!remove.includes(row.id!)).map(row=>({id:row.id!})),...add.map((_,i)=>({added:i}))]
    const ops:EntryOps={}
    if(add.length)ops.add=add
    if(update.length)ops.update=update
    if(remove.length)ops.remove=remove
    if(JSON.stringify(order)!==JSON.stringify(normal))ops.order=order
    if(Object.keys(ops).length)result[section]=ops
  }
  return result
}
export function entriesMatch(sectionsChanged:Section[],expected:Entries,actual:Entries) {
  // A newly assigned ID can be reconciled only against a unique full result.
  // Identical newly added rows are indistinguishable in a lost-response read.
  if(sectionsChanged.some(section=>{
    const added=(expected[section]??[]).filter(row=>!row.id).map(row=>JSON.stringify(data(section,row)))
    return new Set(added).size!==added.length
  }))return false
  return sectionsChanged.every(section=>{
    const wanted=expected[section]??[], received=actual[section]??[]
    if(wanted.length!==received.length)return false
    return wanted.every((row,i)=> (!row.id||row.id===received[i].id) && !!received[i].id &&
      JSON.stringify(data(section,row))===JSON.stringify(data(section,received[i])))
  })
}
