import './design-study.js'
import { baseline } from './design-options.js'
import { personCard } from './person-card.js'

const scene = document.querySelector('#scene')
const links = document.querySelector('#links')
const relatives = document.querySelector('#relatives')
const relation = document.querySelector('#relation')
const openCard = document.querySelector('#open-card')
const selectPeople = document.querySelector('#select-people')
const pickedCount = document.querySelector('#picked-count')
const portraitSize = document.querySelector('#portrait-size')
const selectionBox = document.querySelector('#selection-box')
const card = document.querySelector('#card')
const content = document.querySelector('#card-body')
const kinPath = document.querySelector('#kin-path')
const photograph = document.querySelector('#photograph')
const lift = document.querySelector('#lift')
const marriages = document.querySelector('#marriages')
const noPhoto = document.querySelector('#initials')
const backdrop = document.querySelector('#backdrop')
const names = ['Елена','Фарид','Миша','Лиза','Вера','Лев','Саид','Зуҳро',
  'Зоя','Иван','Нина','Олег','Раъно','Умар','Лола','Али','Давид']
const roles = ['это вы','муж','сын','дочь','мама','папа','отец Фарида','мама Фарида',
  'мама Веры','отец Веры','мама Льва','отец Льва','мама Саида','отец Саида','мама Зуҳро','отец Зуҳро','муж']
const parent = [null,0,0,0,0,0,1,1,4,4,5,5,6,6,7,7,0]
const households = [[0,1,2,3,16],[4,5,0],[6,7,1],[8,9,4],[10,11,5],[12,13,6],[14,15,7]]
let settings = baseline
// «Назад» возвращает точное состояние страницы, «Дерево» — последнюю раскладку этой вкладки.
const layoutKey = 'rodnik-study-layout'
function lastLayout() {
  if (!document.referrer) return
  const from = new URL(document.referrer)
  if (from.origin !== location.origin || !['/type-study.html','/timeline-study.html'].includes(from.pathname)) return
  try { return JSON.parse(sessionStorage.getItem(layoutKey)) } catch { return null }
}
const previous = history.state?.view ?? lastLayout()
if (previous) {
  marriages.value = previous.marriages
  noPhoto.checked = previous.noPhoto
}
let zoom = previous?.zoom ?? 1
let selected = previous?.selected ?? null
// Выбор для перемещения не меняет родство и не открывает карточку.
let picked = null
let branch = previous?.branch ?? null
let drag = null
let returnFrame = 0
const offsets = new Map(previous?.offsets)
const factors = new Map(previous?.factors)
const positions = new Map()
const nodes = new Map()
const pair = () => marriages.value === '1'
const fixed = id => id === 0 || (id === 1 && pair())
const active = id => id === 16 ? marriages.value === '2' :
  marriages.value !== '0' || ![1,6,7,12,13,14,15].includes(id)
const photo = id => `<span class="photo" style="--row:${Math.floor(id / 4)};--col:${id % 4}"></span>`

for (const [id,name] of names.entries()) {
  const button = document.createElement('button')
  button.className = 'person'
  button.setAttribute('aria-label', name + ', ' + roles[id])
  button.innerHTML = `<span class="frame">${photo(id)}</span><span class="name">${name}</span>`
  button.addEventListener('pointerdown', e => startMove(e,id))
  button.addEventListener('click', e => {
    if (!e.detail || !button.moved) {
      if (card.hidden && (picked || e.ctrlKey)) {
        if (!fixed(id)) togglePerson(id)
      } else {
        choose(id)
        if (!e.detail && !openCard.hidden) openCard.focus()
      }
    }
    button.moved = false
  })
  relatives.append(button)
  nodes.set(id, button)
}
for (const side of [0,1]) {
  const button = document.createElement('button')
  button.className = 'person group'
  button.setAttribute('aria-label','Показать предков ' + (side ? 'Фарида' : 'Елены'))
  button.onclick = () => { branch = side; if (card.hidden) selected = null; layout() }
  relatives.append(button)
  nodes.set(17 + side, button)
}

function choose(id, fromSearch = false) {
  if (!card.hidden) return showCard(id)
  picked = null
  if (!fromSearch && selected === id) id = null
  selected = id
  if (fromSearch && zoom > 1) scale(1)
  if (id !== null && id >= 8 && id < 16) branch = id < 12 ? 0 : 1
  layout()
}

function pathTo(id) {
  const chain = []
  for (let i=id; i != null; i=parent[i]) chain.unshift(i)
  return chain
}

function readingPosition() {
  return {
    scroll:content.querySelector('#card-scroll').scrollTop,
    expanded:lift.getAttribute('aria-expanded') === 'true',
    years:content.querySelector('.years')?.open,
    all:content.querySelector('.all-years input')?.checked,
    sources:content.querySelector('.sources')?.open,
  }
}

function restoreReading(position) {
  expandSheet(position.expanded)
  if (position.years) content.querySelector('.years').open = true
  if (position.all) content.querySelector('.all-years input').checked = true
  if (position.sources) content.querySelector('.sources').open = true
  content.querySelector('#card-scroll').scrollTop = position.scroll
}

function drawCard() {
  const family = households.filter(row => row.includes(selected)).flat()
    .filter(i => i !== selected && active(i))
  content.innerHTML = personCard(selected, { names, roles, photo, initials:noPhoto.checked, family, marriages:marriages.value })
  kinPath.innerHTML = pathTo(selected).map((i,step) => {
    const face = noPhoto.checked || i === 16 ? `<span class="letter">${names[i][0]}</span>` : photo(i)
    const wire = step ? '<svg viewBox="0 -20 100 40" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M0 0C38 20 62 -20 100 0"/></svg>' : ''
    return `<button data-relative="${i}" aria-label="${names[i]}" ${i === selected ? 'aria-current="true"' : ''}>${wire}${face}${names[i]}</button>`
  }).join('')
}

function showCard(id, fromHistory = false) {
  const opening = card.hidden
  picked = null
  selected = id
  if (id >= 8 && id < 16) branch = id < 12 ? 0 : 1
  backdrop.checked = false
  card.hidden = false
  drawCard()
  if (!fromHistory) {
    const url = '?card=' + id
    if (opening) history.pushState({fromTree:true}, '', url)
    else history.replaceState({fromTree:history.state?.fromTree}, '', url)
  }
  layout()
  if (!fromHistory) document.querySelector('#person-name').focus({preventScroll:true})
}

function closeCard(fromHistory = false) {
  if (card.hidden) return
  card.hidden = true
  expandSheet(false)
  if (!fromHistory) {
    if (history.state?.fromTree) history.back()
    else history.replaceState(null, '', location.pathname)
  }
  layout()
  const origin = nodes.get(selected)
  if (origin && !origin.hidden) origin.focus({preventScroll:true})
  else if (!openCard.hidden) openCard.focus()
}

function expandSheet(on) {
  lift.setAttribute('aria-expanded', String(on))
  lift.setAttribute('aria-label', on ? 'Свернуть карточку' : 'Развернуть карточку')
}
let sheetDrag
lift.onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0) return
  lift.setPointerCapture(e.pointerId)
  sheetDrag = { y:e.clientY, height:card.offsetHeight }
}
lift.onpointermove = e => {
  if (!sheetDrag || !lift.hasPointerCapture(e.pointerId)) return
  const distance = sheetDrag.y - e.clientY
  if (Math.abs(distance) < 5) return
  sheetDrag.moved = true
  card.style.height = Math.max(100, sheetDrag.height + distance) + 'px'
}
lift.onpointercancel = () => { card.style.height = ''; sheetDrag = null }
lift.onpointerup = e => {
  if (!sheetDrag || !sheetDrag.moved) return
  card.style.height = ''
  if (sheetDrag.y - e.clientY > 34) expandSheet(true)
  if (e.clientY - sheetDrag.y > 34) {
    if (lift.getAttribute('aria-expanded') === 'true') expandSheet(false)
    else closeCard()
  }
}
lift.onclick = e => {
  if (!e.detail || !sheetDrag?.moved) expandSheet(lift.getAttribute('aria-expanded') !== 'true')
  sheetDrag = null
}
document.querySelector('#sheetHeight').addEventListener('input', () => expandSheet(false))
document.querySelector('#card-options').addEventListener('change', e => {
  if (e.target.name === 'framing') content.querySelector('figure')?.scrollIntoView({block:'nearest'})
})
new ResizeObserver(() => {
  document.querySelector('#cardWidth').parentElement.hidden = !scene.clientWidth
  document.querySelector('#sheetHeight').parentElement.hidden = !lift.clientWidth
}).observe(card)
openCard.onclick = () => showCard(selected)
document.querySelector('#close-card').onclick = () => closeCard()
document.querySelector('nav a[aria-current]').onclick = e => {
  e.preventDefault()
  closeCard()
}
document.addEventListener('click', e => {
  if (!e.target.closest('a[href="type-study.html"], a[href^="timeline-study.html"]')) return
  const view = { selected, branch, zoom, offsets, factors, marriages:marriages.value, noPhoto:noPhoto.checked }
  try {
    sessionStorage.setItem(layoutKey, JSON.stringify({...view, offsets:[...offsets], factors:[...factors]}))
  } catch { /* Без хранилища остаётся возврат через историю браузера. */ }
  if (!card.hidden) view.reading = readingPosition()
  history.replaceState({view, fromTree:history.state?.fromTree}, '')
})
document.querySelector('#top').addEventListener('click', e => {
  const link = e.target.closest('[data-relative]')
  if (link) showCard(Number(link.dataset.relative))
  if (e.target.closest('#enlarge')) {
    photograph.querySelector('img').src = content.querySelector('figure img').src
    photograph.showModal()
  }
})
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
  if (picked || !selectionBox.hidden) {
    if (drag?.starts) for (const id of drag.starts.keys()) nodes.get(id).classList.remove('drag')
    drag = null
    selectionBox.hidden = true
    setPicking(false)
  } else closeCard()
})
window.addEventListener('popstate', () => {
  const id = new URLSearchParams(location.search).get('card')
  if (id !== null && names[+id] && active(+id)) showCard(+id,true)
  else closeCard(true)
})

function layout() {
  cancelAnimationFrame(returnFrame)
  returnFrame = 0
  const w = scene.clientWidth, h = scene.clientHeight
  if (!w || !h) return
  const mobile = w < 720, short = h < 440
  const single = marriages.value === '0', two = marriages.value === '2'
  const folding = mobile || short
  const centreY = h * (short ? .435 : .405)
  const unit = Math.min(200, w * (mobile ? .286 : .167), h * (short ? .24 : .218)) * settings.size/100
  const gap = unit * (1 - settings.overlap/100)/2
  scene.style.setProperty('--half-overlap', settings.overlap/2 + '%')
  const spread = Math.min(w * (mobile ? .133 : .062), unit * .70)
  const width = Math.min(w, h * 2.25)
  const side = width * (mobile ? .238 : .245)
  const base = Math.min(settings.text - (mobile || short ? 2 : 0), w / 18, h / 16)
  const centralText = Math.min(base*1.48, w*.068, h*.062)
  positions.clear()
  function put(id, x, y, diameter, font) {
    const shift = offsets.get(id) ?? {x:0,y:0}
    const d = Math.max(id < names.length ? 24 : 44,diameter * zoom) * (factors.get(id) ?? 1)
    const px = w/2 + (x + w*shift.x) * zoom
    const py = centreY + (h*y - centreY + h*shift.y)*zoom
    const node = nodes.get(id)
    node.style.left = px + 'px'
    node.style.top = py + 'px'
    node.style.setProperty('--diameter', d + 'px')
    node.style.fontSize = Math.max(14,font) + 'px'
    if (fixed(id)) {
      const offset = pair() ? Math.max(0, centralText*1.68 + 6 - gap*zoom) : 0
      node.style.setProperty('--label-offset', (id === 0 ? -offset : offset) + 'px')
    }
    if (id < 17) {
      const initial = noPhoto.checked || id === 16
      node.classList.toggle('initial',initial)
      node.querySelector('.photo').textContent = initial ? names[id][0] : ''
    }
    positions.set(id,{x:px,y:py,r:d/2})
  }
  if (!backdrop.checked) {
    const center = centreY/h
    put(0,pair() ? -gap : 0,center,unit,centralText)
    if (pair()) put(1,gap,center,unit,centralText)
    if (two) {
      put(1,side*1.18,center,unit*.62,base)
      put(16,-side*1.18,center,unit*.62,base)
    }
    const kids = Math.max(width*.101, unit*.65, 50)
    put(2,-kids,.113,unit*.71,base*1.22)
    put(3,kids,.113,unit*.71,base*1.22)
    for (const s of single ? [0] : [0,1]) {
      const x = single ? 0 : (s ? side : -side)
      const space = single ? Math.max(spread, width*.115) : spread
      for (const i of [0,1]) {
        put(4+s*2+i,x + (i ? space : -space),short ? .765 : .663,unit*.625,base*1.13)
      }
      if (short) continue
      if (folding && branch === null) {
        const id = 17+s, d = Math.min(54, Math.max(44, unit*.4))
        nodes.get(id).innerHTML = noPhoto.checked ? '<b>+4</b>' : photo(8+s*4)+photo(9+s*4)+'<b>+4</b>'
        put(id,x + (noPhoto.checked ? 0 : d*.45),.902,d,17)
      } else if (!folding || branch === s) {
        for (let i=0; i<4; i++) {
          const root = folding || single ? (i-1.5)*width*(mobile ? .238 : .17) :
            x + width*[-.147,-.065,.065,.147][i]
          put(8+s*4+i,root,.894,Math.min(unit*.48,w*(mobile ? .17 : .076)),base)
        }
      }
    }
  }
  for (const [id,node] of nodes) {
    node.hidden = !positions.has(id)
    node.classList.toggle('lock', !node.hidden && fixed(id))
  }
  relation.textContent = selected === null || backdrop.checked ? '' : names[selected] + ' · ' + roles[selected]
  openCard.hidden = !card.hidden || !relation.textContent
  markSelection()
  connect()
}

function setPicking(on) {
  picked = on ? new Set() : null
  selected = null
  layout()
}
function togglePerson(id) {
  if (!picked) setPicking(true)
  if (!picked.delete(id)) picked.add(id)
  markSelection()
}
function markSelection() {
  for (const [id,node] of nodes) {
    if (id >= names.length) continue
    if (node.hidden || fixed(id)) picked?.delete(id)
    const included = picked?.has(id) ?? false
    node.classList.toggle('picked',included)
    node.setAttribute('aria-pressed',String(included || id === selected))
    if (picked && fixed(id)) node.setAttribute('aria-disabled','true')
    else node.removeAttribute('aria-disabled')
  }
  scene.parentElement.classList.toggle('picking',!!picked)
  selectPeople.hidden = !card.hidden || !openCard.hidden || backdrop.checked
  selectPeople.querySelector('span').textContent = picked ? 'Готово' : 'Выбрать'
  selectPeople.title = picked ? 'Снять выделение' : 'Выбрать портреты для перемещения и изменения размера'
  pickedCount.hidden = !picked
  portraitSize.hidden = !picked?.size
  if (!picked) return
  pickedCount.textContent = picked.size ? 'Выбрано ' + picked.size : 'Выберите портреты'
  document.querySelector('#shrink').disabled = [...picked].every(id => factors.get(id) === .5)
  document.querySelector('#grow').disabled = [...picked].every(id => factors.get(id) === 2)
}

// Отдельные узлы и точки разветвления. При перемещении путь следует за фото.
function connect() {
  const path = new Set(pathTo(selected))
  const point = id => positions.get(id)
  const middle = (a,b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2})
  const out = []
  function line(a,b,lit=false) {
    if (!a || !b) return
    const dx = b.x-a.x, dy = b.y-a.y
    const bend = dx < 0 ? -.2 : .2
    const cp = (t,k) => `${a.x+t*dx-k*dy},${a.y+t*dy+k*dx}`
    out.push(`<path class="${lit ? 'bright' : ''}" d="M${a.x},${a.y} C${cp(.38,bend)} ${cp(.62,-bend)} ${b.x},${b.y}"/>`)
  }
  function dot(p,lit) {
    out.push(`<circle cx="${p.x}" cy="${p.y}" r="3.5" class="${lit ? 'bright' : ''}"/>`)
  }
  function parents(id,a,b) {
    if (!point(a)) return
    const joint = middle(point(a),point(b))
    const lit = path.has(a)||path.has(b)
    line(point(id),joint,lit)
    line(joint,point(a),path.has(a))
    line(joint,point(b),path.has(b))
    dot(joint,lit)
  }
  if (point(0)) {
    const start = pair() ? middle(point(0),point(1)) : point(0)
    const joint = { x:start.x, y:start.y-point(0).r*1.10 }
    line(start,joint,true)
    line(joint,point(2),selected === null || path.has(2))
    line(joint,point(3),selected === null || path.has(3))
    dot(joint,true)
    if (point(16)) {
      line(point(0),point(1),path.has(1))
      line(point(0),point(16),path.has(16))
    }
    parents(0,4,5)
    parents(1,6,7)
    for(let i=0;i<4;i++) parents(i+4,8+i*2,9+i*2)
    for(let i=0;i<2;i++) if (point(17+i)) line(middle(point(4+i*2),point(5+i*2)),point(17+i))
  }
  links.innerHTML = out.join('')
}

function startMove(e,id) {
  e.currentTarget.moved = false
  if (fixed(id) || !e.isPrimary || e.button !== 0) return
  if (returnFrame) layout()
  const node = nodes.get(id)
  node.setPointerCapture(e.pointerId)
  const ids = picked?.has(id) ? picked : [id]
  const starts = new Map()
  for (const key of ids) starts.set(key, positions.get(key))
  drag = { node, starts, x:e.clientX, y:e.clientY, pointer:e.pointerId }
}
scene.onpointerdown = e => {
  if (e.target !== scene || !e.isPrimary || e.button !== 0) return
  if (returnFrame) layout()
  scene.setPointerCapture(e.pointerId)
  drag = { x:e.clientX, y:e.clientY, pointer:e.pointerId }
}
function drawSelection(dx,dy) {
  if (!picked) setPicking(true)
  picked.clear()
  const bounds = scene.getBoundingClientRect()
  const left = drag.x - bounds.left + Math.min(0,dx)
  const top = drag.y - bounds.top + Math.min(0,dy)
  const width = Math.abs(dx), height = Math.abs(dy)
  selectionBox.hidden = false
  Object.assign(selectionBox.style, { left:left+'px', top:top+'px', width:width+'px', height:height+'px' })
  for (const [id,p] of positions) {
    if (id >= names.length || fixed(id)) continue
    if (p.x >= left && p.x <= left+width && p.y >= top && p.y <= top+height) picked.add(id)
  }
  markSelection()
}
scene.onpointermove = e => {
  if (!drag || drag.pointer !== e.pointerId) return
  const {starts,node} = drag
  let dx = e.clientX-drag.x, dy = e.clientY-drag.y
  if (!drag.moved && Math.hypot(dx,dy)<5) return
  drag.moved = true
  if (!starts) {
    if (card.hidden && !backdrop.checked) drawSelection(dx,dy)
    return
  }
  node.moved = true
  // Вся группа сдвигается на одну величину, даже у края экрана.
  const w = scene.clientWidth, h = scene.clientHeight
  for (const [id,p] of starts) {
    nodes.get(id).classList.add('drag')
    dx = Math.max(Math.min(0,p.r-p.x),Math.min(Math.max(0,w-p.r-p.x),dx))
    dy = Math.max(Math.min(0,p.r-p.y),Math.min(Math.max(0,h-p.r-26-p.y),dy))
  }
  place(starts,dx,dy)
}
function place(starts,dx,dy) {
  for (const [id,p] of starts) {
    const node = nodes.get(id)
    const x = p.x+dx, y = p.y+dy
    positions.set(id,{...p,x,y})
    node.style.left = x + 'px'
    node.style.top = y + 'px'
  }
  connect()
}
scene.onpointerup = scene.onpointercancel = e => {
  if (!drag || drag.pointer !== e.pointerId) return
  const {starts,moved} = drag
  drag = null
  if (!starts) {
    selectionBox.hidden = true
    if (moved) {
      if (picked && (!picked.size || e.type === 'pointercancel')) setPicking(false)
    } else if (e.type === 'pointerup') {
      if (!card.hidden) return closeCard()
      if (!picked) branch = null
      setPicking(false)
    }
    return
  }
  if (!moved) return
  for (const id of starts.keys()) nodes.get(id).classList.remove('drag')
  if (e.type === 'pointercancel') return layout()
  const outside = [...positions].filter(([key]) => !starts.has(key))
  const hit = [...starts.keys()].some(id => {
    const p = positions.get(id)
    return outside.some(([,q]) => Math.hypot(p.x-q.x,p.y-q.y) < p.r+q.r)
  })
  const [first,start] = starts.entries().next().value
  const dx = positions.get(first).x-start.x, dy = positions.get(first).y-start.y
  if (!hit) {
    for (const id of starts.keys()) {
      const old = offsets.get(id) ?? {x:0,y:0}
      offsets.set(id,{x:old.x+dx/zoom/scene.clientWidth, y:old.y+dy/zoom/scene.clientHeight})
    }
  } else if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const from = performance.now()
    function settle(now) {
      const t = Math.max(0, (now-from)/2000)
      if (t >= 1) {
        returnFrame = 0
        layout()
        return
      }
      const displacement = Math.exp(-7*t) * (Math.cos(17*t) + .41*Math.sin(17*t))
      place(starts,dx*displacement,dy*displacement)
      returnFrame = requestAnimationFrame(settle)
    }
    returnFrame = requestAnimationFrame(settle)
    return
  }
  layout()
}

function scale(value) {
  zoom = Math.min(1.6, Math.max(.65, value))
  document.querySelector('#scale').textContent = Math.round(zoom*100)+'%'
  layout()
}
function original() {
  closeCard()
  selected = branch = picked = null
  offsets.clear()
  factors.clear()
  scale(1)
}
function resizePortraits(ids,step) {
  for (const id of ids) {
    const tenths = Math.round((factors.get(id) ?? 1)*10)
    factors.set(id,Math.max(5,Math.min(20,tenths+step))/10)
  }
  layout()
}
scene.addEventListener('wheel',e => {
  if (drag) return e.preventDefault()
  if (e.ctrlKey) {
    const id = [...nodes.keys()].find(id => nodes.get(id).contains(e.target))
    if (id == null || id > 16) return
    e.preventDefault()
    if (!fixed(id)) resizePortraits([id],-Math.sign(e.deltaY))
    return
  }
  e.preventDefault()
  if (picked?.size) resizePortraits(picked,-Math.sign(e.deltaY))
  else scale(zoom - Math.sign(e.deltaY)*.05)
},{passive:false})
selectPeople.onclick = () => setPicking(!picked)
document.querySelector('#shrink').onclick = () => resizePortraits(picked,-1)
document.querySelector('#grow').onclick = () => resizePortraits(picked,1)
document.querySelector('#reset-scene').onclick = original
document.querySelector('#near').onclick = () => scale(zoom+.1)
document.querySelector('#far').onclick = () => scale(zoom-.1)
document.querySelector('#scale').onclick = () => scale(1)
marriages.onchange = original
noPhoto.onchange = () => {
  if (!card.hidden) {
    const position = readingPosition()
    drawCard()
    restoreReading(position)
  }
  layout()
}
backdrop.onchange = () => {
  if (backdrop.checked) { closeCard(); picked = null }
  layout()
}
document.querySelector('.preview').addEventListener('design', e => { settings = e.detail; layout() })

const search = document.querySelector('#search')
const query = document.querySelector('#query')
const results = document.querySelector('#results')
function matches() {
  results.replaceChildren()
  names.forEach((name,id) => {
    if (!active(id) || !name.toLowerCase().includes(query.value.trim().toLowerCase())) return
    const button = document.createElement('button')
    button.innerHTML = name + ' <span>· ' + roles[id] + '</span>'
    button.onclick = () => {
      search.close()
      backdrop.checked = false
      choose(id,true)
    }
    results.append(button)
  })
  if (!results.children.length) results.textContent = 'В этой семье такого имени нет.'
}
document.querySelector('#find').onclick = () => { query.value = ''; matches(); search.showModal() }
query.oninput = matches
const params = new URLSearchParams(location.search)
const id = Number(params.get('card'))
if (params.has('card') && names[id] && active(id)) {
  showCard(id,true)
  if (previous?.reading) {
    document.querySelector('.preview').addEventListener('design', async () => {
      await document.fonts.ready
      if (selected === previous.selected) restoreReading(previous.reading)
    }, {once:true})
  }
} else if (params.get('person') === '4') selected = 4
scale(zoom)
new ResizeObserver(layout).observe(scene)
