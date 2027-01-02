<script setup lang="ts">
import { computed, reactive, toRaw, nextTick, watch, onBeforeUnmount, onMounted, onUnmounted, ref } from 'vue'
import { t } from 'i18next'
import { glow, size, overlap } from '../../../docs/design/rodnik-preferences.json'
import { mergeFamily } from './mergeFamily'
import type { CardInvitations } from '../access/invitationIssues'
import { readFamily } from './readFamily'
import { useNameEditor } from './useNameEditor'
import { usePersonProfile } from '../profile/usePersonProfile'
import ProfileFields from '../profile/ProfileFields.vue'
import ProfileEntries from '../profile/ProfileEntries.vue'
import PrivatePhotos from '../profile/PrivatePhotos.vue'
import ProfilePortrait from '../profile/ProfilePortrait.vue'
import PortraitThumbnail from '../profile/PortraitThumbnail.vue'
import { sections,sectionLabels,sectionKeys,entryLabels,entryDateKeys,entryTextKeys } from '../profile/profileEntries'
import { textFields, dateFields, dateLabel, fieldLabels } from '../profile/profileFields'
import { useKinshipPath, type KinshipPair } from './useKinshipPath'
import { bindTelegramBack } from '../access/telegramBack'
import RelativeSearch from './RelativeSearch.vue'
import InviteRelative from './InviteRelative.vue'
import TreePortrait from './TreePortrait.vue'
import KinshipCurve from './KinshipCurve.vue'
import { selectionBox, portraitsInside } from './portraitSelection'
import { overlapsNeighbor, returnDuration, returnPosition } from './portraitReturn'
import { dragPosition, dragScene, dragOrigins, movePortraits, type Point } from './portraitDrag'
import { branchReach, foldsToReveal, inViewport, includePortrait, openedBranches, visibleFamily } from './visibleFamily'
import { treeScale, portraitScale, wheelPixels } from './treeZoom'
import { divorcePresentation, familyLayout, marriageCounterpart } from './familyLayout'
import type { components, operations } from '../record-api'

type Family = components['schemas']['FamilyTree']
type Start = operations['startTree']['requestBody']['content']['application/json']
const props = defineProps<{ suspended: boolean }>()
const emit = defineEmits<{ changed: [feedback?: Promise<string>] }>()
const family = ref<Family>()
const owner = computed(() => family.value?.cards.find(c => c.personId === family.value?.personId))
const selected = ref<string>()
const newCard = ref<string>()
const invitationCard = computed(() => selected.value ? target.value : family.value?.cards.find(c => c.id === newCard.value))
const target = computed(() => family.value?.cards.find(c => c.personId === selected.value) ?? owner.value)
const lifetime = new AbortController()
onBeforeUnmount(() => lifetime.abort())
const access = ref<'open' | 'checking' | 'unknown'>('open')
const anchorId = ref<string>()
// Этот экземпляр живёт до конца сеанса. На экране приглашения снимаем
// содержимое, включая одноразовые ссылки, но оставляем черновики и записи.
const invitations = new Map<string, CardInvitations>()
function changeSession(feedback?: Promise<string>) {
  if (!lifetime.signal.aborted) emit('changed', feedback)
}
const visibleTree = computed(() => !props.suspended && access.value === 'open')
// Пара сравнения не меняет выбранную карточку и группу перемещения.
const comparison = ref<Partial<KinshipPair>>()
const compareEnd = ref<keyof KinshipPair>('firstId')
const kinshipPair = computed(() => {
  if (anchorId.value) return undefined
  if (comparison.value) {
    const { firstId, secondId } = comparison.value
    return firstId && secondId && firstId !== secondId ? { firstId, secondId } : undefined
  }
  return family.value && selected.value && selected.value !== family.value.personId
    ? { firstId: family.value.personId, secondId: selected.value } : undefined
})
const { state: kinship, retry: retryKinship } =
  useKinshipPath(family, kinshipPair, visibleTree, lifetime.signal, changeSession, verifyAccess)
const kinshipPath = computed(() => kinship.value.kind === 'ready' && kinship.value.path.kind === 'found'
  ? kinship.value.path : undefined)
const highlightedParents = computed(() => new Set(kinshipPath.value?.steps.flatMap(step => step.type === 'parent'
  ? [step.direction === 'parent' ? step.toId + ':' + step.fromId : step.fromId + ':' + step.toId] : [])))
const highlightedMarriages = computed(() => new Set(kinshipPath.value?.steps.flatMap(step =>
  step.type === 'marriage' && step.marriageId ? [step.marriageId] : [])))
const marriageEndpoints = computed(() => {
  const byPerson = new Map<string, string[]>()
  for (const step of kinshipPath.value?.steps ?? []) {
    if (step.type !== 'marriage' || !step.marriageId) continue
    for (const id of [step.fromId, step.toId]) {
      const ids = byPerson.get(id) ?? []
      ids.push(step.marriageId)
      byPerson.set(id, ids)
    }
  }
  return byPerson
})
const revealKinship = ref(false)
watch(kinship, () => { revealKinship.value = false }, { flush: 'sync' })

let releaseCompareBack: (() => void) | undefined
function bindCompareBack() {
  if (!comparison.value || lifetime.signal.aborted || props.suspended || profileId.value) return
  releaseCompareBack?.()
  releaseCompareBack = bindTelegramBack(() => {
    if (!props.suspended && !history.state?.settings && !document.querySelector('dialog[open]')) finishComparison()
  })
}
function beginComparison() {
  if (comparison.value) return
  comparison.value = {}
  compareEnd.value = 'firstId'
  history.pushState({ ...history.state, kinshipComparison: true }, '')
  bindCompareBack()
}
function finishComparison(fromBack = false) {
  if (!comparison.value) return
  comparison.value = undefined
  revealKinship.value = false
  releaseCompareBack?.()
  releaseCompareBack = undefined
  if (!fromBack && history.state?.kinshipComparison) history.back()
}
function comparePop() {
  if (!comparison.value) return
  if (!history.state?.kinshipComparison) finishComparison(true)
  else if (!history.state?.settings && !props.suspended) void nextTick(bindCompareBack)
}
onMounted(() => window.addEventListener('popstate', comparePop))
onBeforeUnmount(() => {
  window.removeEventListener('popstate', comparePop)
  releaseCompareBack?.()
  if (comparison.value && history.state?.kinshipComparison)
    history.replaceState({ ...history.state, kinshipComparison: false }, '')
})
watch(() => props.suspended, hidden => {
  if (!comparison.value) return
  if (hidden) { releaseCompareBack?.(); releaseCompareBack = undefined }
  else bindCompareBack()
})
function chooseComparison(id: string) {
  const current = comparison.value
  if (!current) return
  const end = compareEnd.value
  if (id === current[end === 'firstId' ? 'secondId' : 'firstId']) return
  comparison.value = { ...current, [end]: id }
  if (end === 'firstId') compareEnd.value = 'secondId'
}
function swapComparison() {
  if (!comparison.value?.firstId || !comparison.value.secondId) return
  comparison.value = { firstId: comparison.value.secondId, secondId: comparison.value.firstId }
}
function resetComparison() {
  comparison.value = {}
  compareEnd.value = 'firstId'
}


const website = !window.Telegram?.WebApp?.initData
function confirmPortrait(card: components['schemas']['FamilyCard'], treeId:string, viewerPersonId:string) {
  if (lifetime.signal.aborted || family.value?.treeId!==treeId || family.value?.personId!==viewerPersonId) return
  mergeFamily(family.value,{cards:[card]})
}
type PortraitCard=components['schemas']['FamilyCard']
const thumbnailReads=new Map<string,AbortController>()
const thumbnailAttempts=new Map<string,{identity:string,at:number}>()
function clearThumbnailReads() {
  for(const controller of thumbnailReads.values())controller.abort()
  thumbnailReads.clear()
  // Keep the retry bound across a temporary access verification; otherwise
  // a forbidden card can repeatedly hide and reopen the same tree.
}
watch(visibleTree, shown=>{if(!shown)clearThumbnailReads()},{flush:'sync'})
onBeforeUnmount(clearThumbnailReads)
async function refreshTreePortrait(card:PortraitCard) {
  const tree=family.value
  if(!website||!visibleTree.value||lifetime.signal.aborted||!tree||card.portrait?.state!=='manual')return
  const {id:cardId,personId,revision}=card
  const {materialId,thumbnailUrl}=card.portrait
  const current=tree.cards.find(c=>c.id===cardId)
  if(current?.revision!==revision||current.portrait?.materialId!==materialId||
     current.portrait?.thumbnailUrl!==thumbnailUrl||thumbnailReads.has(cardId))return
  const identity=JSON.stringify([revision,materialId])
  const last=thumbnailAttempts.get(card.id)
  if(last?.identity===identity&&Date.now()-last.at<30000)return
  thumbnailAttempts.set(card.id,{identity,at:Date.now()})
  const controller=new AbortController()
  thumbnailReads.set(card.id,controller)
  const active=()=>!controller.signal.aborted&&!lifetime.signal.aborted&&visibleTree.value&&
    family.value?.treeId===tree.treeId&&family.value?.personId===tree.personId
  try {
    const q=new URLSearchParams({treeId:tree.treeId,viewerPersonId:tree.personId})
    const result=await fetch('/api/tree/cards/'+encodeURIComponent(card.id)+'?'+q,{signal:controller.signal,cache:'no-store'})
    if(!active())return
    if(result.status===401){changeSession();return}
    if(result.status===403){verifyAccess();return}
    if(!result.ok)return
    const data:components['schemas']['PersonProfile']=await result.json()
    if(!active()||data.card?.id!==cardId||data.card.personId!==personId||
      !Number.isSafeInteger(data.card.revision)||data.card.revision<revision)return
    // If another response has already refreshed or replaced this card, do not
    // overwrite its newer descriptor with the response for the failed URL.
    const latest=family.value!.cards.find(c=>c.id===cardId)
    if(latest?.revision!==revision||latest.portrait?.materialId!==materialId||
      latest.portrait?.thumbnailUrl!==thumbnailUrl)return
    mergeFamily(family.value!,{cards:[data.card]})
  } catch { /* fallback remains; a later view can retry */ }
  finally {if(thumbnailReads.get(card.id)===controller)thumbnailReads.delete(card.id)}
}
const profileId = ref<string>()
const profileExpanded=ref(false)
watch(profileId,id=>{if(!id)profileExpanded.value=false})
const profileTreeId = ref<string>()
const profileTarget = computed(() => visibleTree.value && profileId.value && profileTreeId.value === family.value?.treeId
  ? family.value?.cards.find(card => card.id === profileId.value) : undefined)
const profileReadId = computed(() => profileTreeId.value === family.value?.treeId
  ? profileId.value : undefined)
const { result: profile, state: profileState, retry: retryProfile } =
  usePersonProfile(family, profileReadId, visibleTree, lifetime.signal, changeSession, () => {
    verifyAccess()
  })
const { draft, openingError, changed, conflict, openEditor, saveName, cancelEdit, reconcile } =
  useNameEditor(family, profileTarget, changeSession, verifyAccess, profile)
function profileUrl(id?: string) {
  const url = new URL(location.href)
  if (id && family.value) {
    url.searchParams.set('treeId', family.value.treeId)
    url.searchParams.set('cardId', id)
  } else {
    url.searchParams.delete('treeId')
    url.searchParams.delete('cardId')
  }
  return url.pathname + url.search + url.hash
}
let releaseProfileBack: (() => void) | undefined
function bindProfileBack() {
  releaseProfileBack?.()
  releaseProfileBack = undefined
  if (!profileId.value || !visibleTree.value || history.state?.settings) return
  releaseProfileBack = bindTelegramBack(() => {
    if (!history.state?.settings && !document.querySelector('dialog[open]')) closeProfile()
  })
}
function openProfile(id: string, edit = false) {
  if (!family.value || !visibleTree.value) return
  if (id !== profileId.value) history.pushState({ ...history.state, profileHistory: true }, '', profileUrl(id))
  profileTreeId.value = family.value.treeId
  profileId.value = id
  if (edit) openEditor()
  releaseCompareBack?.()
  releaseCompareBack = undefined
  bindProfileBack()
  void nextTick(() => document.querySelector<HTMLButtonElement>('.person-profile header button')?.focus({ preventScroll: true }))
}
function closeProfile() {
  if (history.state?.profileHistory) history.back()
  else {
    history.replaceState({ ...history.state, profileHistory: false }, '', profileUrl())
    profileId.value = undefined
    bindProfileBack()
    bindCompareBack()
  }
}
function profilePop() {
  const q = new URLSearchParams(location.search)
  profileTreeId.value = q.get('treeId') || undefined
  profileId.value = q.get('cardId') || undefined
  bindProfileBack()
  if (!profileId.value) bindCompareBack()
}
function profileEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && profileId.value && visibleTree.value && !document.querySelector('dialog[open]')) {
    event.preventDefault()
    closeProfile()
  }
}
watch([visibleTree, () => family.value?.treeId], ([shown, treeId]) => {
  if (shown && treeId) profilePop()
  else bindProfileBack()
})
onMounted(() => {
  window.addEventListener('popstate', profilePop)
  window.addEventListener('keydown', profileEscape)
})
onBeforeUnmount(() => {
  releaseProfileBack?.()
  window.removeEventListener('popstate', profilePop)
  window.removeEventListener('keydown', profileEscape)
})
type Addition = {
  role: 'parent' | 'child' | 'spouse' | 'separate'
  certainty: components['schemas']['ParentLink']['certainty']
  parentRole: components['schemas']['ParentLink']['role']
  gender: NonNullable<Relative['gender']> | ''
  name: string
  variants: string
  pending?: boolean
  error?: string
  retryLink?: Link
  before?: Set<string>
  ambiguous?: boolean
}
function emptyForm(): Addition {
  return { role: 'parent', certainty: 'confirmed', parentRole: 'primary', gender: '', name: '', variants: '' }
}
const form = ref(emptyForm())
const reading = ref(false)
const readError = ref('')
const additionLocked = computed(() => form.value.pending || !!form.value.before || !!form.value.retryLink ||
  (!family.value && (reading.value || !!readError.value)))
const additions = new Map<string, Addition>()
const anchor = computed(() => family.value?.cards.find(card => card.personId === anchorId.value))
const recipient = computed(() => anchor.value?.id ?? target.value?.id)
watch(recipient, (id, previous) => {
  if (previous && (additionLocked.value || form.value.name || form.value.variants || form.value.error)) {
    additions.set(previous, form.value)
  }
  form.value = (id && additions.get(id)) || emptyForm()
}, { flush: 'sync' })
function resetForm() {
  if (recipient.value) additions.delete(recipient.value)
  form.value = emptyForm()
}
function chooseResult(card: components['schemas']['FamilyCard']) {
  if (comparison.value) {
    chooseComparison(card.personId)
    void focusPerson(card.personId, false)
    return
  }
  // Результат поиска открывает карточку самостоятельно, не продолжая
  // дополнительную ветвь от предыдущего выбранного человека.
  const openingProfile = !anchor.value
  if (openingProfile) openPrimaryContext(card.personId)
  revealPerson(card.personId)
  choose(card.personId)
  if (openingProfile) openProfile(card.id)
}
let opening = 0
function choose(id: string) {
  opening++
  if (anchor.value && (additionLocked.value || marriageSaving.value)) anchorId.value = undefined
  selected.value = id
  newCard.value = undefined
  marriageNotice.value = ''
  divorceCandidate.value = undefined
  selectedMarriageId.value = undefined
  void focusPerson(id)
}
const width = ref(window.innerWidth)
const resize = () => { width.value = window.innerWidth }
onMounted(() => window.addEventListener('resize', resize))
onUnmounted(() => window.removeEventListener('resize', resize))

// Браузер сообщает высоту уже перенесённого текста, включая смену шрифта.
const labelHeights = ref(new Map<string, number>())
const labels = new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) {
    const id = (target as HTMLElement).dataset.person!
    // Короткие имена помещаются в стандартный отступ между рядами.
    if (contentRect.height > 31) labelHeights.value.set(id, contentRect.height)
    else labelHeights.value.delete(id)
  }
})
const vMeasure = {
  mounted(el: HTMLElement) { labels.observe(el) },
  unmounted(el: HTMLElement) {
    labels.unobserve(el)
  },
}

const positions = new Map<string, Point>()
const layout = computed(() => {
  if (!family.value || !owner.value) return
  const diameter = Math.max(60, Math.min(100, Math.floor((width.value - 42) / 5))) * size / 100
  return familyLayout(family.value, diameter, undefined, { positions, width: width.value })
})
const revealed = ref(new Set<string>())
const folded = ref(new Set<string>())
// Другую родословную можно открыть отдельно явным действием пользователя;
// это не делает её продолжением основной ветви.
const extraBranchRoots = ref(new Set<string>())
const unfoldedReach = computed(() => layout.value && branchReach(layout.value, new Set(), extraBranchRoots.value))
const currentReach = computed(() => layout.value && (folded.value.size
  ? branchReach(layout.value, folded.value, extraBranchRoots.value) : unfoldedReach.value))
const targetCanExpand = computed(() => !!target.value && currentReach.value?.expanded.has(target.value.personId))
const independentTarget = computed(() => !!target.value && extraBranchRoots.value.has(target.value.personId))
const open = computed(() => layout.value
  ? openedBranches(layout.value, revealed.value, folded.value, extraBranchRoots.value)
  : new Set<string>())
const foldedRoots = computed(() => [...folded.value].filter(id => !layout.value?.center.includes(id)))
function revealPerson(id: string) {
  const treeLayout = layout.value
  if (treeLayout) {
    if (!unfoldedReach.value?.visible.has(id)) {
      extraBranchRoots.value.add(id)
    }
    for (const root of foldsToReveal(treeLayout, folded.value, id, extraBranchRoots.value)) folded.value.delete(root)
  }
  revealed.value.add(id)
}
function foldSelected() {
  const id = target.value?.personId
  if (!owner.value || !selected.value || !id || layout.value?.center.includes(id)) return
  folded.value.add(id)
  clearGroup()
  choose(owner.value.personId)
}
function unfold(id: string) {
  revealPerson(id)
  choose(id)
}
// Слой просмотра пути добавляет только нужные ID, не раскрывает соседей
// и не меняет сохранённые folded/revealed. Без новых ID возвращаем исходный Set.
const comparisonOpen = computed<ReadonlySet<string>>(previous => {
  const base = open.value
  const endpoints = comparison.value ? [comparison.value.firstId, comparison.value.secondId] : []
  const ids = endpoints.filter((id): id is string => !!id && !base.has(id))
  if (!ids.length) return base
  const next = new Set([...base, ...ids])
  return previous && next.size === previous.size && [...next].every(id => previous.has(id)) ? previous : next
})
const hiddenPath = computed(() => kinshipPath.value?.nodes.some(node => !comparisonOpen.value.has(node.personId)) ?? false)
const displayOpen = computed<ReadonlySet<string>>(previous => {
  const base = comparisonOpen.value
  if (!revealKinship.value || !hiddenPath.value || !kinshipPath.value) return base
  const next = new Set([...base, ...kinshipPath.value.nodes.map(node => node.personId)])
  return previous && next.size === previous.size && [...next].every(id => previous.has(id)) ? previous : next
})
const visible = computed<ReturnType<typeof visibleFamily> | undefined>(previous =>
  layout.value && visibleFamily(layout.value, displayOpen.value, labelHeights.value, previous))
const fragment = computed(() => visible.value && reactive(dragScene(visible.value, positions)))
const nearby = computed(() => {
  const links = layout.value?.neighbors.get(target.value?.personId ?? '') ?? []
  const ids = new Set(links.filter(([id, , terminal]) => targetCanExpand.value ||
    (terminal && currentReach.value?.expanded.has(id) && open.value.has(id))).map(([id]) => id))
  return family.value?.cards.filter(c => ids.has(c.personId)) ?? []
})
const viewport = ref<HTMLElement>()
watch(() => !!profileId.value, async () => {
  const el = viewport.value
  if (!el) return
  const centerX = el.scrollLeft + el.clientWidth / 2
  const centerY = el.scrollTop + el.clientHeight / 2
  await nextTick()
  if (viewport.value === el) {
    el.scrollTo(centerX-el.clientWidth/2,centerY-el.clientHeight/2)
    readWindow()
  }
}, {flush:'sync'})
const scale = ref(1)
const sizes = ref(new Map<string, number>())
let frame = 0
let pendingZoom = 0
const pendingSizes = new Map<string, number>()
function queueZoom(delta: number, id?: string) {
  const center = new Set(layout.value?.center)
  const targets = [...(id === undefined ? group.value : [id])].filter(targetId => !center.has(targetId))
  if (id === undefined && !targets.length) pendingZoom += delta
  else {
    // Выбор и состав центра могут измениться до следующего кадра.
    for (const targetId of targets) pendingSizes.set(targetId, (pendingSizes.get(targetId) ?? 0) + delta)
  }
  if (!frame && (pendingZoom || pendingSizes.size)) frame = requestAnimationFrame(applyZoom)
}
function wheel(event: WheelEvent) {
  if (!event.deltaY) return
  event.preventDefault()
  const delta = wheelPixels(event.deltaY, event.deltaMode)
  if (!event.ctrlKey) return queueZoom(delta)
  const id = (event.target as Element).closest<HTMLElement>('article:not(.central) button')?.dataset.person
  if (id !== undefined) queueZoom(delta, id)
}
// Прокручиваем после штатного layout браузера, до показа кадра.
let pendingScroll: { left: number, top: number } | undefined
const canvasResize = new ResizeObserver(() => {
  if (pendingScroll) viewport.value?.scrollTo(pendingScroll)
  pendingScroll = undefined
})
const vCanvas = {
  mounted(el: HTMLElement) { canvasResize.observe(el) },
  unmounted() {
    canvasResize.disconnect()
    pendingScroll = undefined
  },
}
function applyZoom() {
  frame = 0
  const center = new Set(layout.value?.center)
  for (const [id, delta] of pendingSizes) {
    if (!center.has(id)) sizes.value.set(id, portraitScale(sizes.value.get(id) ?? 1, delta))
  }
  pendingSizes.clear()
  const next = treeScale(scale.value, pendingZoom)
  pendingZoom = 0
  const el = viewport.value
  const view = fragment.value
  if (!el || !view || next === scale.value) return
  // Все размеры читаем до обновления Vue. Центр сохраняем в координатах раскладки.
  const { scrollLeft, scrollTop, scrollWidth, clientWidth, clientHeight } = el
  const x = (scrollLeft + (clientWidth - scrollWidth) / 2) / scale.value
  const y = (scrollTop + clientHeight / 2) / scale.value
  const w = Math.max(clientWidth, Math.round(view.width * next + width.value % 2))
  const h = view.height * next
  const visibleHeight = Math.min(visible.value!.height * next, parseFloat(getComputedStyle(el).maxHeight))
  const left = Math.max(0, Math.min(w - clientWidth, x * next + (w - clientWidth) / 2))
  const top = Math.max(0, Math.min(h - visibleHeight, y * next - visibleHeight / 2))
  pendingScroll = { left, top }
  scroll.value = {
    x: (left - w / 2) / next, y: top / next + view.top,
    width: clientWidth / next, height: visibleHeight / next,
  }
  scale.value = next
}
onUnmounted(() => cancelAnimationFrame(frame))
const scroll = ref({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight })
function readWindow() {
  const el = viewport.value
  if (el && fragment.value) scroll.value = {
    x: (el.scrollLeft - el.scrollWidth / 2) / scale.value, y: el.scrollTop / scale.value + fragment.value.top,
    width: el.clientWidth / scale.value, height: el.clientHeight / scale.value,
  }
}
// Фильтруем при прокрутке и раскрытии, без полного обхода дерева на каждом кадре жеста.
const onScreen = computed(() => {
  if (!fragment.value) return
  const scene = toRaw(fragment.value)
  const view = inViewport(scene, scroll.value, target.value?.personId)
  // При смене раскладки кнопка с pointer capture должна остаться в DOM.
  const captured = drag && scene.points.get(drag.id)
  if (captured) view.people.add(captured)
  return reactive(view)
})

const group = ref(new Set<string>())
const picking = ref(false)
watch(() => layout.value?.center, center => {
  for (const id of center ?? []) {
    folded.value.delete(id)
    group.value.delete(id)
    pendingSizes.delete(id)
  }
  // positions и sizes — ручные настройки портретов; они понадобятся снова,
  // если этот супруг выйдет из центра. Общий pendingZoom сохраняется.
  if (frame && !pendingSizes.size && !pendingZoom) {
    cancelAnimationFrame(frame)
    frame = 0
  }
})
function activate(event: MouseEvent, id: string, central: boolean) {
  if (suppressClick && event.detail) return
  if (!event.ctrlKey && !picking.value) return comparison.value ? chooseComparison(id) : choose(id)
  if (!central && !layout.value?.center.includes(id) && !group.value.delete(id)) group.value.add(id)
}

const marquee = ref<HTMLElement>()
let sweep: { pointerId: number, start: Point, end: Point } | undefined
let sweepFrame = 0
function hideBox() {
  cancelAnimationFrame(sweepFrame)
  sweepFrame = 0
  sweep = undefined
  if (marquee.value) marquee.value.hidden = true
}
function clearGroup() {
  hideBox()
  group.value.clear()
  picking.value = false
}
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || !visibleTree.value || document.querySelector('dialog[open]')) return
  if (picking.value) clearGroup()
  else if (comparison.value) finishComparison()
  else if (revealKinship.value) revealKinship.value = false
  else clearGroup()
}
onMounted(() => window.addEventListener('keydown', escape))
onUnmounted(() => {
  window.removeEventListener('keydown', escape)
  hideBox()
})

// Рамка лежит на холсте в CSS-пикселях до пересчёта в координаты дерева.
function canvasPoint(event: PointerEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}
function startBox(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.button !== 0 || drag || sweep ||
      (event.target as Element).closest('article')) return
  const start = canvasPoint(event)
  sweep = { pointerId: event.pointerId, start, end: start }
  const canvas = event.currentTarget as HTMLElement
  canvas.setPointerCapture(event.pointerId)
}
function trackBox(event: PointerEvent) {
  if (!sweep || event.pointerId !== sweep.pointerId) return
  sweep.end = canvasPoint(event)
  if (!sweepFrame) sweepFrame = requestAnimationFrame(() => {
    sweepFrame = 0
    if (!sweep || !marquee.value) return
    const { left, top, width, height } = selectionBox(sweep.start, sweep.end)
    Object.assign(marquee.value.style, {
      left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px',
    })
    marquee.value.hidden = false
  })
}
function endBox(event: PointerEvent) {
  if (!sweep || event.pointerId !== sweep.pointerId) return
  if (event.type === 'pointerup' && fragment.value) {
    const canvas = event.currentTarget as HTMLElement
    const box = selectionBox(sweep.start, canvasPoint(event))
    const scene = toRaw(fragment.value)
    group.value = portraitsInside(scene.people, {
      left: (box.left - canvas.clientWidth / 2) / scale.value,
      top: box.top / scale.value + scene.top,
      width: box.width / scale.value, height: box.height / scale.value,
    })
  }
  hideBox()
}

// При движении проверяем границы только для изменившихся портретов и их связей.
function moveInView(origins: Map<string, Point>, delta: Point, held = false) {
  const scene = fragment.value
  if (!scene) return
  movePortraits(scene, origins, delta)
  const view = onScreen.value
  if (!view) return
  for (const id of origins.keys()) {
    const person = scene.points.get(id)
    if (!person) continue
    if (view.showsPerson(person)) view.people.add(person)
    // Не снимаем с экрана захваченную группу до pointerup.
    else if (!held) view.people.delete(person)
    for (const edge of scene.incident.get(id) ?? []) {
      if (view.showsPath(edge)) view.paths.add(edge)
      else view.paths.delete(edge)
    }
  }
}

const zero = { x: 0, y: 0 }
const returns = new Map<Map<string, Point>, { frame: number, delta: Point }>()
function returnPortraits(origins: Map<string, Point>, released: Point) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    moveInView(origins, zero)
    return
  }
  const start = performance.now()
  const motion = { frame: 0, delta: released }
  function tick() {
    const elapsed = performance.now() - start
    motion.delta = returnPosition(zero, released, elapsed)
    moveInView(origins, motion.delta)
    if (elapsed < returnDuration && origins.size) motion.frame = requestAnimationFrame(tick)
    else returns.delete(origins)
  }
  motion.frame = requestAnimationFrame(tick)
  returns.set(origins, motion)
}
onUnmounted(() => returns.forEach(({ frame }) => cancelAnimationFrame(frame)))

let drag: { id: string, pointerId: number, origins: Map<string, Point>, down: Point, last: Point, moved: boolean } | undefined
let dragFrame = 0
let suppressClick = false
function startDrag(event: PointerEvent, id: string) {
  if (!event.isPrimary || event.button !== 0 || drag) return
  if (!fragment.value) return
  suppressClick = false
  const down = { x: event.clientX, y: event.clientY }
  const origins = dragOrigins(toRaw(fragment.value), id, group.value)
  drag = { id, pointerId: event.pointerId, origins, down, last: down, moved: false }
  const button = event.currentTarget as HTMLElement
  button.setPointerCapture(event.pointerId)
}
function applyDrag(held = false) {
  dragFrame = 0
  if (!drag || !fragment.value || !drag.origins.size || !drag.moved) return
  const delta = dragPosition(zero, drag.down, drag.last, scale.value)
  moveInView(drag.origins, delta, held)
  return delta
}
function trackDrag(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) return
  drag.last = { x: event.clientX, y: event.clientY }
  if (!drag.moved && Math.hypot(event.clientX - drag.down.x, event.clientY - drag.down.y) >= 4) {
    drag.moved = true
    for (const returning of returns.keys()) {
      for (const id of drag.origins.keys()) returning.delete(id)
    }
  }
  if (event.type === 'pointermove' && drag.moved && drag.origins.size && !dragFrame) dragFrame = requestAnimationFrame(() => applyDrag(true))
}
function endDrag(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) return
  if (event.type === 'pointerup') trackDrag(event)
  cancelAnimationFrame(dragFrame)
  dragFrame = 0
  if (event.type === 'pointerup') {
    if (frame && drag.moved && drag.origins.size) {
      cancelAnimationFrame(frame)
      applyZoom()
    }
    const delta = applyDrag()
    const scene = fragment.value
    const { origins } = drag
    if (delta && scene && overlapsNeighbor(toRaw(scene), origins, toRaw(sizes.value))) {
      returnPortraits(origins, delta)
    } else if (delta && scene) {
      const bounds = { width: scene.width, top: scene.top, height: scene.height }
      for (const id of origins.keys()) {
        const person = scene.points.get(id)
        if (!person || person.central) continue
        positions.set(id, { x: person.x, y: person.y })
        includePortrait(bounds, person)
      }
      const el = viewport.value
      if (el && (bounds.width > scene.width || bounds.top < scene.top)) {
        // Компенсируем сдвиг начала координат при расширении холста.
        const extra = Math.round(bounds.width * scale.value + width.value % 2) - el.scrollWidth
        if (extra > 0 || bounds.top < scene.top) pendingScroll = {
          left: el.scrollLeft + Math.max(0, extra) / 2,
          top: el.scrollTop + (scene.top - bounds.top) * scale.value,
        }
      }
      Object.assign(scene, bounds)
    }
  } else if (fragment.value && drag.moved) {
    moveInView(drag.origins, zero)
  }
  suppressClick = drag.moved
  drag = undefined
}
onUnmounted(() => cancelAnimationFrame(dragFrame))
async function focusPerson(id: string, focus = true) {
  await nextTick()
  const el = viewport.value
  const p = fragment.value?.points.get(id)
  if (!el || !p) return
  el.scrollTo(el.scrollWidth / 2 + (p.central ? 0 : p.x * scale.value) - el.clientWidth / 2, (p.y - fragment.value!.top) * scale.value - el.clientHeight / 2)
  readWindow()
  await nextTick()
  if (focus) {
    const button = el.querySelector<HTMLButtonElement>('button[aria-pressed=true]')
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }
}
watch(fragment, scene => {
  // При смене ширины меняются базовые позиции. Ручные уже учтены в dragScene.
  // Переносим только общее смещение, сохраняя время начала возврата.
  if (scene) {
    const restore = (origins: Map<string, Point>, delta: Point) => {
      for (const id of origins.keys()) {
        const p = scene.points.get(id)
        if (!p || p.central) origins.delete(id)
        else origins.set(id, { x: p.x, y: p.y })
      }
      movePortraits(scene, origins, delta)
    }
    for (const [origins, motion] of returns) {
      restore(origins, motion.delta)
      if (!origins.size) {
        cancelAnimationFrame(motion.frame)
        returns.delete(origins)
      }
    }
    if (drag && drag.origins.has(drag.id) && scene.points.get(drag.id)?.central) {
      // Захваченный подвижный портрет стал закреплённым. Новая сцена
      // уже содержит сохранённые координаты остальных членов группы.
      cancelAnimationFrame(dragFrame)
      dragFrame = 0
      suppressClick = drag.moved
      drag = undefined
    } else if (drag) restore(drag.origins, drag.moved ? dragPosition(zero, drag.down, drag.last, scale.value) : zero)
  }
  if (target.value) void focusPerson(target.value.personId, false)
})
function openPrimaryContext(personId: string) {
  if (layout.value && !currentReach.value?.expanded.has(personId)) extraBranchRoots.value.add(personId)
}
function expand() {
  if (!targetCanExpand.value) return
  for (const card of nearby.value) revealPerson(card.personId)
  void focusPerson(target.value!.personId)
}
// Сервер определяет родство и достоверность. Отдельный запрос выбранной карточки
// не меняет подписи и раскладку относительно владельца.
type RelativeRole = components['schemas']['RelativeRole']
function useRelativeRoles(personId: () => string | undefined) {
  const roles = ref<RelativeRole[]>([])
  const failed = ref(false)
  watch([family, personId, () => props.suspended, () => family.value?.links.length, () => family.value?.cards], async ([tree, id, hidden], _, cleanup) => {
    roles.value = []
    failed.value = false
    if (hidden || !tree || !id) return
    const controller = new AbortController()
    const { signal } = controller
    cleanup(() => controller.abort())
    try {
      const query = new URLSearchParams({ treeId: tree.treeId, personId: id })
      const response = await fetch('/api/tree/relatives?' + query, { signal, headers: { 'X-Rodnik': '1' } })
      if (signal.aborted) return
      if (response.status === 401) return changeSession()
      if (response.status === 403) {
        failed.value = true
        return verifyAccess()
      }
      if (!response.ok) throw new Error()
      const result: RelativeRole[] = await response.json()
      if (!signal.aborted) roles.value = result
    } catch {
      if (!signal.aborted) failed.value = true
    }
  }, { flush: 'sync' })
  return { roles, failed }
}
const ownerRelations = useRelativeRoles(() => family.value?.personId)
const selectedRelations = useRelativeRoles(() =>
  target.value?.personId === family.value?.personId ? undefined : target.value?.personId)
const selectedRoles = computed(() =>
  (target.value?.personId === family.value?.personId ? ownerRelations : selectedRelations).roles.value)
const selectedRolesFailed = computed(() =>
  (target.value?.personId === family.value?.personId ? ownerRelations : selectedRelations).failed.value)
const relations = computed(() => {
  const tree = family.value
  const roles = new Map<string, string>()
  if (!tree) return roles
  // При альтернативных путях основная/дополнительная прямая запись
  // предпочтительнее для подписи портрета; панель показывает все роли.
  const inferred = new Set(['grandparent', 'grandmother', 'grandfather', 'grandchild',
    'granddaughter', 'grandson', 'sibling', 'sister', 'brother'])
  for (const role of ownerRelations.roles.value) {
    const current = roles.get(role.personId)
    if (!current || (inferred.has(current) && !inferred.has(role.role))) roles.set(role.personId, role.role)
  }
  for (const { firstId, secondId, active } of tree.marriages) {
    if (!active) continue
    if (firstId === tree.personId && !roles.has(secondId)) roles.set(secondId, 'spouse')
    if (secondId === tree.personId && !roles.has(firstId)) roles.set(firstId, 'spouse')
  }
  roles.set(tree.personId, 'ownCard')
  return roles
})
const cardsByPerson = computed(() => new Map(family.value?.cards.map(c => [c.personId, c])))
const hasParent = computed(() => family.value?.links.some(l => l.childId === family.value?.personId))
const hasUnconfirmed = computed(() => family.value?.links.some(l => l.certainty === 'unconfirmed'))
const hasAdditionalBiological = computed(() => family.value?.links.some(l => l.role === 'additionalBiological'))
function relation(id: string) {
  return t(relations.value.get(id) ?? 'personCard')
}
function portraitName(card: components['schemas']['FamilyCard']) {
  return card.name || (relations.value.has(card.personId) ? relation(card.personId) : t('unknownName'))
}
function chooseRole(id: string) {
  revealPerson(id)
  choose(id)
}
const segmenter = new Intl.Segmenter('ru')
function initial(name: string) {
  return segmenter.segment(name.trim())[Symbol.iterator]().next().value?.segment
}
const marriageNotice = ref('')
const startUnknown = ref(false)
const divorceCandidate = ref<string>()
const selectedMarriageId = ref<string>()
type Marriage = components['schemas']['Marriage']
type NewMarriage = operations['createMarriage']['requestBody']['content']['application/json']
type EndMarriage = operations['divorceMarriage']['requestBody']['content']['application/json']
const selectedMarriages = computed(() => family.value?.marriages.filter(m =>
  m.firstId === target.value?.personId || m.secondId === target.value?.personId) ?? [])
const divorceView = computed(() => family.value && target.value
  ? divorcePresentation(family.value, target.value.personId, selectedMarriageId.value)
  : { markers: new Map<string, Marriage>(), historical: undefined })
function selectMarriage(marriage: Marriage) {
  selectedMarriageId.value = selectedMarriageId.value === marriage.id ? undefined : marriage.id
  const other = target.value && marriageCounterpart(marriage, target.value.personId)
  if (other && selectedMarriageId.value && !divorceView.value.historical && targetCanExpand.value) {
    revealPerson(other)
    void focusPerson(other, false)
  }
}
function historicalPartner(marriage: Marriage) {
  return target.value ? marriageCounterpart(marriage, target.value.personId) ?? '' : ''
}

type Relative = operations['addRelative']['requestBody']['content']['application/json']

type Link = operations['linkRelatives']['requestBody']['content']['application/json']
const pair = computed(() => {
  const first = anchor.value
  const second = target.value
  if (!first || !second || first.personId === second.personId || form.value.role === 'spouse') return
  return form.value.role === 'parent' ? { parent: second, child: first } : { parent: first, child: second }
})

function beginLink() {
  if (additionLocked.value) return
  if (comparison.value) finishComparison()
  opening++
  clearGroup()
  anchorId.value = target.value?.personId
  form.value.error = ''
  marriageNotice.value = ''
  divorceCandidate.value = undefined
}

function cancelLink() {
  const first = anchor.value
  if (first) choose(first.personId)
  anchorId.value = undefined
}

const marriagePair = computed(() => {
  const first = anchor.value, second = target.value
  if (form.value.role === 'spouse' && first && second && first.personId !== second.personId) return { first, second }
})
function personName(id: string) {
  return cardsByPerson.value.get(id)?.name || t('unknownName')
}
function marriageName(marriage: Marriage) {
  return personName(marriage.firstId) + ' · ' + personName(marriage.secondId)
}
type MarriageWrite = { marriageId?: string, focus: string, state: 'saving' | 'unknown' | 'checking', error?: string }
const marriages = reactive(new Map<string, MarriageWrite>())
const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort())
const currentPairKey = computed(() => {
  const pair = marriagePair.value
  return pair && pairKey(pair.first.personId, pair.second.personId)
})
const marriageSaving = computed(() => !!currentPairKey.value && marriages.has(currentPairKey.value))

function saveMarriage() {
  if (!marriagePair.value || !family.value || marriageSaving.value) return
  const { first, second } = marriagePair.value
  const input: NewMarriage = { treeId: family.value.treeId, firstId: first.personId, secondId: second.personId }
  return mutateMarriage(pairKey(first.personId, second.personId), input, first.personId)
}
function endMarriage(marriage: Marriage) {
  if (!family.value || !marriage.active || divorceCandidate.value !== marriage.id || marriages.has(marriage.id)) return
  const input: EndMarriage = { treeId: family.value.treeId, active: false }
  return mutateMarriage(marriage.id, input, target.value!.personId, marriage.id)
}
function showMarriage(saved: Marriage, focus: string) {
  revealed.value.add(saved.firstId)
  revealed.value.add(saved.secondId)
  anchorId.value = undefined
  choose(focus)
  if (!saved.active) selectedMarriageId.value = saved.id
  marriageNotice.value = t(saved.active ? 'marriageSaved' : 'marriageEndedNotice')
}

async function mutateMarriage(key: string, input: NewMarriage | EndMarriage, focus: string, marriageId?: string) {
  const tree = family.value
  if (!tree) return
  const source = opening
  form.value.error = ''
  marriages.set(key, { marriageId, focus, state: 'saving' })
  marriageNotice.value = ''
  try {
    const path = '/api/tree/marriages' + (marriageId ? '/' + encodeURIComponent(marriageId) : '')
    const response = await fetch(path, {
      method: marriageId ? 'PATCH' : 'POST', headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (lifetime.signal.aborted) return
    if (response.status === 401) return changeSession()
    if (response.status === 400 || response.status === 403) {
      if (source === opening) form.value.error = t(response.status === 400 ? 'invalidMarriage' : 'treeDenied')
      if (response.status === 403) void verifyAccess()
      marriages.delete(key)
      return
    }
    if (!response.ok) throw new Error()
    const saved: Marriage = await response.json()
    mergeFamily(tree, { marriages: [saved] })
    marriages.delete(key)
    if (source === opening && !draft.value) showMarriage(saved, focus)
  } catch {
    marriages.get(key)!.state = 'unknown'
  }
}

async function checkMarriage(key: string, write: MarriageWrite) {
  if (write.state !== 'unknown') return
  const source = opening
  write.state = 'checking'
  write.error = ''
  try {
    const tree = await readFamily(family.value, changeSession, lifetime.signal, false)
    if (!tree || !family.value) return
    mergeFamily(family.value, tree)
    const saved = tree.marriages.find(m => write.marriageId ? m.id === write.marriageId
      : m.active && pairKey(m.firstId, m.secondId) === key)
    if (write.marriageId && !saved) throw new Error()
    marriages.delete(key)
    if (source === opening && !draft.value && saved && saved.active === !write.marriageId &&
        (write.marriageId ? target.value?.personId === write.focus : currentPairKey.value === key)) {
      showMarriage(saved, write.focus)
    }
  } catch {
    write.state = 'unknown'
    write.error = t('treeUnavailable')
  }
}
function saveLink() {
  if (additionLocked.value) return
  if (form.value.role === 'spouse') return saveMarriage()
  if (!pair.value || !family.value) return
  const input: Link = {
    treeId: family.value.treeId,
    parentId: pair.value.parent.personId,
    childId: pair.value.child.personId,
    certainty: form.value.certainty,
    role: form.value.parentRole,
  }
  return submit(input, '/api/tree/links')
}

function save() {
  if (form.value.role === 'spouse' || additionLocked.value) return
  const id = target.value?.personId
  if (!id || !family.value) return submit({ name: form.value.name }, '/api/tree')
  const input: Relative = { treeId: family.value.treeId, name: form.value.name, variants: form.value.variants.split('\n').filter(v => v.trim()) }
  if (form.value.role === 'parent') input.childId = id
  if (form.value.role === 'child') input.parentId = id
  if (form.value.role !== 'separate') {
    input.certainty = form.value.certainty
    input.role = form.value.parentRole
  }
  if (form.value.gender) input.gender = form.value.gender
  return submit(input, '/api/tree/cards')
}

async function submit(input: Start | Relative | Link, path: '/api/tree' | '/api/tree/cards' | '/api/tree/links') {
  const edit = form.value
  if (edit.pending || edit.before) return
  const tree = family.value
  const source = opening
  const id = anchor.value?.personId ?? target.value?.personId
  // mergeFamily заменяет массив карточек целиком. До сбоя достаточно ссылки на снимок.
  const before = tree?.cards
  edit.pending = true
  edit.error = ''
  divorceCandidate.value = undefined
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (lifetime.signal.aborted) return
    if (response.status === 401) return changeSession()
    if (response.status === 403) {
      edit.error = t('treeDenied')
      return verifyAccess()
    }
    if (response.status === 409) {
      edit.retryLink = undefined
      const conflict = await response.json().catch(() => null)
      edit.error = t(conflict?.code === 'additional_parent_limit' ? 'additionalParentLimit' : 'linkFactsConflict')
      return
    }
    if (!response.ok) {
      edit.error = t(response.status === 400 ? (path === '/api/tree/links' ? 'invalidLink' : 'invalidName') : 'treeWriteFailed')
      return
    }
    if (path === '/api/tree') {
      startUnknown.value = false
      await openTree()
      return
    }
    if (!tree || !id) return
    const { card, link }: Partial<components['schemas']['RelativeAdded']> =
      path === '/api/tree/cards' ? await response.json() : { link: await response.json() }
    mergeFamily(tree, { cards: card && [card], links: link && [link] })
    if (link?.role === 'primary') openPrimaryContext(id)
    if (card) revealed.value.add(card.personId)
    if (link) {
      revealed.value.add(link.parentId)
      revealed.value.add(link.childId)
    }
    if (card || (!edit.name && !edit.variants)) Object.assign(edit, emptyForm())
    edit.retryLink = undefined
    if (source !== opening || draft.value || (!card && !anchor.value)) return
    newCard.value = card?.id
    anchorId.value = undefined
    selected.value = undefined
  } catch {
    if (path === '/api/tree/cards') edit.before = new Set(before?.map(card => card.id))
    else if (path === '/api/tree/links') edit.retryLink = input as Link
    else {
      startUnknown.value = true
      edit.error = t('startUnknown')
    }
  } finally {
    edit.pending = false
  }
}

async function checkAddition() {
  const edit = form.value
  const id = target.value?.personId
  const before = edit.before
  if (!before || edit.pending || !id) return
  edit.pending = true
  edit.error = ''
  try {
    const tree = await readFamily(family.value, changeSession, lifetime.signal, false)
    if (!tree || !family.value) return
    mergeFamily(family.value, tree)
    // У потерянного POST нет ID. Одно имя не отличает новую запись от тёзки.
    const candidates = tree.cards.filter(card => !before.has(card.id) &&
      (edit.role === 'separate' || tree.links.some(link =>
        edit.role === 'parent' ? link.parentId === card.personId && link.childId === id
                               : link.childId === card.personId && link.parentId === id)))
    if (candidates.length) {
      edit.ambiguous = true
      if (form.value === edit) selected.value = id
      for (const card of candidates) revealed.value.add(card.personId)
    } else edit.before = undefined
  } catch {
    edit.error = t('treeUnavailable')
  } finally {
    edit.pending = false
  }
}

let openingTree: AbortController | undefined
function verifyAccess() {
  if (lifetime.signal.aborted || access.value === 'checking' || props.suspended) return
  return openTree(true)
}

async function openTree(checkAccess = false) {
  openingTree?.abort()
  const controller = openingTree = new AbortController()
  reading.value = true
  readError.value = ''
  if (checkAccess) access.value = 'checking'
  try {
    const tree = await readFamily(family.value, changeSession, controller.signal, checkAccess)
    if (tree === undefined || controller.signal.aborted) return
    if (family.value && tree) mergeFamily(family.value, tree)
    else family.value = tree
    access.value = 'open'
  } catch {
    if (controller.signal.aborted) return
    if (checkAccess) access.value = 'unknown'
    else readError.value = t('treeUnavailable')
  } finally {
    if (!controller.signal.aborted) reading.value = false
  }
}
onBeforeUnmount(() => openingTree?.abort())
let hiddenScroll: ScrollToOptions | undefined
watch(visibleTree, async shown => {
  if (!shown && viewport.value) hiddenScroll = { left: viewport.value.scrollLeft, top: viewport.value.scrollTop }
  if (shown && hiddenScroll) {
    await nextTick()
    viewport.value?.scrollTo(hiddenScroll)
    hiddenScroll = undefined
    readWindow()
  }
}, { flush: 'sync' })
watch(() => props.suspended, (hidden, previous) => {
  opening++
  if (hidden) {
    access.value = 'checking'
    openingTree?.abort()
  } else void openTree(previous === true)
}, { immediate: true })
</script>

<template>
  <div v-if="!suspended && access !== 'open'" role="alert">
    {{ t(access === 'checking' ? 'checkingAccess' : 'accessUnknown') }}
    <button v-if="access === 'unknown'" @click="verifyAccess()">{{ t('retry') }}</button>
  </div>
  <template v-else-if="visibleTree">
  <RelativeSearch v-if="family" :key="family.treeId" :tree="family"
                  @choose="chooseResult" @expired="changeSession()" @denied="verifyAccess()" />
  <section v-if="layout && visible && fragment && onScreen && owner" class="family-tree" :class="{'with-profile': !!profileId}" ref="viewport" @scroll="readWindow" @wheel="wheel" :aria-label="t('familyTree')"
           :style="{ height: visible.height * scale + 'px', '--glow': glow / 100, '--cut': overlap / 2 + '%' }">
    <div v-canvas class="canvas" @pointerdown="startBox" @pointermove="trackBox"
         @pointerup="endBox" @pointercancel="endBox" @lostpointercapture="endBox"
         :style="{ height: fragment.height * scale + 'px', width: fragment.width * scale + width % 2 + 'px' }">
      <svg v-if="onScreen.paths.size" aria-hidden="true" :style="{ top: -fragment.top * scale + 'px' }">
        <g :transform="'scale(' + scale + ')'">
          <KinshipCurve v-for="path in onScreen.paths" :key="path.childId + ':' + path.parentId" :path="path" :highlighted="highlightedParents.has(path.parentId + ':' + path.childId)" />
        </g>
      </svg>
      <div class="portraits" :style="{ transform: 'scale(' + scale + ')' }">
        <TreePortrait v-for="person in onScreen.people" :point="person" :top="fragment.top" :key="person.card.personId"
                 :class="{ central: person.central, paired: person.central && layout.pair }"
                 :style="{ '--d': person.diameter * (person.central ? 1 : sizes.get(person.card.personId) ?? 1) + 'px', '--label-width': person.labelWidth + 'px' }"
                 :aria-label="relation(person.card.personId)">
          <button :data-person="person.card.personId" :aria-label="portraitName(person.card)" :aria-pressed="selected === person.card.personId"
                  @pointerdown="startDrag($event, person.card.personId)" @pointermove="trackDrag"
                  @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag"
                  :class="{ 'in-group': !person.central && group.has(person.card.personId) }"
                  :data-kinship-end="comparison?.firstId === person.card.personId ? 'first' : comparison?.secondId === person.card.personId ? 'second' : undefined"
                  :data-kinship-marriages="marriageEndpoints.get(person.card.personId)?.join(' ')"
                  :aria-description="!person.central && group.has(person.card.personId) ? t('inGroup') : undefined"
                  @click="activate($event, person.card.personId, person.central)">
            <PortraitThumbnail :url="website ? person.card.portrait?.thumbnailUrl : undefined"
              :identity="family!.treeId+':'+family!.personId+':'+person.card.id+':'+person.card.revision"
              @unavailable="refreshTreePortrait(person.card)">
              <span aria-hidden="true">{{ initial(person.card.name) || '?' }}</span>
            </PortraitThumbnail>
          </button>
          <small v-if="divorceView.markers.has(person.card.personId)" class="divorce-marker"
                 :data-divorce-marriage-id="divorceView.markers.get(person.card.personId)!.id"
                 :aria-label="t('divorcePair', { pair: marriageName(divorceView.markers.get(person.card.personId)!) })"
                 :title="marriageName(divorceView.markers.get(person.card.personId)!)"
                 :data-kinship-path="highlightedMarriages.has(divorceView.markers.get(person.card.personId)!.id) ? 'true' : undefined" >{{ t('divorcedMarker') }}</small>
          <h2 v-measure :data-person="person.card.personId">{{ portraitName(person.card) }}</h2>
        </TreePortrait>
      </div>
      <div ref="marquee" class="marquee" hidden aria-hidden="true"></div>
    </div>
  </section>
  <p v-if="hasUnconfirmed" class="link-legend"><span aria-hidden="true"></span>{{ t('unconfirmedRelation') }}</p>
  <p v-if="hasAdditionalBiological" class="link-legend biological-legend"><span aria-hidden="true"></span>{{ t('additionalBiologicalLink') }}</p>
  <nav v-if="owner" :aria-label="t('closeFamily')">
    <button :aria-label="t('zoomOut')" @click="queueZoom(200)">−</button>
    <button :aria-label="t('zoomIn')" @click="queueZoom(-200)">+</button>
    <button class="pick" @click="picking ? clearGroup() : picking = true">{{ t(picking ? 'finishGroup' : 'selectGroup') }}</button>
    <button v-if="hasParent || selected" @click="choose(owner.personId)">{{ t('centerTree') }}</button>
    <button v-if="targetCanExpand && nearby.some(c => !open.has(c.personId))" @click="expand">{{ t('openBranch') }}</button>
    <button v-if="selected && !anchor && !layout?.center.includes(selected)" @click="foldSelected">{{ t('foldBranch') }}</button>
    <button v-for="id in foldedRoots" :key="'folded:' + id" @click="unfold(id)">{{ t('unfoldBranch', { name: personName(id) }) }}</button>
    <template v-if="selected">
      <button v-for="card in nearby.filter(c => open.has(c.personId))" :key="card.personId"
              :aria-label="t('goToPerson', { name: portraitName(card) })"
              @click="choose(card.personId)">{{ portraitName(card) }}</button>
    </template>
  </nav>
  <p v-if="target && selected && !anchor && !targetCanExpand" class="branch-context">{{ t('terminalBranchContext') }}</p>
  <p v-else-if="target && selected && !anchor && independentTarget" class="branch-context">{{ t('independentBranchContext') }}</p>
  <button v-if="target && !anchor && !comparison" type="button" @click="openProfile(target.id)">{{ t('openProfile') }}</button>
  <button v-if="owner && !anchor && !comparison" type="button" @click="beginComparison">{{ t('kinshipCompare') }}</button>
  <section v-if="comparison" class="kinship-comparison" :aria-label="t('kinshipPairTitle')">
    <strong>{{ t('kinshipPairTitle') }}</strong>
    <p>{{ t(compareEnd === 'firstId' ? 'kinshipChooseFirst' : 'kinshipChooseSecond') }}</p>
    <div>
      <button type="button" :aria-pressed="compareEnd === 'firstId'" @click="compareEnd = 'firstId'">
        {{ t('kinshipFirst') }}: {{ comparison.firstId ? personName(comparison.firstId) : t('kinshipNotSelected') }}
      </button>
      <button type="button" :aria-pressed="compareEnd === 'secondId'" @click="compareEnd = 'secondId'">
        {{ t('kinshipSecond') }}: {{ comparison.secondId ? personName(comparison.secondId) : t('kinshipNotSelected') }}
      </button>
      <button type="button" :disabled="!kinshipPair" @click="swapComparison">{{ t('kinshipSwap') }}</button>
      <button type="button" @click="resetComparison">{{ t('kinshipResetPair') }}</button>
      <button type="button" @click="finishComparison()">{{ t('kinshipFinish') }}</button>
    </div>
  </section>
  <section v-if="kinshipPair && !anchor && kinship.kind !== 'idle'" class="kinship-explanation" :aria-label="t('kinshipExplanation')" aria-live="polite">
    <strong>{{ t('kinshipExplanation') }}</strong>
    <p v-if="kinship.kind === 'waiting'">{{ t('kinshipWaiting') }}</p>
    <p v-else-if="kinship.kind === 'error'">
      {{ t('kinshipFailed') }} <button type="button" @click="retryKinship">{{ t('retry') }}</button>
    </p>
    <template v-else-if="kinship.kind === 'ready'">
      <p v-if="kinship.path.kind === 'unknown'">{{ t('kinshipUnknown') }}</p>
      <template v-else>
        <p v-if="kinship.path.roleCode && kinship.path.roleCode !== 'chain'">
          {{ kinship.path.nodes.at(-1)?.name || t('unknownName') }} · {{ t(kinship.path.roleCode) }}
        </p>
        <ol>
          <li v-for="(step, index) in kinship.path.steps" :key="index" :data-marriage-id="step.marriageId"
              :data-kinship-path="step.type === 'marriage' ? 'true' : undefined">
            {{ kinship.path.nodes[index]?.name || t('unknownName') }} →
            {{ t(step.roleCode) }} →
            {{ kinship.path.nodes[index + 1]?.name || t('unknownName') }}
            <small v-if="step.certainty === 'unconfirmed'"> · {{ t('unconfirmedRelation') }}</small>
          </li>
        </ol>
        <button v-if="hiddenPath" type="button" @click="revealKinship = !revealKinship">
          {{ t(revealKinship ? 'kinshipRestoreBranches' : 'kinshipShowPath') }}
        </button>
      </template>
    </template>
  </section>
  <aside v-if="target && selected && !anchor && (selectedRoles.length || selectedRolesFailed)" class="relative-roles" :aria-label="t('relativeRoles')">
    <strong>{{ t('relativeRolesFor', { name: target.name || t('unknownName') }) }}</strong>
    <p v-if="selectedRolesFailed">{{ t('relationsUnavailable') }}</p>
    <ul v-else-if="selectedRoles.length">
      <li v-for="item in selectedRoles" :key="item.personId + ':' + item.role">
        <button v-if="cardsByPerson.has(item.personId) && targetCanExpand" @click="chooseRole(item.personId)">
          {{ cardsByPerson.get(item.personId)?.name || t('unknownName') }} · {{ t(item.role) }}
          <small v-if="item.certainty === 'unconfirmed'">{{ t('unconfirmedRelation') }}</small>
        </button>
        <div v-else-if="cardsByPerson.has(item.personId)" class="role-fact">
          {{ cardsByPerson.get(item.personId)?.name || t('unknownName') }} · {{ t(item.role) }}
          <small v-if="item.certainty === 'unconfirmed'">{{ t('unconfirmedRelation') }}</small>
        </div>
      </li>
    </ul>
  </aside>
  <aside v-if="target && selected && !anchor && selectedMarriages.length" class="marriage-history" :aria-label="t('marriageHistory')">
    <details :key="target.personId">
      <summary>{{ t('marriageHistory') }} ({{ selectedMarriages.length }})</summary>
      <ul>
        <li v-for="marriage in selectedMarriages" :key="marriage.id" :data-marriage-id="marriage.id">
          <strong>{{ marriageName(marriage) }}</strong>
          <span>{{ t(marriage.active ? 'marriageActive' : 'marriageEnded') }}</span>
          <button type="button" :aria-pressed="selectedMarriageId === marriage.id"
                  @click="selectMarriage(marriage)">{{ t('showMarriage') }}</button>
          <div v-if="divorceView.historical?.id === marriage.id" class="historical-marriage">
            <div class="historical-avatar" :aria-label="personName(historicalPartner(marriage))">
              {{ initial(personName(historicalPartner(marriage))) || '?' }}
              <small class="divorce-marker" :data-divorce-marriage-id="marriage.id"
                     :aria-label="t('divorcePair', { pair: marriageName(marriage) })">{{ t('divorcedMarker') }}</small>
            </div>
            <small>{{ t('historicalMarriage') }}</small>
          </div>
          <template v-if="marriage.active">
            <template v-if="divorceCandidate === marriage.id">
              <p>{{ t('confirmMarriageEnd') }}</p>
              <button type="button" :disabled="marriages.has(marriage.id)" @click="endMarriage(marriage)">{{ t('confirmDivorce') }}</button>
              <button type="button" :disabled="marriages.get(marriage.id)?.state === 'saving'" @click="divorceCandidate = undefined">{{ t('cancel') }}</button>
            </template>
            <button v-else type="button" :disabled="marriages.has(marriage.id)" @click="divorceCandidate = marriage.id">{{ t('endMarriage') }}</button>
          </template>
        </li>
      </ul>
    </details>
  </aside>
  <p v-if="marriageNotice" role="status">{{ marriageNotice }}</p>
  <form v-if="anchor && family" @submit.prevent="saveLink">
    <template v-if="marriagePair">
      <strong>{{ marriagePair.first.name || t('unknownName') }}</strong>
      <strong>{{ marriagePair.second.name || t('unknownName') }}</strong>
      <button :disabled="marriageSaving">{{ t('saveMarriage') }}</button>
    </template>
    <template v-else-if="pair">
      <strong>{{ t(form.parentRole === 'additionalBiological' ? 'biologicalParent' : 'parent') }} · {{ pair.parent.name || t('unknownName') }}</strong>
      <strong>{{ t(form.parentRole === 'additionalBiological' ? 'biologicalChild' : 'child') }} · {{ pair.child.name || t('unknownName') }}</strong>
      <label for="parent-role-link">{{ t('parentRole') }}</label>
      <select id="parent-role-link" v-model="form.parentRole" :disabled="additionLocked">
        <option value="primary">{{ t('primaryParentRole') }}</option>
        <option value="additionalBiological">{{ t('additionalBiologicalRole') }}</option>
      </select>
      <label class="relation-option">
        <input type="checkbox" :checked="form.certainty === 'unconfirmed'" :disabled="additionLocked"
               @change="form.certainty = ($event.target as HTMLInputElement).checked ? 'unconfirmed' : 'confirmed'">
        {{ t('unconfirmedRelation') }}
      </label>
      <button :disabled="additionLocked">{{ t('saveLink') }}</button>
    </template>
    <template v-else>
      <strong>{{ anchor.name || t('unknownName') }}</strong>
      {{ t(form.role === 'spouse' ? 'chooseSpouse' : form.role === 'parent' ? 'chooseParent' : 'chooseChild') }}
    </template>
    <button type="button" :disabled="form.pending || marriageSaving" @click="cancelLink">{{ t('cancel') }}</button>
  </form>
  <form v-else-if="family === null || (target && (selected || !hasParent))" @submit.prevent="save">
    <template v-if="target">
      <strong v-if="selected">{{ target.name || t('unknownName') }}</strong>
      <button v-if="selected && !profileId" type="button" @click="openProfile(target.id, true)">{{ t('editName') }}</button>
      <select v-model="form.role" :aria-label="t('newRelation')" :disabled="additionLocked">
        <option value="parent">{{ t('parent') }}</option>
        <option value="child">{{ t('child') }}</option>
        <option value="spouse">{{ t('spouse') }}</option>
        <option value="separate">{{ t('separate') }}</option>
      </select>
      <template v-if="form.role === 'parent' || form.role === 'child'">
        <label for="parent-role-new">{{ t('parentRole') }}</label>
        <select id="parent-role-new" v-model="form.parentRole" :disabled="additionLocked">
          <option value="primary">{{ t('primaryParentRole') }}</option>
          <option value="additionalBiological">{{ t('additionalBiologicalRole') }}</option>
        </select>
        <small v-if="form.parentRole === 'additionalBiological'">{{ t('additionalBiologicalHint') }}</small>
      </template>
      <label v-if="form.role === 'parent' || form.role === 'child'" class="relation-option">
        <input type="checkbox" :checked="form.certainty === 'unconfirmed'" :disabled="additionLocked"
               @change="form.certainty = ($event.target as HTMLInputElement).checked ? 'unconfirmed' : 'confirmed'">
        {{ t('unconfirmedRelation') }}
      </label>
      <button v-if="form.role !== 'separate'" type="button" :disabled="additionLocked" @click="beginLink">
        {{ t('chooseExisting') }}
      </button>
      <p v-if="form.role === 'spouse'">{{ t('chooseExistingSpouse') }}</p>
    </template>
    <template v-if="!target || form.role !== 'spouse'">
      <label for="name">{{ t(!target ? 'yourName' : form.role === 'parent' ? 'parentName' : 'relativeName') }}</label>
      <input id="name" :key="target?.id" v-model="form.name" :readonly="startUnknown" :autocomplete="target ? 'off' : 'name'"
             :required="!target || form.role === 'separate'" :disabled="additionLocked"
             :placeholder="target && form.role !== 'separate' ? t('optionalName') : ''">
      <label v-if="target" for="relative-gender">{{ t('personGender') }}</label>
      <select v-if="target" id="relative-gender" v-model="form.gender" :disabled="additionLocked">
        <option value="">{{ t('genderUnknown') }}</option>
        <option value="female">{{ t('female') }}</option>
        <option value="male">{{ t('male') }}</option>
      </select>
      <details v-if="target" :key="selected">
        <summary>{{ t('variants') }}</summary>
        <label for="variants">{{ t('onePerLine') }}</label>
        <textarea id="variants" v-model="form.variants" :disabled="additionLocked" />
      </details>
      <button :disabled="additionLocked || ((!target || form.role === 'separate') && !form.name.trim())">
        {{ t(!target ? 'startTree' : form.role === 'parent' ? 'addParent' : form.role === 'child' ? 'addChild' : 'addPerson') }}
      </button>
    </template>
  </form>
  <button v-else-if="owner" @click="choose(owner.personId)">{{ t('addPerson') }}</button>
  <InviteRelative v-if="family && invitationCard && !anchor && !profileId" :key="invitationCard.id"
    :tree-id="family.treeId" :card-id="invitationCard.id" :card-name="invitationCard.name || t('unknownName')"
    :invitations="invitations" :session="lifetime.signal" :verify-access="verifyAccess" :session-ended="changeSession" />
  <div v-if="readError" role="alert">
    {{ readError }}
    <button :disabled="reading" @click="openTree()">{{ t('retry') }}</button>
  </div>
  <template v-for="[key, write] in marriages" :key="key">
    <div v-if="write.state !== 'saving'" role="alert">
      {{ write.error }} {{ t('marriageUnknown') }}
      <button :disabled="write.state === 'checking'" @click="checkMarriage(key, write)">{{ t('refreshTree') }}</button>
    </div>
  </template>
  <div v-if="form.before || form.retryLink || form.error" role="alert">
    <span v-if="form.error">{{ form.error }}</span>
    <template v-if="form.retryLink">
      {{ t('linkUnknown', { parent: personName(form.retryLink.parentId), child: personName(form.retryLink.childId) }) }}
      <button :disabled="form.pending" @click="submit(form.retryLink, '/api/tree/links')">{{ t('retry') }}</button>
    </template>
    <template v-if="form.before">
      {{ t(form.ambiguous ? 'additionCheck' : 'additionUnknown') }}
      <button :disabled="form.pending" @click="checkAddition">{{ t('retry') }}</button>
      <button v-if="form.ambiguous" :disabled="form.pending" @click="resetForm">{{ t('cancel') }}</button>
    </template>
  </div>
  <div v-else-if="form.pending || reading">{{ t('waiting') }}</div>
  </template>
  <section v-show="visibleTree && profileId" class="person-profile" :class="{'is-open':visibleTree&&!!profileId,'profile-expanded':profileExpanded}" :aria-label="t('personCard')" @wheel.stop>
    <template v-if="visibleTree && profileId">
    <header><strong>{{ profileState === 'ready' && profileTarget?.name || t('personCard') }}</strong>
      <div class="profile-header-controls">
        <button class="profile-expand" type="button" :aria-expanded="profileExpanded" @click="profileExpanded=!profileExpanded">
          {{ t(profileExpanded?'profileCollapse':'profileExpand') }}
        </button>
        <button type="button" @click="closeProfile">{{ t('closeSettings') }}</button>
      </div>
    </header>
    <p v-if="profileReadId && profileState === 'waiting'">{{ t('waiting') }}</p>
    <p v-else-if="!profileReadId || profileState === 'error'" role="alert">{{ t('treeUnavailable') }}
      <button v-if="profileReadId" type="button" @click="retryProfile">{{ t('retry') }}</button>
    </p>
    <template v-else-if="profile && profileTarget">
      <p v-if="profileTarget.variants.length">{{ t('variants') }}: {{ profileTarget.variants.join(', ') }}</p>
      <p v-if="profile.gender">{{ t('personGender') }}: {{ t(profile.gender) }}</p>
      <template v-for="key in textFields" :key="key">
        <p v-if="profile[key]">{{ t(fieldLabels[key]) }}: {{ profile[key] }}</p>
      </template>
      <template v-for="key in dateFields" :key="key">
        <p v-if="profile[key]">{{ t(fieldLabels[key]) }}: {{ dateLabel(profile[key]!) }}</p>
      </template>
      <template v-for="section in sections" :key="section">
        <section v-if="profile[section]?.length">
          <h3>{{t(sectionLabels[section])}}</h3>
          <div v-for="entry in profile[section]" :key="entry.id" class="profile-entry-read">
            <template v-for="key in sectionKeys[section]" :key="key">
              <p v-if="entryDateKeys.includes(key as typeof entryDateKeys[number]) && entry[key as typeof entryDateKeys[number]]">
                {{t(entryLabels[key])}}: {{dateLabel(entry[key as typeof entryDateKeys[number]]!)}}
              </p>
              <p v-else-if="entryTextKeys.includes(key as typeof entryTextKeys[number]) && entry[key as typeof entryTextKeys[number]]">
                {{t(entryLabels[key])}}: <a v-if="key==='url' && /^https?:\/\//i.test(entry.url??'')" :href="entry.url" target="_blank" rel="noopener noreferrer">{{entry.url}}</a>
                <template v-else>{{entry[key as typeof entryTextKeys[number]]}}</template>
              </p>
            </template>
          </div>
        </section>
      </template>
      <button v-if="!draft" type="button" @click="openEditor">{{ t('editName') }}</button>
  <form v-if="draft && profileTarget" @submit.prevent="saveName">
    <strong>{{ profileTarget.name || t('unknownName') }}</strong>
    <label for="edit-name">{{ t('cardName') }}</label>
    <input id="edit-name" v-model="draft.name" :disabled="draft.state !== 'idle'" autocomplete="off">
    <label for="edit-variants">{{ t('variants') }} · {{ t('onePerLine') }}</label>
    <textarea id="edit-variants" v-model="draft.variants" :disabled="draft.state !== 'idle'" />
    <ProfileFields v-if="draft.fields" :fields="draft.fields" :disabled="draft.state !== 'idle'" />
    <ProfileEntries v-if="draft.entries" :entries="draft.entries" :disabled="draft.state !== 'idle'" />
    <strong v-if="conflict" role="alert">{{ t('nameConflict') }} {{ profileTarget.name || t('unknownName') }} {{ profileTarget.variants.join(', ') }}</strong>
    <strong v-else-if="draft.error || openingError" role="alert">{{ draft.error || openingError }}</strong>
    <button v-if="draft.state === 'unknown'" type="button" @click="reconcile(draft)">{{ t('retry') }}</button>
    <button v-if="changed && !conflict" :disabled="draft.state !== 'idle'">{{ t('saveName') }}</button>
    <button type="button" :disabled="draft.state !== 'idle'" @click="cancelEdit">{{ t('cancel') }}</button>
  </form>
      <nav v-if="family">
        <button v-for="relative in family.cards.filter(c => family!.links.some(l =>
          (l.parentId === profileTarget!.personId && l.childId === c.personId) ||
          (l.childId === profileTarget!.personId && l.parentId === c.personId)) ||
          family!.marriages.some(m => m.active && ((m.firstId === profileTarget!.personId && m.secondId === c.personId) ||
          (m.secondId === profileTarget!.personId && m.firstId === c.personId))))" :key="relative.id"
          type="button" @click="openProfile(relative.id)">{{ relative.name || t('unknownName') }}</button>
      </nav>
      <InviteRelative v-if="family" :key="profileTarget.id"
        :tree-id="family.treeId" :card-id="profileTarget.id" :card-name="profileTarget.name || t('unknownName')"
        :invitations="invitations" :session="lifetime.signal" :verify-access="verifyAccess" :session-ended="changeSession" />
    </template>
    </template>
    <ProfilePortrait :tree-id="family?.treeId" :viewer-person-id="family?.personId"
      :card="profileTarget" :visible="!!(visibleTree && profileId && profileState === 'ready' && profileTarget)"
      :website="website" :lifetime="lifetime.signal" @confirmed="confirmPortrait"
      @expired="changeSession()" @denied="verifyAccess()" @refresh="retryProfile()" />
    <PrivatePhotos :tree-id="family?.treeId" :viewer-person-id="family?.personId"
      :card-id="profileTarget?.id" :card-person-id="profileTarget?.personId"
      :visible="!!(visibleTree && profileId && profileState === 'ready' && profileTarget)"
      :website="website" :lifetime="lifetime.signal" @expired="changeSession()" @denied="verifyAccess()" />
  </section>
</template>

<style scoped>
.person-profile { position: fixed; z-index: 20; right: 0; top: 0; bottom: 0; width: 38vw;
  box-sizing: border-box; background: #071925; padding: 0 1.3em 1.3em; overflow: auto;
  overscroll-behavior: contain; touch-action: pan-y; text-align: left; max-height:none; margin:0; scrollbar-width:auto; }
.person-profile header { position: sticky; top: 0; background: #071925; display: flex;
  justify-content: space-between; align-items: center; padding: .8em 48px .8em 0; gap: 1em; z-index: 1; }
.profile-header-controls {display:flex;align-items:center;gap:.38em;flex-shrink:0}
.profile-expand {display:none}
.person-profile form { width: 100%; }
.person-profile section { width:auto; margin:0; max-height:none; overflow:visible; }
@media(min-width:900px) { .family-tree.with-profile { width:62vw; } }
@media(max-width:899px) { .family-tree.with-profile { max-height:calc(38dvh - 4rem); } }
@media(max-width: 899px) {
  .person-profile { top: auto; height: 62dvh; width: 100vw; }
  .person-profile header { padding-right: 0; }
  .profile-expand {display:inline-block}
  .person-profile.profile-expanded {top:0;height:100dvh}
  .person-profile.profile-expanded header {padding-right:48px}
}
@media(max-height: 420px) { .person-profile { top: 0; height: 100dvh; width: 100vw; } .person-profile header { padding-right: 48px; } .profile-expand {display:none} }

.kinship-explanation { width: min(32em, 92vw); text-align: left; overflow-wrap: anywhere; }
.kinship-explanation p { margin: .38em 0; }
.kinship-explanation ol { margin: .38em 0; padding-inline-start: 1.6em; }
.kinship-explanation li { margin-block: .24em; }
.kinship-comparison { width: min(32em, 92vw); text-align: left; }
.kinship-comparison div { display: flex; flex-wrap: wrap; gap: .38em; }
.kinship-comparison button[aria-pressed=true] { border-color: var(--accent); }
.kinship-explanation li[data-kinship-path=true], .divorce-marker[data-kinship-path=true] { color: var(--accent); }
article button[data-kinship-end], article button[data-kinship-marriages] { border-color: var(--accent); }
article button[data-kinship-end=first] span, article button[data-kinship-end=second] span { color: var(--accent); }


@font-face {
  font-family: 'IBM Plex Sans';
  src: url('../../../docs/design/IBMPlexSans-Medium.woff2');
  font-weight: 500;
  font-display: swap;
}
form, [role=alert] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: .38em;
  background: #071925e6;
  padding: 1em;
  border-radius: 1em;
  width: min(18em, calc(100vw - 2rem));
  box-sizing: border-box;
}
strong { overflow-wrap: anywhere; min-width: 0 }
.link-legend {
  display: flex; align-items: center; gap: .5em; margin: 0;
  font-size: .9em;
}
.link-legend span { display: inline-block; width: 2em; height: 0; border-top: 2px dashed currentColor; border-radius: 0 }
.biological-legend span { border-top: 2px solid #9ec9e4 }
.relative-roles { width: min(18em, calc(100vw - 2rem)); box-sizing: border-box }
.relative-roles ul { display: grid; list-style: none; padding: 0; gap: .38em }
.relative-roles button {
  width: 100%; min-height: 44px; border-radius: .5em; background: #071925;
  border: 1px solid var(--accent-border); color: #fff7e8; overflow-wrap: anywhere;
}
.relative-roles small { display: block }
.relative-roles .role-fact { padding: .62em; background: #071925; border: 1px solid var(--accent-border); border-radius: .5em }
.branch-context { max-width: min(32ch, calc(100vw - 2rem)); margin: 0; font-size: .9em }
.marriage-history { width: min(18em, calc(100vw - 2rem)); box-sizing: border-box }
.marriage-history ul { display: grid; list-style: none; padding: 0; gap: .5em }
.marriage-history li {
  display: grid; gap: .38em; padding: .62em; border-radius: .5em;
  background: #071925; border: 1px solid var(--accent-border);
}
.marriage-history button { min-height: 44px; border-radius: .5em }
.marriage-history span { display: block; width: auto; height: auto; font-size: .9em; color: #fff7e8; background: none; border-radius: 0 }
.marriage-history p { margin: 0 }
.historical-marriage { display: grid; justify-items: center; gap: .38em }
.historical-avatar {
  position: relative; display: grid; place-items: center; width: 62px; height: 62px;
  border-radius: 50%; border: 2px solid #f0ede2; background: #193849; font-size: 25px;
}
.divorce-marker {
  position: absolute; left: 50%; bottom: 10%; transform: translateX(-50%); z-index: 2;
  width: max-content; max-width: calc(100% + 8px); padding: 2px 4px;
  color: #fff7e8; background: #76413a; border: 1px solid #fff7e8;
  border-radius: .5em; font: 500 clamp(10px, calc(var(--d, 62px) * .14), 14px)/1.1 'IBM Plex Sans', sans-serif;
  text-align: center; pointer-events: none;
}
.relation-option { display: flex; align-items: center; gap: .5em }
.relation-option input { width: 1.25rem; height: 1.25rem }
summary { cursor: pointer }
textarea { display: block; box-sizing: border-box; width: 100% }
input, button, select, textarea {
  font: inherit;
  color: #071925;
  background: #fff7e8;
  border: 0;
  padding: .62em;
  border-radius: .5em;
  min-width: 0;
}
button {
  cursor: pointer;
  background: var(--accent);
  border-radius: 3em;
}
button:disabled { opacity: .65; cursor: default }
:focus-visible { outline: 3px solid #fff7e8; outline-offset: 4px }
section {
  position: relative;
  width: 100vw;
  margin-inline: -1rem;
  overflow: auto;
  max-height: 65dvh;
  scrollbar-width: none;
  --halo: 0 0 20px color-mix(in srgb, var(--accent) calc(100% * var(--glow)), transparent);
}
.portraits { position: absolute; inset: 0; transform-origin: top center }
.pick { display: none }
@media (any-pointer: coarse), (max-width: 600px) {
  .pick { display: inline-block }
}
.marquee {
  position: absolute;
  pointer-events: none;
  border: 1px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
  box-sizing: border-box;
}
.canvas { user-select: none; position: relative; min-width: 100%; overflow: clip }
nav {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  max-width: calc(100vw - 2rem);
  gap: .38em;
}
nav button {
  background: #071925dc;
  color: #fff7e8;
  border: 1px solid var(--accent-border);
  font-size: 16px;
  min-width: 44px;
  min-height: 44px;
  max-width: 100%;
  overflow-wrap: anywhere;
}
svg {
  position: absolute;
  left: 50%;
  width: 1px;
  height: 100%;
  overflow: visible;
  stroke: #e2e6dfb3;
  fill: none;
  filter: drop-shadow(0 1px 2px #03101d);
}
article {
  position: absolute;
  transform: translate(-50%, -50%);
  width: var(--d);
  height: var(--d);
  font: 500 clamp(15px, 3.8vw, 20px)/1.2 'IBM Plex Sans', sans-serif;
}
article:not(.central):has(button:active) { z-index: 1 }
article button, span {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 0;
  box-sizing: border-box;
  background: #071925;
  color: #fff7e8;
  border-radius: 50%;
}
article button {
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  border: 2px solid #f0ede2;
  box-shadow: 0 3px 12px #03101dbd;
}
span {
  background: #193849;
  font-size: calc(var(--d) * .42);
}
.central button {
  padding: 3px;
  color: var(--accent);
  border-color: currentColor;
  box-shadow: var(--halo), 0 5px 21px #04121fe0;
}
.central span { border: 1px solid var(--accent); color: var(--accent) }
.paired { pointer-events: none }
.paired button { pointer-events: auto }
.paired:has(+ .paired) button { clip-path: inset(-50% var(--cut) -50% -50%) }
.paired + .paired button { clip-path: inset(-50% -50% -50% var(--cut)) }
article button:is([aria-pressed=true], :focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
  box-shadow: var(--halo);
}
article button.in-group {
  outline: 4px solid var(--accent);
  outline-offset: 4px;
  box-shadow: 0 0 0 4px #071925, var(--halo);
}
h2 {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: var(--label-width);
  margin: 6px 0 0;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 3px #021322, 0 0 5px #021322, 0 0 10px #021322, 0 0 16px #021322;
  font: inherit;
}
.paired:has(+ .paired) h2 { left: auto; right: calc(var(--cut) + 4px); transform: none }
.paired + .paired h2 { left: calc(var(--cut) + 4px); transform: none }
button[aria-pressed=true] + h2 { color: var(--accent) }
button:focus-visible + h2 { outline: 2px solid var(--accent); background: #071925 }
</style>
