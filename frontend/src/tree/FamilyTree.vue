<script setup lang="ts">
import { computed, reactive, toRaw, nextTick, watch, onMounted, onUnmounted, ref } from 'vue'
import { t } from 'i18next'
import { glow, size, overlap } from '../../../docs/design/rodnik-preferences.json'
import { useNameEditor } from './useNameEditor'
import RelativeSearch from './RelativeSearch.vue'
import InviteRelative from './InviteRelative.vue'
import TreePortrait from './TreePortrait.vue'
import KinshipCurve from './KinshipCurve.vue'
import { selectionBox, portraitsInside } from './portraitSelection'
import { overlapsNeighbor, returnDuration, returnPosition } from './portraitReturn'
import { dragPosition, dragScene, dragOrigins, movePortraits, type Point } from './portraitDrag'
import { inViewport, includePortrait, visibleFamily } from './visibleFamily'
import { treeScale, portraitScale, wheelPixels } from './treeZoom'
import { familyLayout } from './familyLayout'
import type { components, operations } from '../record-api'

type Family = components['schemas']['FamilyTree']
type Start = operations['startTree']['requestBody']['content']['application/json']
const emit = defineEmits<{ expired: [key?: string] }>()
const family = ref<Family>()
const owner = computed(() => family.value?.cards.find(c => c.personId === family.value?.personId))
const selected = ref<string>()
const newCard = ref<string>()
const invitationCard = computed(() => selected.value ? target.value : family.value?.cards.find(c => c.id === newCard.value))
const target = computed(() => family.value?.cards.find(c => c.personId === selected.value) ?? owner.value)
const { draft, changed, conflict, openEditor, saveName, cancelEdit } = useNameEditor(family, target, () => emit('expired'))
const role = ref<'parent' | 'child' | 'separate'>('parent')
const variants = ref('')
function chooseResult(card: components['schemas']['FamilyCard']) {
  const cards = family.value?.cards
  if (!cards) return
  const index = cards.findIndex(c => c.id === card.id)
  if (index === -1) cards.push(card)
  else if (card.revision > cards[index].revision) cards[index] = card
  revealed.value.add(card.personId)
  choose(card.personId)
}
function choose(id: string) {
  selected.value = id
  newCard.value = undefined
  if (!anchor.value) role.value = 'parent'
  name.value = ''
  variants.value = ''
  error.value = ''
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
const open = computed(() => new Set([...(layout.value?.initial ?? []), ...revealed.value]))
const visible = computed<ReturnType<typeof visibleFamily> | undefined>(previous =>
  layout.value && visibleFamily(layout.value, open.value, labelHeights.value, previous))
const fragment = computed(() => visible.value && reactive(dragScene(visible.value, positions)))
const nearby = computed(() => {
  const ids = new Set(layout.value?.neighbors.get(target.value?.personId ?? '')?.map(([id]) => id))
  return family.value?.cards.filter(c => ids.has(c.personId)) ?? []
})
const viewport = ref<HTMLElement>()
const scale = ref(1)
const sizes = ref(new Map<string, number>())
let frame = 0
let pendingZoom = 0
const pendingSizes = new Map<string, number>()
function queueZoom(delta: number, id?: string) {
  if (id === undefined && !group.value.size) pendingZoom += delta
  else {
    // Выбор может измениться до следующего кадра.
    for (const targetId of id === undefined ? group.value : [id]) {
      pendingSizes.set(targetId, (pendingSizes.get(targetId) ?? 0) + delta)
    }
  }
  if (!frame) frame = requestAnimationFrame(applyZoom)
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
  for (const [id, delta] of pendingSizes) sizes.value.set(id, portraitScale(sizes.value.get(id) ?? 1, delta))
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
function activate(event: MouseEvent, id: string, central: boolean) {
  if (busy.value || (suppressClick && event.detail)) return
  if (!event.ctrlKey && !picking.value) return choose(id)
  if (!central && !group.value.delete(id)) group.value.add(id)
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
  if (event.key === 'Escape') clearGroup()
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
  if (!event.isPrimary || event.button !== 0 || busy.value || drag) return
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
    for (const [origins, motion] of returns) restore(origins, motion.delta)
    if (drag) restore(drag.origins, drag.moved ? dragPosition(zero, drag.down, drag.last, scale.value) : zero)
  }
  if (target.value) void focusPerson(target.value.personId, false)
})
function expand() {
  for (const card of nearby.value) revealed.value.add(card.personId)
  void focusPerson(target.value!.personId)
}
const relations = computed(() => {
  const tree = family.value
  const roles = new Map<string, string>()
  if (!tree) return roles
  roles.set(tree.personId, 'ownCard')
  for (const { childId, parentId } of tree.links) {
    if (childId === tree.personId) roles.set(parentId, 'parent')
    if (parentId === tree.personId) roles.set(childId, 'child')
  }
  for (const { firstId, secondId, active } of tree.marriages) {
    if (!active) continue
    if (firstId === tree.personId) roles.set(secondId, 'spouse')
    if (secondId === tree.personId) roles.set(firstId, 'spouse')
  }
  for (const { parentId } of tree.links) {
    if (!roles.has(parentId)) roles.set(parentId, 'parent')
  }
  for (const { childId } of tree.links) {
    if (!roles.has(childId)) roles.set(childId, 'child')
  }
  return roles
})
const hasParent = computed(() => family.value?.links.some(l => l.childId === family.value?.personId))
function relation(id: string) {
  return t(relations.value.get(id) ?? 'relative')
}
const segmenter = new Intl.Segmenter('ru')
function initial(name: string) {
  return segmenter.segment(name.trim())[Symbol.iterator]().next().value?.segment
}
const name = ref('')
const busy = ref(false)
const error = ref('')

type Relative = operations['addRelative']['requestBody']['content']['application/json']

type Link = operations['linkRelatives']['requestBody']['content']['application/json']
const anchor = ref<components['schemas']['FamilyCard']>()
const pair = computed(() => {
  const first = anchor.value
  const second = target.value
  if (!first || !second || first.personId === second.personId) return
  return role.value === 'parent' ? { parent: second, child: first } : { parent: first, child: second }
})

function beginLink() {
  clearGroup()
  anchor.value = target.value
  error.value = ''
}

function cancelLink() {
  const first = anchor.value
  if (first) choose(first.personId)
  anchor.value = undefined
}

function saveLink() {
  if (!pair.value || !family.value) return
  const input: Link = {
    treeId: family.value.treeId,
    parentId: pair.value.parent.personId,
    childId: pair.value.child.personId,
  }
  return load(input, '/api/tree/links')
}

function save() {
  const id = target.value?.personId
  if (!id || !family.value) return load({ name: name.value })
  const input: Relative = { treeId: family.value.treeId, name: name.value, variants: variants.value.split('\n').filter(v => v.trim()) }
  if (role.value === 'parent') input.childId = id
  if (role.value === 'child') input.parentId = id
  return load(input)
}

async function load(input?: Start | Relative | Link, path = family.value ? '/api/tree/cards' : '/api/tree') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (input) {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'X-Rodnik': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (!response.ok) {
        if (anchor.value && response.status === 403) return emit('expired')
        if (anchor.value && response.status === 400) {
          error.value = t('invalidLink')
          return
        }
        return failure(response.status)
      }
      if (path === '/api/tree/cards') {
        const saved: components['schemas']['RelativeAdded'] = await response.json()
        newCard.value = saved.card.id
      }
      if (anchor.value) {
        const link: components['schemas']['ParentLink'] = await response.json()
        revealed.value.add(link.parentId)
        revealed.value.add(link.childId)
      }
    }
    anchor.value = undefined
    const response = await fetch('/api/tree')
    if (!response.ok) {
      family.value = undefined
      return failure(response.status)
    }
    const result: { tree: Family } = await response.json()
    family.value = result.tree
    name.value = ''
    variants.value = ''
    selected.value = undefined
    role.value = 'parent'
  } catch {
    anchor.value = undefined
    if (family.value) family.value = undefined
    failure(503)
  } finally {
    busy.value = false
  }
}

function failure(status: number) {
  if (status === 401) return emit('expired')
  error.value = t(status === 400 ? 'invalidName' : status === 403 ? 'treeDenied' : 'treeUnavailable')
}

onMounted(() => load())
</script>

<template>
  <RelativeSearch v-if="family" :key="family.treeId" :tree-id="family.treeId" :busy="busy"
                  @choose="chooseResult" @expired="emit('expired')" />
  <section v-if="layout && visible && fragment && onScreen && owner" class="family-tree" ref="viewport" @scroll="readWindow" @wheel="wheel" :aria-label="t('familyTree')"
           :style="{ height: visible.height * scale + 'px', '--glow': glow / 100, '--cut': overlap / 2 + '%' }">
    <div v-canvas class="canvas" @pointerdown="startBox" @pointermove="trackBox"
         @pointerup="endBox" @pointercancel="endBox" @lostpointercapture="endBox"
         :style="{ height: fragment.height * scale + 'px', width: fragment.width * scale + width % 2 + 'px' }">
      <svg v-if="onScreen.paths.size" aria-hidden="true" :style="{ top: -fragment.top * scale + 'px' }">
        <g :transform="'scale(' + scale + ')'">
          <KinshipCurve v-for="path in onScreen.paths" :key="path.childId + ':' + path.parentId" :path="path" />
        </g>
      </svg>
      <div class="portraits" :style="{ transform: 'scale(' + scale + ')' }">
        <TreePortrait v-for="person in onScreen.people" :point="person" :top="fragment.top" :key="person.card.personId"
                 :class="{ central: person.central, paired: person.central && layout.pair }"
                 :style="{ '--d': person.diameter * (person.central ? 1 : sizes.get(person.card.personId) ?? 1) + 'px', '--label-width': person.labelWidth + 'px' }"
                 :aria-label="relation(person.card.personId)">
          <button :data-person="person.card.personId" :aria-label="person.card.name || relation(person.card.personId)" :aria-pressed="selected === person.card.personId"
                  @pointerdown="startDrag($event, person.card.personId)" @pointermove="trackDrag"
                  @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag"
                  :class="{ 'in-group': group.has(person.card.personId) }"
                  :aria-description="group.has(person.card.personId) ? t('inGroup') : undefined"
                  @click="activate($event, person.card.personId, person.central)">
            <span aria-hidden="true">{{ initial(person.card.name) || '?' }}</span>
          </button>
          <h2 v-measure :data-person="person.card.personId">{{ person.card.name || relation(person.card.personId) }}</h2>
        </TreePortrait>
      </div>
      <div ref="marquee" class="marquee" hidden aria-hidden="true"></div>
    </div>
  </section>
  <nav v-if="owner" :aria-label="t('closeFamily')">
    <button :aria-label="t('zoomOut')" @click="queueZoom(200)">−</button>
    <button :aria-label="t('zoomIn')" @click="queueZoom(-200)">+</button>
    <button class="pick" @click="picking ? clearGroup() : picking = true">{{ t(picking ? 'finishGroup' : 'selectGroup') }}</button>
    <button v-if="hasParent || selected" :disabled="busy" @click="choose(owner.personId)">{{ t('centerTree') }}</button>
    <button v-if="nearby.some(c => !open.has(c.personId))" :disabled="busy" @click="expand">{{ t('openBranch') }}</button>
    <template v-if="selected">
      <button v-for="card in nearby.filter(c => open.has(c.personId))" :key="card.personId"
              :aria-label="t('goToPerson', { name: card.name || relation(card.personId) })"
              :disabled="busy" @click="choose(card.personId)">{{ card.name || relation(card.personId) }}</button>
    </template>
  </nav>
  <form v-if="draft && target && !anchor" @submit.prevent="saveName">
    <strong>{{ target.name || relation(target.personId) }}</strong>
    <label for="edit-name">{{ t('cardName') }}</label>
    <input id="edit-name" v-model="draft.name" :disabled="draft.saving" autocomplete="off">
    <label for="edit-variants">{{ t('variants') }} · {{ t('onePerLine') }}</label>
    <textarea id="edit-variants" v-model="draft.variants" :disabled="draft.saving" />
    <strong v-if="conflict" role="alert">{{ t('nameConflict') }} {{ target.name || t('unknownName') }} {{ target.variants.join(', ') }}</strong>
    <strong v-else-if="draft.error" role="alert">{{ draft.error }}</strong>
    <button v-if="changed && !conflict" :disabled="draft.saving">{{ t('saveName') }}</button>
    <button type="button" :disabled="draft.saving" @click="cancelEdit">{{ t('cancel') }}</button>
  </form>
  <form v-else-if="anchor && family" @submit.prevent="saveLink">
    <template v-if="pair">
      <strong>{{ t('parent') }} · {{ pair.parent.name || t('unknownName') }}</strong>
      <strong>{{ t('child') }} · {{ pair.child.name || t('unknownName') }}</strong>
      <button :disabled="busy">{{ t('saveLink') }}</button>
    </template>
    <template v-else>
      <strong>{{ anchor.name || relation(anchor.personId) }}</strong>
      {{ t(role === 'parent' ? 'chooseParent' : 'chooseChild') }}
    </template>
    <button type="button" :disabled="busy" @click="cancelLink">{{ t('cancel') }}</button>
  </form>
  <form v-else-if="family === null || (target && (selected || !hasParent))" @submit.prevent="save">
    <template v-if="target">
      <strong v-if="selected">{{ target.name || relation(target.personId) }}</strong>
      <button v-if="selected" type="button" :disabled="busy" @click="openEditor">{{ t('editName') }}</button>
      <select v-model="role" :aria-label="t('newRelation')" :disabled="busy">
        <option value="parent">{{ t('parent') }}</option>
        <option value="child">{{ t('child') }}</option>
        <option value="separate">{{ t('separate') }}</option>
      </select>
      <button v-if="role !== 'separate'" type="button" :disabled="busy" @click="beginLink">
        {{ t('chooseExisting') }}
      </button>
    </template>
    <label for="name">{{ t(!target ? 'yourName' : role === 'parent' ? 'parentName' : 'relativeName') }}</label>
    <input id="name" :key="target?.id" v-model="name" :autocomplete="target ? 'off' : 'name'"
           :required="!target || role === 'separate'" :disabled="busy"
           :placeholder="target && role !== 'separate' ? t('optionalName') : ''">
    <details v-if="target" :key="selected">
      <summary>{{ t('variants') }}</summary>
      <label for="variants">{{ t('onePerLine') }}</label>
      <textarea id="variants" v-model="variants" :disabled="busy" />
    </details>
    <button :disabled="busy || ((!target || role === 'separate') && !name.trim())">
      {{ t(!target ? 'startTree' : role === 'parent' ? 'addParent' : role === 'child' ? 'addChild' : 'addPerson') }}
    </button>
  </form>
  <button v-else-if="owner" :disabled="busy" @click="choose(owner.personId)">{{ t('addPerson') }}</button>
  <InviteRelative v-if="family && invitationCard && !draft && !anchor" :key="invitationCard.id"
    :tree-id="family.treeId" :card-id="invitationCard.id" :card-name="invitationCard.name || relation(invitationCard.personId)" :busy="busy" @expired="key => emit('expired', key)" />
  <div v-if="error" role="alert">
    {{ error }}
    <button v-if="family === undefined" @click="load()">{{ t('retry') }}</button>
  </div>
  <div v-else-if="busy">{{ t('waiting') }}</div>
</template>

<style scoped>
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
  background: #f5d49c;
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
  --accent: #f5d49c;
  --halo: 0 0 20px rgb(245 212 156 / var(--glow));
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
  background: rgb(245 212 156 / .14);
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
  border: 1px solid #f5d49c99;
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
