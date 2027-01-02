import { effectScope, reactive, nextTick } from 'vue'
import { expect, test, vi } from 'vitest'
import { useProfilePortrait, type PortraitContext } from './useProfilePortrait'
const root='/api/tree/cards/ca/portrait'
const card=(id='ca',revision=2,materialId='old')=>({id,personId:id==='ca'?'a':'b',name:id==='ca'?'Али':'Бахром',variants:[],revision,portrait:materialId?{state:'manual' as const,materialId,thumbnailUrl:'https://storage.test/'+materialId}:undefined})
const cleared=(revision:number)=>({...card('ca',revision),portrait:{state:'cleared' as const}})
const settle=async()=>{await new Promise(resolve=>setTimeout(resolve,0));await nextTick()}
function fixture(){
  const lifetime=new AbortController(),scope=effectScope()
  const ctx=reactive<PortraitContext>({treeId:'t',viewerPersonId:'a',card:card(),visible:true,website:true,lifetime:lifetime.signal})
  const confirmed=vi.fn((c:NonNullable<PortraitContext['card']>)=>{if(ctx.card?.id===c.id&&ctx.card.revision<=c.revision)ctx.card=c})
  const expired=vi.fn(),denied=vi.fn(),refresh=vi.fn()
  const api=()=>scope.run(()=>useProfilePortrait(()=>ctx,confirmed,expired,denied,refresh))!
  const stop=()=>{scope.stop();lifetime.abort();vi.unstubAllGlobals()}
  return {ctx,api,stop,confirmed,expired,denied,refresh}
}
test('FT-005 W5 replacement keeps confirmed portrait until response; lost PUT retries same receipt and applies current cleared revision, not old material',async()=>{
  const f=fixture();let id='',confirms=0,puts=0,reservations=0
  vi.stubGlobal('fetch', async (url:string,init:RequestInit)=>{
    if(url===root+'/uploads'){
      reservations++;const body=JSON.parse(String(init.body));id=body.uploadId;expect(body).toMatchObject({treeId:'t',viewerPersonId:'a',revision:2,size:5,contentType:'image/png'});expect(body.sha256).toMatch(/^[a-f0-9]{64}$/)
      return Response.json({uploadId:id,uploadUrl:'https://storage.test/put',headers:{'If-None-Match':'*'}})
    }
    if(url==='https://storage.test/put'){puts++;expect(init.credentials).toBe('omit');throw Error('lost PUT response')}
    if(url===root+'/uploads/'+id+'/confirm'){confirms++; return confirms===1?Response.json({code:'photo_pending'},{status:409}):Response.json({materialId:'replacement',appliedRevision:3,card:cleared(4)})}
    throw Error('unexpected '+url)
  })
  try{const api=f.api();await api.submit(new File(['photo'],'photo.png',{type:'image/png'}));expect(api.state.value).toBe('unknown');expect(f.ctx.card?.portrait?.materialId).toBe('old');expect(f.confirmed).not.toHaveBeenCalled();await api.submit(new File(['other'],'other.png',{type:'image/png'}));await api.retry();expect(api.state.value).toBe('saved');expect(f.ctx.card?.portrait?.state).toBe('cleared');expect(f.ctx.card?.revision).toBe(4);expect([reservations,puts,confirms]).toEqual([1,1,2])}finally{f.stop()}
})
test('FT-005 W5 late confirmation A→B→A updates only scope A and never changes B',async()=>{
  const f=fixture();let finish!:(r:Response)=>void;let id=''
  vi.stubGlobal('fetch',async(url:string,init:RequestInit)=>{
    if(url===root+'/uploads'){id=JSON.parse(String(init.body)).uploadId;return Response.json({uploadId:id,uploadUrl:'https://storage.test/put',headers:{}})}
    if(url==='https://storage.test/put')return new Response(null,{status:200})
    if(url===root+'/uploads/'+id+'/confirm')return new Promise<Response>(r=>finish=r)
    throw Error(url)
  })
  try{const api=f.api(),sending=api.submit(new File(['photo'],'photo.png',{type:'image/png'}));await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));f.ctx.card=card('cb',5,'other');expect(api.state.value).toBe('idle');expect(api.thumbnail.value).toContain('/other');finish(Response.json({materialId:'new',appliedRevision:3,card:card('ca',3,'new')}));await sending;expect(f.ctx.card.id).toBe('cb');expect(f.ctx.card.portrait?.materialId).toBe('other');expect(f.confirmed).toHaveBeenCalledWith(card('ca',3,'new'),'t','a');f.ctx.card=card('ca',3,'new');expect(api.state.value).toBe('saved');expect(api.thumbnail.value).toContain('/new')}finally{f.stop()}
})
test('FT-005 W5 stale upload and original responses ignored after account switch or newer revision',async()=>{
  const f=fixture();let original!:(r:Response)=>void,confirm!:(r:Response)=>void,id='';let images=0
  vi.stubGlobal('fetch',async(url:string,init:RequestInit)=>{
    if(url.startsWith(root+'/original?'))return new Promise<Response>(r=>original=r)
    if(url===root+'/uploads'){id=JSON.parse(String(init.body)).uploadId;return Response.json({uploadId:id,uploadUrl:'https://storage.test/put',headers:{}})}
    if(url==='https://storage.test/put')return new Response(null,{status:200})
    if(url===root+'/uploads/'+id+'/confirm')return new Promise<Response>(r=>confirm=r)
    images++;return new Response(new Blob(['photo'],{type:'image/png'}))
  })
  try{const api=f.api();void api.openOriginal();await vi.waitFor(()=>expect(original).toBeTypeOf('function'));f.ctx.card=card('ca',3,'new');original(Response.json({url:'https://storage.test/old'}));await settle();expect(api.original.value).toBeUndefined();expect(images).toBe(0);const sending=api.submit(new File(['photo'],'photo.png',{type:'image/png'}));await vi.waitFor(()=>expect(confirm).toBeTypeOf('function'));f.ctx.viewerPersonId='b';confirm(Response.json({materialId:'late',appliedRevision:4,card:card('ca',4,'late')}));await sending;expect(f.confirmed).not.toHaveBeenCalled();expect(api.state.value).toBe('idle');f.ctx.website=false;expect(api.allowed.value).toBe(false)}finally{f.stop()}
})
test('FT-005 W5 clear is separate; lost response reconciles read only, conflict and approval preserve old confirmed state',async()=>{
  const f=fixture();let clearCalls=0,reads=0
  vi.stubGlobal('fetch',async(url:string,init:RequestInit)=>{
    if(url===root+'/clear'){clearCalls++;expect(JSON.parse(String(init.body))).toEqual({treeId:'t',viewerPersonId:'a',revision:2});throw Error('lost clear response')}
    if(url.startsWith('/api/tree/cards/ca?')){reads++;return Response.json({card:cleared(3)})}
    throw Error(url)
  })
  try{const api=f.api();await api.clear();expect(api.state.value).toBe('unknown');expect(f.ctx.card?.portrait?.materialId).toBe('old');await api.retry();expect(api.state.value).toBe('saved');expect([clearCalls,reads]).toEqual([1,1]);expect(f.ctx.card?.portrait?.state).toBe('cleared')}
  finally{f.stop()}
  const f2=fixture();let requests=0
  vi.stubGlobal('fetch',async()=>{requests++;return requests===1?Response.json({code:'approval_required'},{status:403}):Response.json({code:'photo_conflict'},{status:409})})
  try{const api=f2.api();await api.clear();expect(api.state.value).toBe('approval');expect(f2.ctx.card?.portrait?.materialId).toBe('old');expect(f2.denied).not.toHaveBeenCalled();api.cancel();await api.clear();expect(api.state.value).toBe('conflict');expect(f2.ctx.card?.portrait?.materialId).toBe('old');expect(f2.refresh).toHaveBeenCalledTimes(1)}finally{f2.stop()}
})

test('FT-005 W5 revoked write shows permission denial without applying, while a late denial for hidden A does not disturb B',async()=>{
  const f=fixture();let pending!:(r:Response)=>void
  vi.stubGlobal('fetch',async()=>new Promise<Response>(r=>pending=r))
  try{const api=f.api();const clearing=api.clear();await vi.waitFor(()=>expect(pending).toBeTypeOf('function'));pending(new Response(null,{status:403}));await clearing;expect(api.state.value).toBe('denied');expect(f.denied).toHaveBeenCalledTimes(1);expect(f.confirmed).not.toHaveBeenCalled();expect(f.ctx.card?.portrait?.materialId).toBe('old')
    pending=undefined as unknown as typeof pending;const hidden=api.clear();await vi.waitFor(()=>expect(pending).toBeTypeOf('function'));f.ctx.card=card('cb',5,'other');pending(new Response(null,{status:403}));await hidden;expect(api.state.value).toBe('idle');expect(f.denied).toHaveBeenCalledTimes(1);expect(f.ctx.card.portrait?.materialId).toBe('other')
  }finally{f.stop()}
})

test('FT-005 W5 lost clear before commit: same-revision server read unlocks explicit clear, never auto-repeats',async()=>{
  const f=fixture();let clearCalls=0,reads=0
  vi.stubGlobal('fetch',async(url:string,init:RequestInit)=>{
    if(url===root+'/clear'){
      clearCalls++;expect(JSON.parse(String(init.body))).toEqual({treeId:'t',viewerPersonId:'a',revision:2})
      if(clearCalls===1)throw Error('request never committed')
      return Response.json({card:cleared(3)})
    }
    if(url.startsWith('/api/tree/cards/ca?')){reads++;return Response.json({card:card()})}
    throw Error(url)
  })
  try{
    const api=f.api();await api.clear();expect(api.state.value).toBe('unknown');expect(api.hasPending.value).toBe(true)
    await api.retry();expect(api.state.value).toBe('unapplied');expect(api.hasPending.value).toBe(false);expect(f.ctx.card?.revision).toBe(2);expect(f.ctx.card?.portrait?.materialId).toBe('old');expect([clearCalls,reads]).toEqual([1,1])
    // Only this explicit new click may send another mutation.
    await api.clear();expect(api.state.value).toBe('saved');expect(f.ctx.card?.revision).toBe(3);expect(f.ctx.card?.portrait?.state).toBe('cleared');expect([clearCalls,reads]).toEqual([2,1])
  }finally{f.stop()}
})
