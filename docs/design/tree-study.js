import './design-study.js'
import { baseline } from './design-options.js'

const scene = document.querySelector('#scene')
const links = document.querySelector('#links')
const relatives = document.querySelector('#relatives')
const relation = document.querySelector('#relation')
const marriages = document.querySelector('#marriages')
const noPhoto = document.querySelector('#initials')
const backdrop = document.querySelector('#backdrop')
const names = ['Елена','Фарид','Миша','Лиза','Вера','Лев','Саид','Зуҳро',
  'Зоя','Иван','Нина','Олег','Раъно','Умар','Лола','Али','Давид']
const roles = ['это вы','муж','сын','дочь','мама','папа','отец Фарида','мама Фарида',
  'мама Веры','отец Веры','мама Льва','отец Льва','мама Саида','отец Саида','мама Зуҳро','отец Зуҳро','муж']
const parent = [null,0,0,0,0,0,1,1,4,4,5,5,6,6,7,7,0]
let settings = baseline
let zoom = 1
let selected = null
let branch = null
let drag = null
let returnFrame = 0
const offsets = new Map()
const factors = new Map()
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
    if (!e.detail || !button.moved) choose(id)
    button.moved = false
  })
  relatives.append(button)
  nodes.set(id, button)
}
for (const side of [0,1]) {
  const button = document.createElement('button')
  button.className = 'person group'
  button.setAttribute('aria-label','Показать предков ' + (side ? 'Фарида' : 'Елены'))
  button.onclick = () => { branch = side; selected = null; layout() }
  relatives.append(button)
  nodes.set(17 + side, button)
}

function choose(id) {
  if (selected === id) id = null
  selected = id
  if (id !== null && zoom > 1) scale(1)
  if (id !== null && id >= 8 && id < 16) branch = id < 12 ? 0 : 1
  layout()
}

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
    const d = Math.max(24,diameter * zoom * (factors.get(id) ?? 1))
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
      node.setAttribute('aria-pressed', String(id === selected))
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
  connect()
}

// Отдельные узлы и точки разветвления. При перемещении путь следует за фото.
function connect() {
  const path = new Set()
  for (let i=selected; i != null; i=parent[i]) path.add(i)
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
  drag = { id, node, start:positions.get(id), x:e.clientX, y:e.clientY, pointer:e.pointerId }
}
scene.onpointermove = e => {
  if (!drag || drag.pointer !== e.pointerId) return
  const {start,node,id} = drag
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y
  if (!node.moved && Math.hypot(dx,dy)<5) return
  node.moved = true
  node.classList.add('drag')
  const x = Math.max(start.r, Math.min(scene.clientWidth-start.r, start.x+dx))
  const y = Math.max(start.r, Math.min(scene.clientHeight-start.r-26, start.y+dy))
  place(id,x,y)
}
function place(id,x,y) {
  const node = nodes.get(id)
  positions.set(id,{...positions.get(id),x,y})
  node.style.left = x + 'px'
  node.style.top = y + 'px'
  connect()
}
scene.onpointerup = scene.onpointercancel = e => {
  if (!drag || drag.pointer !== e.pointerId) return
  const {id,node,start} = drag
  drag = null
  node.classList.remove('drag')
  if (!node.moved) return
  const p = positions.get(id)
  const hit = [...positions].some(([key,q]) => key !== id && Math.hypot(p.x-q.x,p.y-q.y) < p.r+q.r)
  if (e.type === 'pointerup' && !hit) {
    const old = offsets.get(id) ?? {x:0,y:0}
    offsets.set(id,{x:old.x+(p.x-start.x)/zoom/scene.clientWidth, y:old.y+(p.y-start.y)/zoom/scene.clientHeight})
  } else if (hit && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const from = performance.now()
    function settle(now) {
      const t = Math.max(0, (now-from)/2000)
      if (t >= 1) {
        returnFrame = 0
        layout()
        return
      }
      const displacement = Math.exp(-7*t) * (Math.cos(17*t) + .41*Math.sin(17*t))
      place(id,start.x+(p.x-start.x)*displacement,start.y+(p.y-start.y)*displacement)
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
  selected = branch = null
  offsets.clear()
  factors.clear()
  scale(1)
}
scene.addEventListener('wheel',e => {
  if (e.ctrlKey) {
    const id = [...nodes.keys()].find(id => nodes.get(id).contains(e.target))
    if (id == null || id > 16) return
    e.preventDefault()
    if (!fixed(id)) {
      factors.set(id,Math.max(.5,Math.min(2,(factors.get(id) ?? 1)-Math.sign(e.deltaY)*.1)))
      layout()
    }
    return
  }
  e.preventDefault()
  scale(zoom - Math.sign(e.deltaY)*.05)
},{passive:false})
scene.onclick = e => {
  if(e.target === scene) { selected = branch = null; layout() }
}
document.querySelector('#reset-scene').onclick = original
document.querySelector('#near').onclick = () => scale(zoom+.1)
document.querySelector('#far').onclick = () => scale(zoom-.1)
document.querySelector('#scale').onclick = () => scale(1)
marriages.onchange = original
noPhoto.onchange = backdrop.onchange = layout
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
      selected = null
      choose(id)
    }
    results.append(button)
  })
  if (!results.children.length) results.textContent = 'В этой семье такого имени нет.'
}
document.querySelector('#find').onclick = () => { query.value = ''; matches(); search.showModal() }
query.oninput = matches
const person = new URLSearchParams(location.search).get('person')
if (person === '4') selected = 4
layout()
new ResizeObserver(layout).observe(scene)
