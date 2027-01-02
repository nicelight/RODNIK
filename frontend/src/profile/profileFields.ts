import { t } from 'i18next'
export const textFields = ['firstName','middleName','lastName','nickname','maidenName','birthPlace','deathPlace','biography'] as const
export const dateFields = ['birthDate','deathDate'] as const
export const profileFields = [...textFields,'gender',...dateFields] as const
export type Field = typeof profileFields[number]
export type ProfileDate = { precision:'day'|'month'|'year'|'approximateYear'|'range', value:string, end?:string }
export type ProfileFields = Partial<Record<typeof textFields[number], string | null> & {
  gender: 'female' | 'male' | null, birthDate: ProfileDate | null, deathDate: ProfileDate | null
}>
export function fieldsOf(source?: ProfileFields): ProfileFields {
  const result = {} as ProfileFields
  if (!source) return result
  for (const key of profileFields) {
    const value = source[key]
    if (value !== undefined) Object.assign(result,{[key]:typeof value === 'object' && value !== null ? {...value}:value})
  }
  return result
}
export function fieldChanges(base: ProfileFields, draft: ProfileFields): ProfileFields {
  const result = {} as ProfileFields
  for (const key of profileFields) {
    const value = draft[key] ?? null
    if (JSON.stringify(value) !== JSON.stringify(base[key] ?? null)) Object.assign(result,{[key]:value})
  }
  return result
}
export const fieldLabels: Record<Field,string> = {
  firstName:'profileFieldFirstName', middleName:'profileFieldMiddleName', lastName:'profileFieldLastName', nickname:'profileFieldNickname',
  maidenName:'profileFieldMaidenName', birthPlace:'profileFieldBirthPlace', deathPlace:'profileFieldDeathPlace',
  biography:'profileFieldBiography', gender:'personGender', birthDate:'profileFieldBirthDate', deathDate:'profileFieldDeathDate'
}
export function dateLabel(date: ProfileDate) {
  return date.precision === 'approximateYear' ? t('profileDateApproximate',{year:date.value}) :
    date.precision === 'range' ? t('profileDateRange',{start:date.value,end:date.end}) : date.value
}
