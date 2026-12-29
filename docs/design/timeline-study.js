import './design-study.js'

// В каждом ряду своя подборка и свой рассказ, в том числе об одном и том же дне.
const family = [
  { name:'Елена', keys:new Set(['elena','wedding','misha','liza']), events:[
    ['elena',1988,'Рождение',3,'У папы на обороте снимка написано «Елена, два часа от роду». На снимке одна моя ладошка.'],
    ['camera',2005,'Первый снимок',4,'Папа оставил в фотоаппарате один кадр. Я сняла маму у окна, а в стекле получилась ещё и я.'],
    ['wedding',2013,'Свадьба',2,'На первом танце у меня слетела туфля. Фарид тут же снял свои ботинки, и мы дотанцевали босиком.'],
    ['misha',2016,'Миша',null,'Миша засыпал только под звук воды. Дома на кухне по очереди дежурили все четверо.'],
    ['liza',2020,'Лиза',null,'Миша положил Лизе в колыбель свой компас. Сказал, чтобы она всегда знала, где наш дом.'],
  ] },
  { name:'Фарид', keys:new Set(['farid','diploma','misha','pamir']), events:[
    ['farid',1986,'Рождение',0,'Мама связала мне эти пинетки ещё до рождения. Спустя тридцать лет она принесла их Мише.'],
    ['diploma',2008,'Выпускной',1,'В тот день отец в первый раз надел мой пиджак. Свой он отдал мне, чтобы я вышел за дипломом.'],
    ['wedding',2013,'Свадьба',2,'Мы танцевали босиком. А когда оглянулись, у стены уже стояла в ряд обувь всех наших друзей.'],
    ['misha',2016,'Миша',null,'Сына я впервые держал на руках у окна. Внизу на улице мой отец подпрыгивал, чтобы его разглядеть.'],
    ['liza',2020,'Лиза',null,'Лиза сжала мой палец и уснула. Я боялся пошевелиться, пока Миша не принёс мне стул.'],
    ['pamir',2024,'Памир',5,'На берегу Лиза шептала имена всех домашних. Хотела, чтобы горы запомнили и тех, кто остался дома.'],
  ] },
]
const params = new URLSearchParams(location.search)
const preview = document.querySelector('.preview')
const lines = document.querySelector('#lifelines')
const portraits = document.querySelector('#portraits')
const branches = document.querySelector('#branches')
const memory = document.querySelector('#memory')
const other = document.querySelector('#other-voice')
const star = document.querySelector('#highlight')
const marriages = document.querySelector('#marriages')
const initials = document.querySelector('#initials')
const back = document.querySelector('#to-card')
if (['0','1','2'].includes(params.get('marriages'))) marriages.value = params.get('marriages')
initials.checked = params.get('initials') === '1'
const paired = () => marriages.value === '1'
let person = paired() && params.get('person') === '1' ? 1 : 0
let event = 'wedding'
if (person && back.getAttribute('href') === 'tree-study.html?card=0') back.href = 'tree-study.html?card=1'
const narrow = () => getComputedStyle(lines).getPropertyValue('--compact').trim() === '1'
const actor = i => portraits.querySelector('[data-person="' + i + '"]')
const track = i => lines.querySelector('.track[data-person="' + i + '"]')
const entry = (i,key) => track(i).querySelector('[data-event="' + key + '"]')

function photo(i) {
  return `<span class="photo" style="--row:0;--col:${i}" aria-hidden="true">${['Е','Ф','М','Л'][i]}</span>`
}
function milestone([id, year, title, frame]) {
  const image = frame === null ? photo(id === 'misha' ? 2 : 3) :
    `<span class="snapshot" style="--x:${frame%3};--y:${Math.floor(frame/3)}" aria-hidden="true">${title[0]}</span>`
  return `<li><button class="event" data-event="${id}" aria-controls="memory">
      <span class="when">${year}</span><span class="picture">${image}</span><span class="what">${title}</span>
    </button></li>`
}
for (const i of [1,0]) {
  const {name,events} = family[i]
  portraits.insertAdjacentHTML('beforeend', `<button data-person="${i}" aria-label="История · ${name}">
    <span class="likeness">${photo(i)}</span><span class="actor-name">${name}</span>
  </button>`)
  lines.insertAdjacentHTML('beforeend', `<section class="track" data-person="${i}" aria-label="${name}">
    <div class="track-head">
      <h2><span>${name}</span><span>Жизнь по годам</span></h2>
      <button class="mode" aria-pressed="false" aria-controls="years-${i}">
        <span>Все события</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
    </div>
    <ol id="years-${i}">${events.map(milestone).join('')}</ol>
  </section>`)
  const mode = track(i).querySelector('.mode')
  mode.onclick = () => {
    const full = track(i).classList.toggle('all')
    mode.setAttribute('aria-pressed',String(full))
    mode.querySelector('span').textContent = full ? 'Ключевые' : 'Все события'
  }
  actor(i).onclick = () => switchTo(i)
  for (const [key] of events) {
    entry(i,key).onclick = () => {
      person = i
      event = key
      update()
      if (narrow()) nodeWithMemory().scrollIntoView({block:'nearest'})
    }
  }
}

// Воспоминание стоит между линиями, а на телефоне — непосредственно под событием.
const nodeWithMemory = () => entry(person,event).parentElement
function placeMemory() {
  const target = narrow() ? nodeWithMemory() : lines
  if (memory.parentElement === target) return
  // При переносе рассказа браузер снимает фокус с кнопки внутри него.
  const focused = document.activeElement
  target.append(memory)
  if (memory.contains(focused)) focused.focus({preventScroll:true})
}
function switchTo(i) {
  person = i
  if (!entry(i,event)) event = 'wedding'
  update()
  if (narrow()) nodeWithMemory().scrollIntoView({block:'nearest'})
}
function update() {
  lines.classList.toggle('single', !paired())
  lines.classList.toggle('no-images', initials.checked)
  actor(1).hidden = track(1).hidden = !paired()
  actor(0).disabled = !paired()
  for (const [i,who] of family.entries()) {
    actor(i).setAttribute('aria-pressed', String(person === i))
    track(i).classList.toggle('current',person === i)
    for (const [key,year,title] of who.events) {
      const node = entry(i,key)
      const keyEvent = who.keys.has(key)
      node.classList.toggle('key',keyEvent)
      node.setAttribute('aria-label', `${who.name}, ${year}, ${title}${keyEvent ? ', ключевое событие' : ''}`)
      node.setAttribute('aria-pressed',String(person === i && key === event))
    }
  }
  const who = family[person]
  const [,year,title,,text] = who.events.find(item => item[0] === event)
  memory.querySelector('.signature').textContent = `${who.name} · ${title}, ${year}`
  memory.querySelector('blockquote').textContent = '«' + text + '»'
  other.hidden = !paired() || !entry(1-person,event)
  other.textContent = person ? 'Рассказ Елены' : 'Рассказ Фарида'
  star.hidden = person !== 0
  star.setAttribute('aria-pressed',String(who.keys.has(event)))
  placeMemory()
  drawLines()
}
other.onclick = () => switchTo(1-person)
star.onclick = () => {
  const keys = family[0].keys
  if (keys.has(event)) keys.delete(event)
  else keys.add(event)
  update()
}
marriages.onchange = () => {
  if (!paired() && person === 1) switchTo(0)
  else update()
}
initials.onchange = update

// Плавный переход от общей пары к двум независимым шкалам.
function drawLines() {
  if (narrow()) return
  const root = lines.getBoundingClientRect()
  const out = []
  for (const i of paired() ? [1,0] : [0]) {
    const face = actor(i).getBoundingClientRect()
    const list = track(i).querySelector('ol').getBoundingClientRect()
    const x = face.right - root.left - face.width * .24
    const y = face.top - root.top + face.height / 2
    const end = list.left - root.left
    const h = list.top - root.top + list.height / 2
    const dx = end-x
    out.push(`<path d="M${x} ${y} C${x+dx*.62} ${y},${x+dx*.38} ${h},${end} ${h}"/>`)
  }
  branches.innerHTML = out.join('')
}
const observer = new ResizeObserver(() => { placeMemory(); drawLines() })
for (const el of [lines,portraits,...lines.querySelectorAll('.track,ol'),memory]) observer.observe(el)
// Пустые кнопки воспоминания не должны появляться до заполнения обеих шкал.
lines.hidden = false
update()
