import { computed, reactive, watch, type Ref } from 'vue'
import { t } from 'i18next'
import type { components, operations } from '../record-api'

type Card = components['schemas']['FamilyCard']
type Family = NonNullable<components['schemas']['FamilyTree']>
type Patch = operations['updatePersonName']['requestBody']['content']['application/json']
type Draft = { base: Card, name: string, variants: string, saving: boolean, error: string }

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

export function useNameEditor(family: Ref<Family | null | undefined>, target: Ref<Card | undefined>, expired: () => void) {
  const drafts = reactive(new Map<string, Draft>())
  const draft = computed(() => target.value && drafts.get(target.value.id))
  const conflict = computed(() => draft.value && draft.value.base.revision !== target.value?.revision)
  const changed = computed(() => draft.value && dirty(draft.value))

  function reset(card: Card) {
    drafts.set(card.id, { base: card, name: card.name, variants: card.variants.join('\n'), saving: false, error: '' })
  }

  watch([target, changed], () => {
    if (target.value && draft.value && !changed.value && conflict.value) reset(target.value)
  })

  async function refresh(edit: Draft) {
    const tree = family.value
    if (!tree) return
    const response = await fetch('/api/tree?treeId=' + encodeURIComponent(tree.treeId))
    if (response.status === 401) return expired()
    if (response.status === 403) {
      drafts.clear()
      family.value = undefined
      return expired()
    }
    if (!response.ok) throw new Error()
    const result: { tree: Family } = await response.json()
    const latest = result.tree.cards.find(c => c.id === edit.base.id)
    const cards = family.value?.cards
    if (!cards || !latest) return
    const index = cards.findIndex(c => c.id === latest.id)
    if (index >= 0 && latest.revision > cards[index].revision) cards[index] = latest
  }

  function openEditor() {
    if (target.value) reset(target.value)
  }

  watch(() => draft.value?.base.id, async () => {
    const edit = draft.value
    if (!edit) return
    try {
      await refresh(edit)
    } catch {
      edit.error = t('treeUnavailable')
    }
  })

  async function saveName() {
    const edit = draft.value
    if (!edit || edit.saving || !changed.value || conflict.value) return
    const patch = changes(edit)
    edit.saving = true
    edit.error = ''
    try {
      const response = await fetch('/api/tree/cards/' + encodeURIComponent(edit.base.id), {
        method: 'PATCH',
        headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (response.status === 401) return expired()
      if (response.status === 409) {
        await refresh(edit)
        return
      }
      if (response.status === 403) {
        const reason = await response.json().catch(() => null)
        edit.error = t(reason?.code === 'approval_required' ? 'approvalRequired' : 'nameDenied')
        if (!reason) await refresh(edit)
        return
      }
      if (!response.ok) {
        edit.error = t(response.status === 400 ? 'invalidName' : 'treeUnavailable')
        return
      }
      const { revision } = await response.json()
      const card = family.value?.cards.find(c => c.id === edit.base.id)
      if (card && revision > card.revision) Object.assign(card, patch, { revision })
      drafts.delete(edit.base.id)
    } catch {
      edit.error = t('treeUnavailable')
    } finally {
      edit.saving = false
    }
  }

  return { draft, changed, conflict, openEditor, saveName, cancelEdit: () => drafts.delete(target.value!.id) }
}
