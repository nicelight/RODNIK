import { baseline, rules } from './design-options.js'

const tree = Boolean(document.querySelector('#scene'))
const timeline = Boolean(document.querySelector('#lifelines'))
const preview = document.querySelector('.preview')
const header = preview.querySelector('header')
header.innerHTML = `
  <a class="skip" href="#top">К содержимому</a>
  <div class="brand"><img src="rodnik-mark.svg" width="40" height="42" alt="">RODNIK</div>
  <nav aria-label="Разделы семьи">
    <a href="tree-study.html" ${tree ? 'aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M12 8v2c0 2-7 1-7 5m7-5c0 2 7 1 7 5"/></svg>Дерево
    </a>
    <a href="type-study.html" ${tree || timeline ? '' : 'aria-current="page"'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/></svg>Хроника
    </a>
  </nav>
  <div class="actions">
    ${tree ? '<button id="find" aria-label="Найти человека"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg></button>' : ''}
    <button id="tune" aria-label="Настроить оформление" aria-expanded="false" aria-controls="panel">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5m5 0h8M3 17h10m5 0h3"/><circle cx="10.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></svg>
      <span>Настроить</span>
    </button>
  </div>`

// Возврат с рассказа или таймлайна сохраняет положение дерева и карточки.
if (!tree && document.referrer && history.length > 1) {
  const from = new URL(document.referrer)
  const id = from.searchParams.get('card')
  if (from.origin === location.origin && id && (timeline || id === '4')) {
    const back = document.querySelector(timeline ? '#to-card' : '.byline')
    if (!timeline) back.title = 'Вернуться к карточке Веры'
    back.href = from.href
    back.onclick = e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      history.back()
    }
  }
}

const key = 'rodnik-design-draft'
const panel = document.createElement('aside')
panel.id = 'panel'
panel.hidden = true
panel.setAttribute('aria-label', 'Настройка оформления')
document.body.append(panel)
const tune = document.querySelector('#tune')
function showPanel(open) {
  panel.hidden = !open
  tune.setAttribute('aria-expanded', String(open))
  document.body.classList.toggle('editing', open)
  if (open) {
    panel.querySelector('.scroll').scrollTop = 0
    panel.querySelector('#close').focus({preventScroll: true})
  }
  else tune.focus()
}

function render(options) {
  preview.dataset.palette = options.palette
  preview.dataset.type = options.type
  preview.dataset.framing = options.framing
  const values = {
    light: options.light / 100,
    text: options.text + 'px',
    line: options.line / 10 + 'px',
    leading: options.leading / 100,
    glow: options.glow + '%',
    'card-width': options.cardWidth + '%',
    'sheet-height': options.sheetHeight + 'cqh',
    'portrait-scale': options.size / 100,
    'portrait-overlap': options.overlap / 100,
  }
  for (const [name,value] of Object.entries(values)) preview.style.setProperty('--' + name, value)
  preview.dispatchEvent(new CustomEvent('design', {detail: options}))
}

const fields = {
  palette: ['Оттенок · по умолчанию «Мёд»', ['Мёд', 'Вода', 'Листва']],
  light: ['Яркость пейзажа', '%'],
  type: ['Имена и заголовки', ['С засечками', 'Без засечек']],
  text: ['Размер текста', ' px'],
  leading: ['Межстрочный интервал', '%'],
  size: ['Размер портретов', '%'],
  overlap: ['Перекрытие пары', '%'],
  line: ['Толщина связей', ' px'],
  glow: ['Свечение', '%'],
  cardWidth: ['Ширина карточки', '%'],
  sheetHeight: ['Высота карточки', '%'],
  framing: ['Снимок в карточке', ['Широкий кадр', 'Целиком']],
}
function field(name) {
  const rule = rules[name]
  const [label, units] = fields[name]
  if (Array.isArray(rule)) {
    return `<fieldset><legend>${label}</legend><div class="choices">
      ${rule.map((value, i) => `<label><input type="radio" name="${name}" value="${value}"><span>${units[i]}</span></label>`).join('')}
    </div></fieldset>`
  }
  return `<label>${label}<output for="${name}"></output>
    <input type="range" id="${name}" name="${name}" min="${rule.min}" max="${rule.max}" step="${rule.step}"></label>`
}

panel.innerHTML = `
  <div class="bar"><h2>Оформление</h2><button id="close" aria-label="Закрыть настройки">×</button></div>
  <div class="scroll">
    <form id="options">
      ${tree ? `<div id="card-options">${['cardWidth','sheetHeight','framing'].map(field).join('')}</div>` : ''}
      ${['palette','light','type','text','leading', ...tree || timeline ? ['size','overlap','line','glow'] : []].map(field).join('')}
    </form>
    ${tree || timeline ? `<fieldset id="sample"><legend>Только для просмотра</legend>
      <label>Браки владельца
        <select id="marriages"><option value="1">Один</option><option value="0">Нет</option><option value="2">Два</option></select>
      </label>
      <label><input type="checkbox" id="initials">Без фотографий</label>
      ${tree ? `<label><input type="checkbox" id="backdrop">Только пейзаж</label>
      <p>Выберите портрет, затем нажмите «Карточка». Попробуйте открыть Веру. У неё есть снимок и рассказ о первом доме.</p>
      <p>Выделите родных рамкой или нажмите «Выбрать». Тяните портрет, чтобы передвинуть группу. Колесо меняет размер выделенных портретов, Ctrl и колесо — одного. «К центру» вернёт исходную раскладку.</p>`
        : '<p>Нажмите на год или фотографию, чтобы прочесть воспоминание. «Все события» покажет снимки вместо точек. Личные отметки действуют до перезагрузки.</p>'}
    </fieldset>` : ''}
    <p>Общие настройки действуют на всех страницах. Семья, снимки и рассказы вымышлены.</p>
    <button id="download">Скачать параметры JSON</button>
  </div>
  <div class="footer">
    <div class="pair">
      <button id="compare" aria-pressed="false">Сравнить</button>
      <button id="reset">Сбросить</button>
    </div>
    <button id="save">Запомнить для RODNIK</button>
    <output id="notice" role="status"></output>
  </div>`

const form = panel.querySelector('form')
const notice = panel.querySelector('#notice')
const save = panel.querySelector('#save')
const compare = panel.querySelector('#compare')
const reset = panel.querySelector('#reset')
let saved = null
let draft = { ...baseline }
let comparing = false
let connected = false
let saving = false
function storeDraft() {
  try {
    if (JSON.stringify(draft) === JSON.stringify(saved ?? baseline)) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, JSON.stringify(draft))
  } catch { notice.textContent = 'Черновик доступен до перехода со страницы.' }
}

function paint(message) {
  const current = comparing ? baseline : draft
  for (const input of form.elements) {
    if (!input.name) continue
    const value = current[input.name]
    if (input.type === 'radio') input.checked = input.value === value
    else {
      input.value = value
      const golden = ['overlap','cardWidth','sheetHeight'].includes(input.name) && value === baseline[input.name]
      input.previousElementSibling.textContent = (input.name === 'line' ? (value/10).toFixed(1).replace('.', ',') : value) + fields[input.name][1] + (golden ? ' · φ' : '')
    }
    input.disabled = comparing || saving
  }
  save.disabled = comparing || saving || !connected
  compare.disabled = reset.disabled = saving
  compare.textContent = comparing ? 'Мой вариант' : 'Сравнить'
  compare.title = comparing ? 'Вернуть мой вариант' : 'Посмотреть исходное оформление'
  compare.setAttribute('aria-pressed', String(comparing))
  reset.textContent = saved ? 'К сохранённому' : 'Сбросить'
  const same = JSON.stringify(draft) === JSON.stringify(saved ?? baseline)
  notice.textContent = message ?? (comparing ? 'Показан исходный вариант.' :
    !connected ? 'Нет связи с проектом. Можно скачать JSON.' :
    !same ? 'Черновик. Изменения ещё не сохранены.' :
    saved ? 'Выбор сохранён в проекте.' : 'Исходный вариант. Можно менять.')
  render(current)
}

form.oninput = ({target}) => {
  draft[target.name] = target.type === 'radio' ? target.value : target.valueAsNumber
  paint()
  storeDraft()
}
compare.onclick = () => { comparing = !comparing; paint() }
reset.onclick = () => {
  draft = { ...(saved ?? baseline) }
  comparing = false
  paint()
  storeDraft()
}
save.onclick = async () => {
  saving = true
  paint('Сохраняю…')
  try {
    const response = await fetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Rodnik-Design': 'save' },
      body: JSON.stringify(draft),
    })
    if (!response.ok) throw new Error()
    saved = await response.json()
    storeDraft()
    saving = false
    paint('Выбор сохранён в проекте.')
  } catch {
    saving = false
    paint('Не удалось сохранить. Повторите или скачайте JSON.')
  }
}
panel.querySelector('#download').onclick = () => {
  const a = document.createElement('a')
  a.download = 'rodnik-preferences.json'
  a.href = URL.createObjectURL(new Blob([JSON.stringify(comparing ? baseline : draft, null, 2)], {type: 'application/json'}))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
tune.onclick = () => showPanel(panel.hidden)
panel.querySelector('#close').onclick = () => showPanel(false)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) {
    e.preventDefault()
    showPanel(false)
  }
})

async function load() {
  try {
    const response = await fetch('/settings')
    if (!response.ok) throw new Error()
    saved = await response.json()
    if (saved) saved = { ...baseline, ...saved }
    connected = true
  } catch { /* Статический просмотр поддерживает экспорт. */ }
  draft = { ...(saved ?? baseline) }
  try { Object.assign(draft, JSON.parse(sessionStorage.getItem(key))) } catch { /* Хранилище отключено */ }
  paint()
  tune.disabled = false
  document.documentElement.dataset.ready = '1'
}
tune.disabled = true
render(baseline)
load()
window.addEventListener('pageshow', e => { if (e.persisted) load() })
