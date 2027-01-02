import { effectScope, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { useKinshipPath } from './useKinshipPath'

const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test.each([200, 401, 403, 503, 'network'] as const)('FT-004 AC-002 · поздний ответ %s не меняет новую пару даже если fetch игнорирует отмену', async status => {
  const family = ref({ treeId: 'tree', personId: 'A', links: [], marriages: [], cards: [] })
  const pair = ref({ firstId: 'A', secondId: 'B' })
  const visible = ref(true)
  const lifetime = new AbortController()
  const changeSession = vi.fn()
  const verifyAccess = vi.fn()
  const signals: AbortSignal[] = []
  const requests: { resolve: (value: Response) => void, reject: (error: Error) => void }[] = []
  vi.stubGlobal('fetch', (_url: string, options: RequestInit) => {
    signals.push(options.signal!)
    return new Promise<Response>((resolve, reject) => requests.push({ resolve, reject }))
  })
  const scope = effectScope()
  try {
    const path = scope.run(() => useKinshipPath(family, pair, visible, lifetime.signal, changeSession, verifyAccess))!
    await tick()
    pair.value = { firstId: 'A', secondId: 'C' }
    await tick()
    expect(signals[0].aborted).toBe(true)
    requests[1].resolve(Response.json({ kind: 'unknown', nodes: [], steps: [] }))
    await tick()
    if (status === 'network') requests[0].reject(new Error('network'))
    else requests[0].resolve(status === 200
      ? Response.json({ kind: 'found', nodes: [], steps: [], roleCode: 'father' })
      : new Response(null, { status }))
    await tick()
    expect(path.state.value).toEqual({ kind: 'ready', path: { kind: 'unknown', nodes: [], steps: [] } })
    expect(changeSession).not.toHaveBeenCalled()
    expect(verifyAccess).not.toHaveBeenCalled()
    visible.value = false
    expect(path.state.value.kind).toBe('idle')
  } finally {
    scope.stop()
    vi.unstubAllGlobals()
  }
})
