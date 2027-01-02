import { effectScope, reactive, nextTick } from 'vue'
import { expect, test, vi } from 'vitest'
import { usePrivatePhotos, type PrivatePhotoContext } from './usePrivatePhotos'

const root = '/api/tree/cards/ca/private-photos'
const thumb = 'https://storage.test/thumbnail'
const image = () => new Response(new Blob(['photo'], {type:'image/png'}), {status:200})
const settle = async () => { await new Promise(resolve=>setTimeout(resolve,0)); await nextTick() }
function fixture() {
  const controller = new AbortController()
  const ctx = reactive<PrivatePhotoContext>({
    treeId:'t', viewerPersonId:'a', cardId:'ca', cardPersonId:'a', visible:true, website:true,
    lifetime:controller.signal
  })
  const scope = effectScope()
  const expired=vi.fn(), denied=vi.fn()
  const start = () => scope.run(()=>usePrivatePhotos(()=>ctx, expired, denied))!
  const stop = () => { scope.stop(); controller.abort(); vi.unstubAllGlobals() }
  return {ctx,start,stop,expired,denied,controller}
}

test('FT-005 W4 owner-only list and preview; late original cannot appear after same-tree account switch', async () => {
  const f=fixture()
  const requests:{url:string,init:RequestInit}[]=[]
  let finishOriginal!: (response:Response)=>void
  vi.stubGlobal('fetch', (url:string,init:RequestInit) => {
    requests.push({url,init})
    if (url===thumb) return Promise.resolve(image())
    if (url.startsWith(root+'/p?')) return new Promise<Response>(resolve=>finishOriginal=resolve)
    return Promise.resolve(Response.json({photos:[{id:'p',thumbnailUrl:thumb}]}))
  })
  try {
    const photos=f.start()
    await settle()
    expect(photos.allowed.value).toBe(true)
    expect(photos.photos.value[0]?.preview).toMatch(/^blob:/)
    expect(requests.map(r=>r.url)).toEqual([root+'?treeId=t&viewerPersonId=a', thumb])
    expect(requests[1]?.init.credentials).toBe('omit')
    void photos.openOriginal('p')
    expect(photos.originalState.value).toBe('waiting')
    f.ctx.viewerPersonId='b'
    expect(photos.allowed.value).toBe(false)
    expect(photos.photos.value).toEqual([])
    finishOriginal(new Response(null,{status:401}))
    await settle()
    expect(photos.original.value).toBeUndefined()
    expect(f.expired).not.toHaveBeenCalled()
    expect(requests).toHaveLength(3)
    f.ctx.viewerPersonId='a'
    f.ctx.website=false
    await settle()
    expect(photos.allowed.value).toBe(false)
    expect(photos.photos.value).toEqual([])
  } finally {f.stop()}
})

test('FT-005 W4 lost PUT response and pending confirm reuse original upload ID, never create another', async () => {
  const f=fixture()
  const calls:{url:string,init:RequestInit}[]=[]
  let reservedId:string|undefined
  let confirms=0
  vi.stubGlobal('fetch', async (url:string,init:RequestInit) => {
    calls.push({url,init})
    if (url===root+'/uploads') {
      const body=JSON.parse(String(init.body))
      reservedId=body.uploadId
      expect(body).toMatchObject({treeId:'t',viewerPersonId:'a',size:5,contentType:'image/png'})
      expect(body.sha256).toMatch(/^[a-f0-9]{64}$/)
      return Response.json({uploadId:reservedId,uploadUrl:'https://storage.test/put',headers:{'If-None-Match':'*','x-amz-checksum-sha256':'hash'}})
    }
    if (url==='https://storage.test/put') throw new Error('lost response')
    if (url.includes('/confirm')) {
      expect(url).toBe(root+'/uploads/'+reservedId+'/confirm')
      return ++confirms===1 ? new Response(null,{status:409}) : Response.json({materialId:'p'})
    }
    return Response.json({photos:[]})
  })
  try {
    const photos=f.start()
    await settle()
    await photos.submit(new File(['photo'],'p.png',{type:'image/png'}))
    expect(photos.uploadState.value).toBe('unknown')
    const initialPut=calls.find(c=>c.init.method==='PUT')!
    expect(initialPut.init.credentials).toBe('omit')
    expect(initialPut.init.headers).toMatchObject({'If-None-Match':'*','x-amz-checksum-sha256':'hash'})
    // New selection is blocked while the initial outcome is unknown.
    await photos.submit(new File(['other'],'other.png',{type:'image/png'}))
    photos.retryUpload()
    await settle()
    expect(photos.uploadState.value).toBe('saved')
    expect(calls.filter(c=>c.url===root+'/uploads')).toHaveLength(1)
    expect(calls.filter(c=>c.init.method==='PUT')).toHaveLength(1)
    expect(confirms).toBe(2)
  } finally {f.stop()}
})

test('FT-005 W4 pending reservation cannot finish on changed account, hidden photos remain absent', async () => {
  const f=fixture()
  let finish!: (response:Response)=>void
  let id=''
  const calls:string[]=[]
  vi.stubGlobal('fetch', (url:string,init:RequestInit) => {
    calls.push(url)
    if (url===root+'/uploads') {
      id=JSON.parse(String(init.body)).uploadId
      return new Promise<Response>(resolve=>finish=resolve)
    }
    return Promise.resolve(Response.json({photos:[]}))
  })
  try {
    const photos=f.start()
    await settle()
    const submitting=photos.submit(new File(['photo'],'p.png',{type:'image/png'}))
    // crypto hashing is asynchronous; wait for the actual reservation request.
    await vi.waitFor(()=>expect(id).not.toBe(''))
    f.ctx.viewerPersonId='b'
    finish(Response.json({uploadId:id,uploadUrl:'https://storage.test/put',headers:{}}))
    await submitting
    expect(calls).not.toContain('https://storage.test/put')
    expect(calls.some(url=>url.endsWith('/confirm'))).toBe(false)
    expect(photos.allowed.value).toBe(false)
    expect(photos.uploadState.value).toBe('idle')
  } finally {f.stop()}
})


test('W4 ambiguous conflict keeps original ID through hide/reopen; terminal photo_conflict unlocks a new selection', async () => {
  const f=fixture()
  const ids: string[]=[]
  let confirms=0
  vi.stubGlobal('fetch', async (url:string,init:RequestInit) => {
    if (url===root+'/uploads') {
      const body=JSON.parse(String(init.body)); ids.push(body.uploadId)
      return Response.json({uploadId:body.uploadId,uploadUrl:'https://storage.test/put',headers:{}})
    }
    if (url==='https://storage.test/put') throw new Error('lost response')
    if (url.includes('/confirm')) {
      expect(url).toBe(root+'/uploads/'+ids.at(-1)+'/confirm')
      return ++confirms===1 ? Response.json({code:'photo_pending'},{status:409}) : Response.json({code:'photo_conflict'},{status:409})
    }
    return Response.json({photos:[]})
  })
  try {
    const photos=f.start(); await settle()
    await photos.submit(new File(['photo'],'p.png',{type:'image/png'}))
    expect(photos.uploadState.value).toBe('unknown')
    f.ctx.visible=false; await settle(); f.ctx.visible=true; await settle()
    photos.retryUpload(); await settle()
    expect(photos.uploadState.value).toBe('cancelled')
    expect(ids).toHaveLength(1)
    await photos.submit(new File(['another'],'p.png',{type:'image/png'}))
    expect(ids).toHaveLength(2); expect(ids[0]).not.toBe(ids[1])
  } finally {f.stop()}
})
