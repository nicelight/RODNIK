import { computed, ref, onScopeDispose, reactive, watch, type Ref } from 'vue'
import { mergeFamily } from './mergeFamily'
import { readFamily } from './readFamily'
import { t } from 'i18next'
import { fieldsOf, fieldChanges, profileFields, type ProfileFields } from '../profile/profileFields'
import { entriesOf,entryChanges,entriesMatch,sections,type Entries } from '../profile/profileEntries'
type Details = ProfileFields & Entries
import type { components, operations } from '../record-api'

type Card = components['schemas']['FamilyCard']
type Family = NonNullable<components['schemas']['FamilyTree']>
type Patch = operations['updatePersonName']['requestBody']['content']['application/json']
type Draft = { base: Card, baseFields?: ProfileFields, fields?: ProfileFields, baseEntries?: Entries, entries?: Entries, name: string, variants: string, state: 'idle' | 'saving' | 'checking' | 'unknown', error: string, sent?: Patch }

function changes(draft: Draft) {
  const patch: Patch = { revision: draft.base.revision }
  if (draft.name !== draft.base.name) patch.name = draft.name
  const variants = draft.variants.split('\n').filter(v => v.trim())
  if (variants.join('\n') !== draft.base.variants.join('\n')) patch.variants = variants
  if (draft.baseFields && draft.fields) Object.assign(patch, fieldChanges(draft.baseFields,draft.fields))
  if (draft.baseEntries && draft.entries) Object.assign(patch,entryChanges(draft.baseEntries,draft.entries))
  return patch
}

function dirty(draft: Draft) {
  const patch = changes(draft)
  return Object.keys(patch).length > 1
}

export function useNameEditor(family: Ref<Family | null | undefined>, target: Ref<Card | undefined>, changedSession: () => void,
                              verifyAccess: () => void, full?: Ref<Details | undefined>) {
  const lifetime = new AbortController()
  onScopeDispose(() => lifetime.abort(), true)
  const drafts = reactive(new Map<string, Draft>())
  const draft = computed(() => target.value && drafts.get(target.value.id))
  const conflict = computed(() => draft.value && draft.value.base.revision !== target.value?.revision)
  const changed = computed(() => draft.value && dirty(draft.value))

  function reset(card: Card, metadata?: Details) {
    const known = metadata ?? (target.value?.id === card.id ? full?.value : undefined)
    drafts.set(card.id, { baseEntries:known&&entriesOf(known),entries:known&&entriesOf(known),baseFields: known && fieldsOf(known), fields: known && fieldsOf(known), base: { ...card, variants: [...card.variants] }, name: card.name, variants: card.variants.join('\n'), state: 'idle', error: '' })
  }

  watch([draft, () => draft.value?.name, () => draft.value?.variants], ([edit], [previous]) => {
    if (edit && edit === previous && edit.state === 'idle') edit.error = ''
  })
  watch([draft, () => full?.value], ([edit, metadata]) => {
    if (edit && metadata && !edit.fields && edit.base.revision === target.value?.revision) {
      edit.baseFields = fieldsOf(metadata)
      edit.fields = fieldsOf(metadata)
      edit.baseEntries=entriesOf(metadata)
      edit.entries=entriesOf(metadata)
    }
  })
  watch([target, changed], () => {
    if (target.value && draft.value?.state === 'idle' && !changed.value && conflict.value) reset(target.value)
  })

  async function refresh(edit: Draft, signal = lifetime.signal) {
    const tree = family.value
    if (!tree || signal.aborted) return
    const result = await readFamily(tree, changedSession, signal)
    if (!result || signal.aborted || drafts.get(edit.base.id) !== edit) return
    if (!result.cards.some(card => card.id === edit.base.id)) throw new Error()
    mergeFamily(tree, result)
    return tree.cards.find(card => card.id === edit.base.id)
  }

  function openEditor() {
    if (target.value && !drafts.has(target.value.id)) reset(target.value)
  }

  const openingError = ref('')
  let opening: AbortController | undefined
  watch(() => draft.value?.base.id, async (_, __, cleanup) => {
    openingError.value = ''
    const edit = draft.value
    if (!edit || edit.state !== 'idle') return
    const controller = opening = new AbortController()
    cleanup(() => controller.abort())
    try {
      await refresh(edit, controller.signal)
    } catch {
      if (!controller.signal.aborted) openingError.value = t('treeUnavailable')
    }
  })

  async function reconcile(edit: Draft) {
    if (lifetime.signal.aborted) return
    edit.state = 'checking'
    edit.error = t('nameUnknown')
    const latest = await refresh(edit).catch(() => undefined)
    if (!latest) {
      edit.state = 'unknown'
      return
    }
    const patch = edit.sent ?? changes(edit)
    const extended = profileFields.filter(key => Object.hasOwn(patch,key))
    const changedSections=sections.filter(key=>Object.hasOwn(patch,key))
    let metadata: Details | undefined
    if (extended.length || changedSections.length) {
      try {
        const tree = family.value!
        const q = new URLSearchParams({treeId:tree.treeId, viewerPersonId:tree.personId})
        const response = await fetch('/api/tree/cards/' + encodeURIComponent(edit.base.id) + '?' + q, {signal:lifetime.signal,cache:'no-store'})
        if (lifetime.signal.aborted) return
        if (response.status === 401) { changedSession(); return }
        if (response.status === 403) { verifyAccess(); throw new Error() }
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (data.card?.id !== edit.base.id || data.card.revision < latest.revision) throw new Error()
        mergeFamily(tree,{cards:[data.card]})
        metadata = {...fieldsOf(data),...entriesOf(data)}
      } catch { edit.state='unknown'; return }
    }
    const matchesFields = extended.every(key => JSON.stringify(metadata?.[key] ?? null) === JSON.stringify((patch as Patch & ProfileFields)[key] ?? null))
    const matchesEntries=entriesMatch(changedSections,edit.entries??{},metadata??{})
    if(!matchesEntries && changedSections.some(key=>(edit.entries?.[key]??[]).some(row=>!row.id))){
      edit.state='unknown'
      return
    }
    const matches = matchesFields && matchesEntries && (patch.name === undefined || latest.name === patch.name)
      && (!patch.variants || JSON.stringify(latest.variants) === JSON.stringify(patch.variants))
    // Совпадение подтверждает только текущее значение, а не автора правки.
    if (matches) {
      reset(family.value?.cards.find(c=>c.id===latest.id) ?? latest, metadata)
      drafts.get(latest.id)!.error = t('nameMatches')
    } else {
      edit.state = 'idle'
      edit.sent = undefined
      edit.error = t('nameDiffers')
    }
  }

  async function saveName() {
    const edit = draft.value
    if (!edit || edit.state !== 'idle' || !changed.value || conflict.value) return
    opening?.abort()
    openingError.value = ''
    const tree = family.value
    if (!tree) return
    const patch = { ...changes(edit), treeId: tree.treeId, viewerPersonId: tree.personId }
    edit.sent = patch
    edit.state = 'saving'
    edit.error = ''
    try {
      const response = await fetch('/api/tree/cards/' + encodeURIComponent(edit.base.id), {
        method: 'PATCH',
        headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (lifetime.signal.aborted) return
      if (response.status === 401) return changedSession()
      if (response.status === 409) {
        await refresh(edit).catch(() => { edit.error = t('treeUnavailable') })
        return
      }
      if (response.status === 403) {
        const reason = await response.json().catch(() => null)
        if (reason?.code === 'approval_required') edit.error = t('approvalRequired')
        else {
          edit.error = t('nameDenied')
          verifyAccess()
        }
        return
      }
      if (response.status >= 500) return await reconcile(edit)
      if (!response.ok) {
        edit.error = t(response.status === 400 ? 'invalidName' : 'treeUnavailable')
        return
      }
      const { revision, card, profile } = await response.json()
      if (lifetime.signal.aborted || !family.value) return
      if (!card || card.id !== edit.base.id || card.personId !== edit.base.personId ||
        !Number.isSafeInteger(revision) || revision < edit.base.revision || card.revision !== revision ||
        typeof card.name !== 'string' || !Array.isArray(card.variants) ||
        ([...profileFields,...sections].some(key=>Object.hasOwn(patch,key)) && (profile?.card?.id !== card.id || profile.card.revision !== revision))) throw new Error()
      mergeFamily(family.value, { cards: [card] })
      drafts.delete(edit.base.id)
    } catch {
      await reconcile(edit)
    } finally {
      if (edit.state === 'saving') { edit.state = 'idle'; edit.sent = undefined }
    }
  }

  return { draft, openingError, changed, conflict, openEditor, saveName, reconcile, cancelEdit: () => drafts.delete(target.value!.id) }
}
