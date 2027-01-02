import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'

export type PrivatePhotoContext = {
  treeId?: string
  viewerPersonId?: string
  cardId?: string
  cardPersonId?: string
  visible: boolean
  website: boolean
  lifetime: AbortSignal
}
type Scope = { treeId: string, viewerPersonId: string, cardId: string }
type Photo = { id: string, preview?: string }
type Pending = { scope: Scope, uploadId: string, file: File, sha256: string, putAttempted: boolean }
type Reservation = { uploadId: string, uploadUrl?: string, headers?: Record<string,string>, materialId?: string }
const allowedMime = new Set(['image/jpeg', 'image/png', 'image/gif'])
const maxSize = 32 * 1024 * 1024
const base = (scope: Scope) => '/api/tree/cards/' + encodeURIComponent(scope.cardId) + '/private-photos'
const query = (scope: Scope) => new URLSearchParams({ treeId: scope.treeId, viewerPersonId: scope.viewerPersonId })
const bodyScope = (scope: Scope) => ({ treeId: scope.treeId, viewerPersonId: scope.viewerPersonId })
function endpoint(url: string, scope: Scope) { return url + '?' + query(scope) }
function validURL(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password } catch { return false }
}
function material(value: unknown): value is string { return typeof value === 'string' && value.length > 0 }

export function usePrivatePhotos(context: () => PrivatePhotoContext, expired: () => void, denied: () => void) {
  const ownerScope = computed<Scope | undefined>(() => {
    const contextValue = context()
    const { treeId, viewerPersonId, cardId, cardPersonId, visible, website, lifetime } = contextValue
    return visible && website && !lifetime.aborted && treeId && viewerPersonId && cardId && cardPersonId === viewerPersonId
      ? { treeId, viewerPersonId, cardId } : undefined
  })
  const activeKey = computed(() => {
    const s = ownerScope.value
    return s ? JSON.stringify([s.treeId,s.viewerPersonId,s.cardId]) : ''
  })
  const sessionKey = computed(() => JSON.stringify([context().treeId,context().viewerPersonId,context().website]))
  const photos = ref<Photo[]>([])
  const state = ref<'waiting'|'ready'|'error'|'denied'>('waiting')
  const original = ref<string>()
  const originalState = ref<'idle'|'waiting'|'ready'|'error'>('idle')
  const pending = shallowRef<Pending>()
  const uploadState = ref<'idle'|'hashing'|'uploading'|'unknown'|'invalid'|'cancelled'|'saved'>('idle')
  const busy = computed(() => uploadState.value === 'hashing' || uploadState.value === 'uploading')
  let reading: AbortController | undefined
  let opening: AbortController | undefined
  let writing: AbortController | undefined
  const disposed = ref(false)
  let readURLs: string[] = []
  let originalURL: string | undefined
  const alive = () => !disposed.value && !context().lifetime.aborted
  const sessionMatches = (s: Scope) => alive() && context().website && context().treeId === s.treeId && context().viewerPersonId === s.viewerPersonId
  const url = (blob: Blob) => URL.createObjectURL(blob)
  function closeOriginal() {
    opening?.abort(); opening = undefined
    if (originalURL) URL.revokeObjectURL(originalURL)
    originalURL = undefined
    original.value = undefined
    originalState.value = 'idle'
  }
  function clearRead() {
    reading?.abort()
    reading = undefined
    for (const url of readURLs) URL.revokeObjectURL(url)
    readURLs = []
    photos.value = []
    closeOriginal()
    state.value = 'waiting'
  }
  function clearWrite() {
    writing?.abort()
    writing = undefined
    pending.value = undefined
    uploadState.value = 'idle'
  }
  function dispose() { disposed.value = true; clearRead(); clearWrite() }
  const lifetime = context().lifetime
  lifetime.addEventListener('abort', dispose, { once: true })
  onScopeDispose(() => { lifetime.removeEventListener('abort', dispose); dispose() })
  watch(sessionKey, () => { clearRead(); clearWrite() }, { flush: 'sync' })

  function accessFailure(response: Response, active: () => boolean) {
    if (!active()) return false
    if (response.status === 401 || response.status === 403) {
      clearRead(); clearWrite()
      state.value = 'denied'
      if (response.status === 401) expired()
      else denied()
      return true
    }
    return false
  }

  async function storageImage(link: unknown, signal: AbortSignal) {
    if (!validURL(link)) throw new Error('invalid image link')
    const response = await fetch(link, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal })
    if (!response.ok) throw new Error('image unavailable')
    const blob = await response.blob()
    if (!allowedMime.has(blob.type)) throw new Error('invalid image')
    return blob
  }
  async function refresh() {
    clearRead()
    const scope = ownerScope.value
    if (!scope || !alive()) return
    const controller = reading = new AbortController()
    const active = () => alive() && !controller.signal.aborted && reading === controller && sessionMatches(scope) && activeKey.value === JSON.stringify([scope.treeId,scope.viewerPersonId,scope.cardId])
    try {
      const response = await fetch(endpoint(base(scope), scope), { signal: controller.signal, cache: 'no-store' })
      if (!active()) return
      if (accessFailure(response, active)) return
      if (!response.ok) throw new Error('list unavailable')
      const data = await response.json()
      if (!active()) return
      if (!Array.isArray(data?.photos)) throw new Error('invalid list')
      const links = data.photos as {id: unknown, thumbnailUrl: unknown}[]
      if (links.some(photo => !material(photo?.id) || !validURL(photo.thumbnailUrl)) || new Set(links.map(p=>p.id)).size !== links.length) throw new Error('invalid photos')
      photos.value = links.map(p => ({ id: p.id as string }))
      state.value = 'ready'
      await Promise.all(links.map(async (photo,index) => {
        try {
          const blob = await storageImage(photo.thumbnailUrl, controller.signal)
          if (!active()) return
          const preview = url(blob)
          readURLs.push(preview)
          const item = photos.value[index]
          if (item) item.preview = preview
        } catch { /* Placeholder stays. Reload list to retry preview. */ }
      }))
    } catch { if (active()) state.value = 'error' }
  }
  watch(activeKey, () => { void refresh() }, { immediate: true, flush: 'sync' })

  async function openOriginal(id: string) {
    const scope = ownerScope.value
    if (!scope || !alive() || state.value !== 'ready' || !photos.value.some(photo => photo.id === id)) return
    closeOriginal()
    const controller = opening = new AbortController()
    const active = () => alive() && !controller.signal.aborted && opening === controller && sessionMatches(scope) && activeKey.value === JSON.stringify([scope.treeId,scope.viewerPersonId,scope.cardId])
    originalState.value = 'waiting'
    try {
      const response = await fetch(endpoint(base(scope) + '/' + encodeURIComponent(id), scope), { cache: 'no-store', signal: controller.signal })
      if (!active()) return
      if (accessFailure(response, active)) return
      if (!response.ok) throw new Error('original unavailable')
      const data = await response.json()
      if (!active()) return
      const blob = await storageImage(data?.url, controller.signal)
      if (!active()) return
      originalURL = url(blob)
      original.value = originalURL
      originalState.value = 'ready'
    } catch { if (active()) originalState.value = 'error' }
  }

  async function submit(file: File) {
    const scope = ownerScope.value
    if (!scope || !alive() || busy.value || pending.value || state.value !== 'ready') return
    if (!allowedMime.has(file.type) || file.size < 1 || file.size > maxSize) {
      uploadState.value = 'invalid'
      return
    }
    uploadState.value = 'hashing'
    const controller = writing = new AbortController()
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      if (controller.signal.aborted || !sessionMatches(scope)) return
      const sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('')
      pending.value = { scope, uploadId: crypto.randomUUID(), file, sha256, putAttempted: false }
      await send()
    } catch {
      if (!controller.signal.aborted && sessionMatches(scope)) uploadState.value = 'invalid'
    }
  }

  async function send() {
    const attempt = pending.value
    if (!attempt || !sessionMatches(attempt.scope)) return
    const {scope, uploadId, file, sha256} = attempt
    writing?.abort()
    const controller = writing = new AbortController()
    const active = () => sessionMatches(scope) && !controller.signal.aborted && writing === controller && pending.value === attempt
    uploadState.value = 'uploading'
    const root = base(scope)
    const post = (url: string, data: object) => fetch(url, {
      method: 'POST', headers: { 'X-Rodnik':'1', 'Content-Type':'application/json' },
      cache: 'no-store', signal: controller.signal, body: JSON.stringify(data)
    })
    function saved() {
      if (!active()) return
      pending.value = undefined
      uploadState.value = 'saved'
      if (ownerScope.value?.cardId === scope.cardId) void refresh()
    }
    async function terminal(response: Response) {
      if (response.status !== 409 && response.status !== 400) return false
      let code: unknown
      try { code = (await response.json()).code } catch { return false }
      if (!active()) return false
      if (response.status === 409 && code === 'photo_conflict') {
        pending.value = undefined; uploadState.value = 'cancelled'; return true
      }
      if (response.status === 400 && code === 'photo_invalid') {
        pending.value = undefined; uploadState.value = 'invalid'; return true
      }
      return false
    }
    async function confirm(): Promise<'saved'|'pending'|'stop'> {
      const response = await post(root + '/uploads/' + encodeURIComponent(uploadId) + '/confirm', bodyScope(scope))
      if (!active() || accessFailure(response,active)) return 'stop'
      if (await terminal(response)) return 'stop'
      if (response.status === 409) return 'pending'
      if (!response.ok) throw new Error('unknown confirmation')
      const data = await response.json()
      if (!active()) return 'stop'
      if (!material(data?.materialId)) throw new Error('unknown confirmation')
      saved()
      return 'saved'
    }
    try {
      // A lost response cannot create a new reservation. Confirm same ID first after any PUT.
      if (attempt.putAttempted && await confirm() !== 'pending') return
      const response = await post(root + '/uploads', { ...bodyScope(scope), uploadId, size: file.size, sha256, contentType: file.type })
      if (!active() || accessFailure(response,active)) return
      if (await terminal(response)) return
      if (!response.ok) throw new Error('unknown reservation')
      const reserved: Reservation = await response.json()
      if (!active()) return
      if (reserved?.uploadId !== uploadId) throw new Error('invalid reservation')
      if (material(reserved.materialId)) { saved(); return }
      if (!validURL(reserved.uploadUrl) || !reserved.headers || typeof reserved.headers !== 'object') throw new Error('invalid reservation')
      attempt.putAttempted = true
      // A failed PUT, including 412, may mean the same original already exists.
      try {
        await fetch(reserved.uploadUrl, {
          method: 'PUT', headers: reserved.headers, body: file,
          credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal: controller.signal
        })
      } catch { /* confirm the original ID, never assume a lost response means no object */ }
      if (!active()) return
      if (await confirm() === 'pending' && active()) uploadState.value = 'unknown'
    } catch {
      if (active()) uploadState.value = 'unknown'
    }
  }

  function retryUpload() {
    if (ownerScope.value && pending.value && uploadState.value === 'unknown') void send()
  }

  return { allowed: computed(() => !!ownerScope.value && state.value !== 'denied' && alive()), photos, state, refresh,
    original, originalState, openOriginal, closeOriginal, uploadState, busy, submit, retryUpload }
}
