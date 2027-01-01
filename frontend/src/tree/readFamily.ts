import type { components } from '../record-api'

type Family = components['schemas']['FamilyTree']

// 204 сеанса не сообщает, кто открыл дерево. Проверяем оба ID до слияния данных.
export async function readFamily(current: Family | undefined, changed: () => void, signal?: AbortSignal,
                                 scoped = true): Promise<Family | undefined> {
  const query = current && scoped ? '?treeId=' + encodeURIComponent(current.treeId) : ''
  const response = await fetch('/api/tree' + query, { signal, cache: 'no-store' })
  if (signal?.aborted) return
  if (response.status === 401 || response.status === 403) {
    changed()
    return
  }
  if (!response.ok) throw new Error()
  const { tree }: { tree: Family } = await response.json()
  if (signal?.aborted) return
  if (current && (current.treeId !== tree?.treeId || current.personId !== tree.personId)) {
    changed()
    return
  }
  return tree
}
