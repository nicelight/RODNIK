import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import type { components } from '../record-api'
import { loadPortraitImage, portraitMime, portraitMaxSize, portraitURL } from './portraitImage'

type Card = components['schemas']['FamilyCard'] & { portrait?: Portrait }
export type Portrait = { state: 'manual' | 'cleared', materialId?: string, thumbnailUrl?: string }
export type PortraitContext = { treeId?: string, viewerPersonId?: string, card?: Card, visible: boolean, website: boolean, lifetime: AbortSignal }
type Scope = { treeId: string, viewerPersonId: string, cardId: string, personId: string, revision: number }
type State = 'idle'|'hashing'|'sending'|'unknown'|'conflict'|'approval'|'denied'|'invalid'|'unapplied'|'saved'
type Write = { scope: Scope, state: State, operation: 'clear'|'upload', id?: string, file?: File, sha256?: string, putAttempted: boolean }
type Update = { card: Card, materialId?: string, appliedRevision?: number }
const base = (s: Scope) => '/api/tree/cards/' + encodeURIComponent(s.cardId) + '/portrait'
const bodyScope = (s: Scope) => ({ treeId: s.treeId, viewerPersonId: s.viewerPersonId })
const endpoint = (url: string, s: Scope) => url+'?'+new URLSearchParams(bodyScope(s))
const key = (s: Pick<Scope,'treeId'|'viewerPersonId'|'cardId'>) => JSON.stringify([s.treeId,s.viewerPersonId,s.cardId])
const validPortrait = (value: unknown): value is Portrait | undefined => {
  if (value === undefined) return true
  if (!value || typeof value !== 'object') return false
  const p = value as Portrait
  if (p.state === 'cleared') return p.materialId === undefined && p.thumbnailUrl === undefined
  return p.state === 'manual' && (p.materialId === undefined || typeof p.materialId === 'string' && !!p.materialId) && (p.thumbnailUrl === undefined || portraitURL(p.thumbnailUrl))
}
const validCard = (card: unknown, s: Scope): card is Card => {
  const c = card as Card | undefined
  return !!c && c.id === s.cardId && c.personId === s.personId && typeof c.name === 'string' && Array.isArray(c.variants) && c.variants.every(v=>typeof v==='string') && Number.isSafeInteger(c.revision) && c.revision >= s.revision && validPortrait(c.portrait)
}

export function useProfilePortrait(context: () => PortraitContext,
  confirmed: (card: Card, treeId: string, viewerPersonId: string) => void,
  expired: () => void, denied: () => void, refresh: () => void) {
  const scope = computed<Scope|undefined>(() => {
    const {treeId,viewerPersonId,card,visible,website,lifetime} = context()
    return treeId && viewerPersonId && card && visible && website && !lifetime.aborted
      ? {treeId,viewerPersonId,cardId:card.id,personId:card.personId,revision:card.revision} : undefined
  })
  const writes = reactive(new Map<string,Write>())
  const controllers = new Map<string,AbortController>()
  const statuses = reactive(new Map<string,State>())
  const activeKey = computed(()=>scope.value ? key(scope.value) : '')
  const state = computed<State>(()=>writes.get(activeKey.value)?.state ?? statuses.get(activeKey.value) ?? 'idle')
  const busy = computed(()=>state.value==='hashing'||state.value==='sending')
  const hasPending = computed(()=>writes.has(activeKey.value))
  const lifetime = context().lifetime
  let disposed = false
  const alive = () => !disposed && !lifetime.aborted && !context().lifetime.aborted
  const matchesSession = (s: Scope) => alive() && context().website && context().treeId===s.treeId && context().viewerPersonId===s.viewerPersonId
  const shown = (s:Scope) => matchesSession(s) && activeKey.value===key(s)
  const sameSession = computed(()=>JSON.stringify([context().treeId,context().viewerPersonId,context().website]))
  const original = ref<string>()
  const originalState = ref<'idle'|'waiting'|'ready'|'error'>('idle')
  const thumbnailOverride = ref<{identity:string,url?:string}>()
  const identity = computed(()=>scope.value ? `${activeKey.value}:${scope.value.revision}:${context().card?.portrait?.materialId??''}` : '')
  const thumbnail = computed(()=>thumbnailOverride.value?.identity===identity.value ? thumbnailOverride.value.url : context().card?.portrait?.thumbnailUrl)
  let originalController: AbortController|undefined
  let thumbController: AbortController|undefined
  function closeOriginal() {
    originalController?.abort();originalController=undefined
    if(original.value) URL.revokeObjectURL(original.value)
    original.value=undefined;originalState.value='idle'
  }
  function resetRead(){closeOriginal();thumbController?.abort();thumbnailOverride.value=undefined}
  function resetWrites(){for(const controller of controllers.values()) controller.abort();controllers.clear();writes.clear();statuses.clear()}
  function dispose(){disposed=true;resetRead();resetWrites()}
  watch(sameSession,()=>{resetRead();resetWrites()},{flush:'sync'})
  watch(identity,resetRead,{flush:'sync'})
  lifetime.addEventListener('abort',dispose,{once:true})
  onScopeDispose(()=>{lifetime.removeEventListener('abort',dispose);dispose()})
  function apply(s: Scope, card: Card){ if(matchesSession(s)) confirmed(card,s.treeId,s.viewerPersonId) }
  const post=(url:string,s:Scope,data:object,signal:AbortSignal)=>fetch(url,{method:'POST',headers:{'X-Rodnik':'1','Content-Type':'application/json'},cache:'no-store',signal,body:JSON.stringify({...bodyScope(s),...data})})
  async function refreshThumbnail(){
    const s=scope.value;if(!s)return
    thumbController?.abort();const c=thumbController=new AbortController(),stamp=identity.value
    const active=()=>shown(s)&&identity.value===stamp&&!c.signal.aborted
    try {
      const r=await fetch(endpoint(base(s),s),{signal:c.signal,cache:'no-store'})
      if(!active())return
      if(r.status===401){expired();return}if(r.status===403){denied();return}if(!r.ok)return
      const data=await r.json();if(!active()||!Number.isSafeInteger(data?.revision)||data.revision<s.revision||!validPortrait(data.portrait))return
      // A changed revision is reconciled by the full profile GET, never a fabricated card.
      if(data.revision!==s.revision || data.portrait?.state!==context().card?.portrait?.state || data.portrait?.materialId!==context().card?.portrait?.materialId){refresh();return}
      thumbnailOverride.value={identity:stamp,url:data.portrait?.thumbnailUrl}
    } catch { /* keep placeholder; explicit retry remains available */ }
  }
  async function openOriginal(){
    const s=scope.value,p=context().card?.portrait;if(!s||p?.state!=='manual'||!p.materialId)return
    closeOriginal();const c=originalController=new AbortController(),stamp=identity.value
    const active=()=>shown(s)&&identity.value===stamp&&!c.signal.aborted
    originalState.value='waiting'
    try {
      const r=await fetch(endpoint(base(s)+'/original',s),{signal:c.signal,cache:'no-store'})
      if(!active())return
      if(r.status===401){expired();return}if(r.status===403){closeOriginal();denied();return}if(!r.ok)throw Error()
      const data=await r.json();if(!active())return
      const blob=await loadPortraitImage(data?.url,c.signal);if(!active())return
      original.value=URL.createObjectURL(blob);originalState.value='ready'
    }catch{if(active())originalState.value='error'}
  }
  function finish(attempt:Write,result:State){const k=key(attempt.scope);controllers.delete(k);writes.delete(k);statuses.set(k,result)}
  function cancel(){const s=scope.value;if(!s||busy.value||state.value==='unknown')return;const k=key(s);controllers.get(k)?.abort();controllers.delete(k);writes.delete(k);statuses.delete(k)}
  function fail(attempt:Write,result:State){
    if(result==='approval'){attempt.state=result;return} // retain exact selected file, never submit an approval automatically
    finish(attempt,result)
    if(result==='conflict'&&shown(attempt.scope))refresh()
  }
  async function processFailure(r:Response,attempt:Write,active:()=>boolean):Promise<'pending'|'stop'> {
    if(!active())return 'stop'
    if(r.status===401){resetWrites();expired();return 'stop'}
    if(r.status===403){let code:unknown;try{code=(await r.json())?.code}catch{};if(!active())return 'stop';if(code==='approval_required'){fail(attempt,'approval');return 'stop'};finish(attempt,'denied');if(shown(attempt.scope))denied();return 'stop'}
    if(r.status===409){let code:unknown;try{code=(await r.json())?.code}catch{};if(!active())return 'stop';if(code==='photo_pending'&&attempt.operation==='upload')return 'pending';fail(attempt,'conflict');return 'stop'}
    if(r.status===400){fail(attempt,'invalid');return 'stop'}
    throw Error('unknown write')
  }
  async function send(attempt:Write){
    const s=attempt.scope,k=key(s);if(!matchesSession(s)||writes.get(k)!==attempt)return
    controllers.get(k)?.abort();const c=new AbortController();controllers.set(k,c)
    const active=()=>matchesSession(s)&&writes.get(k)===attempt&&controllers.get(k)===c&&!c.signal.aborted
    attempt.state='sending'
    const applied=(data:Update,requireReceipt:boolean)=>{
      if(!active())return
      if(!validCard(data?.card,s)||requireReceipt&&(typeof data.materialId!=='string'||!data.materialId||!Number.isSafeInteger(data.appliedRevision)||data.appliedRevision! <= s.revision||data.appliedRevision! > data.card.revision))throw Error('invalid write response')
      if(!requireReceipt && (data.card.portrait?.state!=='cleared'||data.card.revision<=s.revision))throw Error('invalid clear response')
      apply(s,data.card);finish(attempt,'saved')
    }
    const confirm=async():Promise<'pending'|'stop'>=>{
      const r=await post(base(s)+'/uploads/'+encodeURIComponent(attempt.id!)+'/confirm',s,{},c.signal)
      if(!active())return 'stop'
      if(!r.ok)return processFailure(r,attempt,active)
      applied(await r.json(),true);return 'stop'
    }
    try {
      if(attempt.operation==='clear'){
        const r=await post(base(s)+'/clear',s,{revision:s.revision},c.signal)
        if(!active())return
        if(!r.ok){await processFailure(r,attempt,active);return}
        applied(await r.json(),false);return
      }
      if(attempt.putAttempted && await confirm()!=='pending')return
      const file=attempt.file!
      const r=await post(base(s)+'/uploads',s,{uploadId:attempt.id,size:file.size,sha256:attempt.sha256,contentType:file.type,revision:s.revision},c.signal)
      if(!active())return
      if(!r.ok){if(await processFailure(r,attempt,active)==='pending'&&active())attempt.state='unknown';return}
      const reservation=await r.json();if(!active())return
      if(reservation?.uploadId!==attempt.id)throw Error('wrong receipt')
      if(reservation.materialId){applied(reservation,true);return}
      if(!portraitURL(reservation.uploadUrl)||!reservation.headers||typeof reservation.headers!=='object')throw Error('invalid reservation')
      attempt.putAttempted=true
      try {await fetch(reservation.uploadUrl,{method:'PUT',headers:reservation.headers,body:file,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:c.signal})}catch{/* only confirm this exact receipt */}
      if(active()&&await confirm()==='pending'&&active())attempt.state='unknown'
    }catch{if(active())attempt.state='unknown'}
  }
  async function submit(file:File){
    const s=scope.value;if(!s||hasPending.value||busy.value)return
    const k=key(s)
    if(!portraitMime.has(file.type)||file.size<1||file.size>portraitMaxSize){statuses.set(k,'invalid');return}
    const write:Write={scope:s,operation:'upload',state:'hashing',file,id:crypto.randomUUID(),putAttempted:false}
    writes.set(k,write);const attempt=writes.get(k)!
    try{
      const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
      if(!matchesSession(s)||writes.get(k)!==attempt)return
      attempt.sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');await send(attempt)
    }catch{if(matchesSession(s)&&writes.get(k)===attempt)finish(attempt,'invalid')}
  }
  async function clear(){
    const s=scope.value;if(!s||hasPending.value||context().card?.portrait?.state!=='manual')return
    const k=key(s);writes.set(k,{scope:s,operation:'clear',state:'sending',putAttempted:false});await send(writes.get(k)!)
  }
  async function retry(){
    const s=scope.value,attempt=writes.get(activeKey.value);if(!s||!attempt||attempt.state!=='unknown')return
    if(attempt.operation==='upload'){await send(attempt);return}
    // A lost clear response is reconciled by reading, never automatically repeated.
    const k=key(attempt.scope),c=new AbortController();controllers.get(k)?.abort();controllers.set(k,c);attempt.state='sending'
    const active=()=>matchesSession(attempt.scope)&&writes.get(k)===attempt&&controllers.get(k)===c&&!c.signal.aborted
    try{
      const r=await fetch('/api/tree/cards/'+encodeURIComponent(attempt.scope.cardId)+'?'+new URLSearchParams(bodyScope(attempt.scope)),{signal:c.signal,cache:'no-store'})
      if(!active())return;if(!r.ok){await processFailure(r,attempt,active);return}
      const data=await r.json();if(!active()||!validCard(data?.card,attempt.scope))throw Error()
      apply(attempt.scope,data.card)
      if(data.card.revision>attempt.scope.revision){finish(attempt,data.card.portrait?.state==='cleared'?'saved':'conflict');return}
      // The server still reports the original revision and a manual portrait.
      // A new explicit clear may use that revision; even if the old request
      // finishes later, the server's single revision check prevents a double write.
      // This is not a success receipt and never automatically resends clear.
      if(data.card.revision===attempt.scope.revision && data.card.portrait?.state==='manual'){finish(attempt,'unapplied');return}
      attempt.state='unknown'
    }catch{if(active())attempt.state='unknown'}
  }
  return {allowed:computed(()=>!!scope.value&&alive()),state,busy,hasPending,thumbnail,identity,original,originalState,openOriginal,closeOriginal,refreshThumbnail,submit,clear,retry,cancel}
}
