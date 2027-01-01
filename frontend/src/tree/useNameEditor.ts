import { computed, ref, onScopeDispose, reactive, watch, type Ref } from 'vue'
import { mergeFamily } from './mergeFamily'
import { readFamily } from './readFamily'
import { t } from 'i18next'
import type { components, operations } from '../record-api'

type Card = components['schemas']['FamilyCard']
type Family = NonNullable<components['schemas']['FamilyTree']>
type Patch = operations['updatePersonName']['requestBody']['content']['application/json']
type Draft = { base: Card, name: string, variants: string, state: 'idle' | 'saving' | 'checking' | 'unknown', error: string }

function changes(draft: Draft) {
  const patch: Patch = { revision: draft.base.revision }
  if (draft.name !== draft.base.name) patch.name = draft.name
  const variants = draft.variants.split('\n').filter(v => v.trim())
  if (variants.join('\n') !== draft.base.variants.join('\n')) patch.variants = variants
  return patch
}

function dirty(draft: Draft) {
  const patch = changes(draft)
  return patch.name !== undefined || patch.variants !== undefined
}

export function useNameEditor(family: Ref<Family | null | undefined>, target: Ref<Card | undefined>, changedSession: () => void,
                              verifyAccess: () => void) {
  const lifetime = new AbortController()
  onScopeDispose(() => lifetime.abort(), true)
  const drafts = reactive(new Map<string, Draft>())
  const draft = computed(() => target.value && drafts.get(target.value.id))
  const conflict = computed(() => draft.value && draft.value.base.revision !== target.value?.revision)
  const changed = computed(() => draft.value && dirty(draft.value))

  function reset(card: Card) {
    drafts.set(card.id, { base: { ...card, variants: [...card.variants] }, name: card.name, variants: card.variants.join('\n'), state: 'idle', error: '' })
  }

  watch([draft, () => draft.value?.name, () => draft.value?.variants], ([edit], [previous]) => {
    if (edit && edit === previous && edit.state === 'idle') edit.error = ''
  })
  watch([target, changed], () => {
    if (target.value && draft.value && !changed.value && conflict.value) reset(target.value)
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
    if (target.value) reset(target.value)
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
    edit.state = 'checking'
    edit.error = t('nameUnknown')
    const latest = await refresh(edit).catch(() => undefined)
    if (!latest) {
      edit.state = 'unknown'
      return
    }
    const patch = changes(edit)
    const matches = (patch.name === undefined || latest.name === patch.name)
      && (!patch.variants || JSON.stringify(latest.variants) === JSON.stringify(patch.variants))
    // Совпадение подтверждает только текущее значение, а не автора правки.
    if (matches) {
      reset(latest)
      drafts.get(latest.id)!.error = t('nameMatches')
    } else {
      edit.state = 'idle'
      edit.error = t('nameDiffers')
    }
  }

  async function saveName() {
    const edit = draft.value
    if (!edit || edit.state !== 'idle' || !changed.value || conflict.value) return
    opening?.abort()
    openingError.value = ''
    const patch = changes(edit)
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
      if (!response.ok) {
        edit.error = t(response.status === 400 ? 'invalidName' : 'treeUnavailable')
        return
      }
      const { revision } = await response.json()
      if (!family.value || lifetime.signal.aborted) return
      mergeFamily(family.value, { cards: [{ ...edit.base, ...patch, revision }] })
      drafts.delete(edit.base.id)
    } catch {
      await reconcile(edit)
    } finally {
      if (edit.state === 'saving') edit.state = 'idle'
    }
  }

  return { draft, openingError, changed, conflict, openEditor, saveName, reconcile, cancelEdit: () => drafts.delete(target.value!.id) }
}
