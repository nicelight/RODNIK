import { onScopeDispose, ref, watch, type Ref } from 'vue'
import type { components, operations } from '../record-api'

type Family = components['schemas']['FamilyTree']
type Path = components['schemas']['KinshipPath']
export type KinshipPair = { firstId: string, secondId: string }
type State = { kind: 'idle' | 'waiting' | 'error' } | { kind: 'ready', path: Path }

// Путь принадлежит одному открытию дерева, участнику и направленной паре.
// Отмена чтения не заменяет проверку актуальности ответа.
export function useKinshipPath(family: Ref<Family | undefined>, pair: Ref<KinshipPair | undefined>,
                               visible: Ref<boolean>, lifetime: AbortSignal,
                               changeSession: () => void, verifyAccess: () => void) {
  const state = ref<State>({ kind: 'idle' })
  const retryCount = ref(0)
  let generation = 0
  let deniedPair: string | undefined
  let controller: AbortController | undefined
  const stop = () => {
    ++generation
    controller?.abort()
    state.value = { kind: 'idle' }
  }
  lifetime.addEventListener('abort', stop, { once: true })
  onScopeDispose(() => { stop(); lifetime.removeEventListener('abort', stop) })

  watch([
    () => family.value?.treeId, () => family.value?.personId,
    () => pair.value?.firstId, () => pair.value?.secondId, visible,
    () => family.value?.links.length,
    () => family.value?.marriages.map(m => m.id + ':' + m.active).join('|'),
    () => family.value?.cards, retryCount,
  ], async ([treeId, personId, firstId, secondId, shown], _, cleanup) => {
    const current = ++generation
    state.value = { kind: 'idle' }
    const identity = JSON.stringify([treeId, personId, firstId, secondId])
    if (deniedPair && deniedPair !== identity) deniedPair = undefined
    if (!shown || !treeId || !personId || !firstId || !secondId || firstId === secondId || lifetime.aborted) return
    if (deniedPair === identity) {
      state.value = { kind: 'error' }
      return
    }
    const request = controller = new AbortController()
    const { signal } = request
    cleanup(() => request.abort())
    const active = () => !signal.aborted && !lifetime.aborted && current === generation
    state.value = { kind: 'waiting' }
    try {
      const query: operations['readKinshipPath']['parameters']['query'] = { treeId, firstId, secondId }
      const response = await fetch('/api/tree/kinship?' + new URLSearchParams(query), {
        signal, cache: 'no-store', headers: { 'X-Rodnik': '1' },
      })
      if (!active()) return
      if (response.status === 401) {
        state.value = { kind: 'idle' }
        return changeSession()
      }
      if (response.status === 403) {
        // Если чтение дерева восстановится, не повторяем автоматом тот же
        // отказ бесконечно; новый выбор или кнопка повтора создаст чтение.
        deniedPair = identity
        state.value = { kind: 'error' }
        return verifyAccess()
      }
      if (!response.ok) throw new Error()
      const path: Path = await response.json()
      if (active()) state.value = { kind: 'ready', path }
    } catch {
      if (active()) state.value = { kind: 'error' }
    }
  }, { immediate: true, flush: 'sync' })
  return { state, retry: () => { deniedPair = undefined; retryCount.value++ } }
}
