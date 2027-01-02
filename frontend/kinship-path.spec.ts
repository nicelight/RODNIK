import { test, expect, type Page, type Route } from '@playwright/test'

const origin = 'https://family.test'
const portrait = (page: Page, id: string) => page.locator('button[data-person="' + id + '"]')
const panel = (page: Page) => page.getByRole('region', { name: 'Объяснение родства' })
const card = (personId: string, name: string) => ({ id: 'c' + personId, personId, name, revision: 1, variants: [] })
const found = {
  kind: 'found', nodes: [{ personId: 'A', name: 'Али' }, { personId: 'B', name: 'Рашид' }, { personId: 'C', name: 'Марьям' }],
  steps: [
    { fromId: 'A', toId: 'B', direction: 'parent', type: 'parent', role: 'primary', certainty: 'confirmed', roleCode: 'father' },
    { fromId: 'B', toId: 'C', direction: 'parent', type: 'parent', role: 'primary', certainty: 'unconfirmed', roleCode: 'mother' },
  ], roleCode: 'grandmother',
}
const unknown = { kind: 'unknown', nodes: [], steps: [] }
const father = { kind: 'found', nodes: found.nodes.slice(0, 2), steps: found.steps.slice(0, 1), roleCode: 'father' }
const choose = async (page: Page, name: string) => {
  await page.getByRole('searchbox').fill(name)
  await page.getByRole('search').getByRole('button', { name, exact: true }).click()
}

async function open(page: Page, extended = false) {
  const tree = {
    treeId: 'family', personId: 'A',
    cards: [card('A', 'Али'), card('B', 'Рашид'), card('C', 'Марьям'), card('D', 'Зара')],
    links: [
      { parentId: 'B', childId: 'A', role: 'primary', certainty: 'confirmed' },
      { parentId: 'C', childId: 'B', role: 'primary', certainty: 'unconfirmed' },
    ],
    marriages: [] as { id: string, firstId: string, secondId: string, active: boolean }[],
  }
  if (extended) {
    tree.cards.push(card('E', 'Умар'), card('F', 'Саида'), card('G', 'Лола'), card('M', 'Вера'))
    for (const [parentId, childId] of [['B', 'E'], ['F', 'C'], ['G', 'C'], ['M', 'A']])
      tree.links.push({ parentId, childId, role: 'primary', certainty: 'confirmed' })
  }
  const pathFor = (first: string | null, second: string | null) => {
    if (first === 'A' && second === 'C') return found
    if (first === 'A' && second === 'B') return father
    if (extended && first === 'E' && second === 'C') return {
      ...found, nodes: [{ personId: 'E', name: 'Умар' }, ...found.nodes.slice(1)],
      steps: [{ ...found.steps[0], fromId: 'E' }, found.steps[1]],
    }
    if (extended && first === 'C' && second === 'E') return {
      kind: 'found', roleCode: 'grandson',
      nodes: [{ personId: 'C', name: 'Марьям' }, { personId: 'B', name: 'Рашид' }, { personId: 'E', name: 'Умар' }],
      steps: [
        { ...found.steps[1], fromId: 'C', toId: 'B', direction: 'child', roleCode: 'son' },
        { ...found.steps[0], fromId: 'B', toId: 'E', direction: 'child', roleCode: 'son' },
      ],
    }
    if (extended && first === 'A' && second === 'F') return {
      kind: 'found', roleCode: 'chain', nodes: [...found.nodes, { personId: 'F', name: 'Саида' }],
      steps: [...found.steps, { ...found.steps[0], fromId: 'C', toId: 'F', roleCode: 'mother' }],
    }
    return unknown
  }
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.fulfill({ path: 'dist-stage' + (path === '/' ? '/index.html' : path) })
    if (path === '/api/tree') return route.fulfill({ json: { tree } })
    if (path.startsWith('/api/tree/cards/') && path.endsWith('/private-photos')) return route.fulfill({json:{photos:[]}})
    if (path.startsWith('/api/tree/cards/')) {
      const card=tree.cards.find(c=>c.id===path.split('/').at(-1))
      return card?route.fulfill({json:{card}}):route.fulfill({status:404})
    }
    if (path === '/api/tree/kinship') {
      return route.fulfill({ json: pathFor(url.searchParams.get('firstId'), url.searchParams.get('secondId')) })
    }
    if (path === '/api/tree/search') return route.fulfill({ json: tree.cards.filter(card => card.name === url.searchParams.get('name')) })
    if (path === '/api/access/palette') return route.fulfill({ json: { palette: 'honey' } })
    if (path === '/api/access/invitations' || path === '/api/tree/relatives') return route.fulfill({ json: [] })
    return route.fulfill({ status: 204 })
  })
  await page.goto(origin)
  await expect(portrait(page, 'A')).toBeVisible()
  return tree
}

test('FT-004 AC-002 · известный путь содержит конкретную предположительную связь; неизвестность без роли', async ({ page }) => {
  await open(page)
  await choose(page, 'Марьям')
  await expect(panel(page)).toContainText('Бабушка')
  await expect(panel(page)).toContainText('Рашид')
  await expect(panel(page).getByText(/Не подтверждено/)).toHaveCount(1)
  await choose(page, 'Зара')
  await expect(panel(page)).toContainText('Недостаточно сведений о родстве')
  await expect(panel(page)).not.toContainText('Бабушка')
})

for (const status of [200, 401, 403, 503]) {
  test('FT-004 AC-002 · поздний ответ ' + status + ' не меняет свежую неизвестность', async ({ page }) => {
    await open(page)
    let release!: (route: Route) => void
    const held = new Promise<Route>(resolve => { release = resolve })
    await page.route('**/api/tree/kinship?**secondId=C', route => release(route), { times: 1 })
    await choose(page, 'Марьям')
    await expect(panel(page)).toContainText('Определяем родство')
    const late = await held
    await choose(page, 'Зара')
    await expect(panel(page)).toContainText('Недостаточно сведений о родстве')
    await late.fulfill(status === 200 ? { json: found } : { status }).catch(() => {})
    await expect(panel(page)).toContainText('Недостаточно сведений о родстве')
    await expect(panel(page)).not.toContainText('Марьям')
    await expect(portrait(page, 'A')).toBeVisible()
  })
}

test('FT-004 AC-002 · 403 скрывает прежнее дерево до сверки участника', async ({ page }) => {
  const tree = await open(page)
  await choose(page, 'Марьям')
  await expect(panel(page)).toContainText('Бабушка')
  let release!: (route: Route) => void
  const held = new Promise<Route>(resolve => { release = resolve })
  await page.route('**/api/tree?treeId=family', route => release(route), { times: 1 })
  await page.route('**/api/tree/kinship?**secondId=B', route => route.fulfill({ status: 403 }), { times: 1 })
  await choose(page, 'Рашид')
  await expect(panel(page)).toHaveCount(0)
  await expect(portrait(page, 'A')).toHaveCount(0)
  tree.personId = 'B'
  await (await held).fulfill({ json: { tree } })
  await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
})

test('FT-004 AC-002 · сетевой отказ отделён от неизвестности, повтор работает', async ({ page }) => {
  await open(page)
  await page.route('**/api/tree/kinship?**secondId=D', route => route.abort(), { times: 1 })
  await choose(page, 'Зара')
  await expect(panel(page)).toContainText('Не удалось определить родство')
  await panel(page).getByRole('button', { name: 'Попробовать ещё раз' }).click()
  await expect(panel(page)).toContainText('Недостаточно сведений о родстве')
})

test('FT-004 AC-002 · текущий 401 закрывает дерево', async ({ page }) => {
  await open(page)
  await page.route('**/api/tree/kinship?**secondId=C', route => route.fulfill({ status: 401 }), { times: 1 })
  await choose(page, 'Марьям')
  await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
})

for (const changed of [false, true]) {
  test('FT-004 AC-002 · возврат из приглашения сверяет treeId/personId, смена=' + changed, async ({ page }) => {
    const tree = await open(page)
    await choose(page, 'Марьям')
    await expect(panel(page)).toContainText('Бабушка')
    await page.route('**/api/tree/invitations/preview', route =>
      route.fulfill({ status: 409, json: { code: 'already_member' } }), { times: 1 })
    await page.evaluate(() => { location.hash = 'fixture' })
    await expect(page.locator('.invitation-preview [role=alert]')).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    let release!: (route: Route) => void
    const held = new Promise<Route>(resolve => { release = resolve })
    await page.route('**/api/tree?treeId=family', route => release(route), { times: 1 })
    if (changed) tree.personId = 'B'
    await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
    const route = await held
    await expect(panel(page)).toHaveCount(0)
    await route.fulfill({ json: { tree } })
    if (changed) {
      await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
      await expect(panel(page)).toHaveCount(0)
    } else {
      await expect(panel(page)).toContainText('Бабушка')
    }
  })
}

test('FT-004 W1 · обычный портрет определяет пару участник → выбранный человек', async ({ page }) => {
  await open(page)
  await expect(panel(page)).toHaveCount(0)
  const reading = page.waitForRequest(request => request.url().includes('/api/tree/kinship?'))
  await portrait(page, 'B').click()
  const query = new URL((await reading).url()).searchParams
  expect(Object.fromEntries(query)).toEqual({ treeId: 'family', firstId: 'A', secondId: 'B' })
  await expect(panel(page)).toContainText('Отец')
  await expect(panel(page)).toContainText('Али')
  await portrait(page, 'A').click()
  await expect(panel(page)).toHaveCount(0)
})

const compare = (page: Page) => page.getByRole('button', { name: 'Сравнить двух людей', exact: true })
const endCompare = (page: Page) => page.getByRole('button', { name: 'Завершить сравнение', exact: true })
const swap = (page: Page) => page.getByRole('button', { name: 'Поменять местами', exact: true })
const pairPanel = (page: Page) => page.getByRole('region', { name: 'Выбор пары для родства' })
const lines = (page: Page) => page.locator('svg path[data-parent]').evaluateAll(nodes => Object.fromEntries(nodes.map(node => [
  node.getAttribute('data-parent') + ':' + node.getAttribute('data-child'),
  { d: node.getAttribute('d'), width: node.getAttribute('stroke-width'), effect: node.getAttribute('vector-effect'),
    color: getComputedStyle(node).stroke, highlighted: node.getAttribute('data-kinship-path') },
])))
const groupIds = (page: Page) => page.locator('button.in-group').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-person')).sort())

test('FT-004 W2 RED/GREEN · обычный путь меняет только цвет SVG', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await page.evaluate(() => document.fonts.ready)
  const baseline = await lines(page)
  expect(Object.keys(baseline).sort()).toEqual(['B:A', 'C:B'])
  await portrait(page, 'C').click()
  await expect(panel(page)).toContainText('Бабушка')
  await expect(page.locator('path[data-parent="B"][data-child="A"]')).toHaveAttribute('data-kinship-path', 'true')
  const result = await lines(page)
  for (const key of Object.keys(baseline)) {
    expect(result[key].d).toBe(baseline[key].d)
    expect(result[key].width).toBe(baseline[key].width)
    expect(result[key].effect).toBe('non-scaling-stroke')
    expect(result[key].color).not.toBe(baseline[key].color)
  }
  console.log('owner-path geometry/color', JSON.stringify({ baseline, result }))
})

test('FT-004 W2 RED/GREEN · отдельная пара, направление и выделение для переноса', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await portrait(page, 'C').click({ modifiers: ['Control'] })
  expect(await groupIds(page)).toEqual(['C'])
  await compare(page).click()
  await portrait(page, 'A').click()
  await portrait(page, 'C').click()
  await expect(panel(page)).toContainText('Бабушка')
  await expect(pairPanel(page)).toContainText('Али')
  await expect(pairPanel(page)).toContainText('Марьям')
  expect(await groupIds(page)).toEqual(['C'])
  await page.keyboard.press('Escape')
  await expect(pairPanel(page)).toHaveCount(0)
  expect(await groupIds(page)).toEqual(['C'])
})

for (const status of [200, 403]) {
  test('FT-004 W2 · общий сегмент, смена направления и устаревший ' + status + ' сохраняют геометрию и группу', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page, true)
    await page.evaluate(() => document.fonts.ready)
    const before = await lines(page)
    expect(Object.keys(before).sort()).toEqual(['B:A', 'B:E', 'C:B', 'M:A'])
    const queries: string[] = []
    page.on('request', request => {
      if (request.url().includes('/api/tree/kinship?')) queries.push(request.url())
    })
    await portrait(page, 'E').click({ modifiers: ['Control'] })
    expect(await groupIds(page)).toEqual(['E'])
    expect(queries).toHaveLength(0)
    await page.evaluate(() => {
      const writes: string[] = []
      Object.assign(window, { kinshipWrites: writes })
      const observer = new MutationObserver(records => {
        for (const record of records) if (record.type === 'attributes') writes.push(record.attributeName!)
      })
      observer.observe(document.querySelector('.family-tree svg')!, {
        subtree: true, attributes: true, attributeFilter: ['d', 'stroke-width', 'vector-effect'],
      })
    })
    await compare(page).click()
    await portrait(page, 'A').click()
    await portrait(page, 'C').click()
    await expect(panel(page)).toContainText('Бабушка')
    const first = await lines(page)
    await pairPanel(page).getByRole('button', { name: /Первый человек/ }).click()
    await portrait(page, 'E').click()
    await expect(pairPanel(page)).toContainText('Умар')
    await expect(page.locator('path[data-parent="B"][data-child="E"]')).toHaveAttribute('data-kinship-path', 'true')
    const second = await lines(page)
    for (const key of Object.keys(before)) {
      expect(second[key].d).toBe(before[key].d)
      expect(second[key].width).toBe(before[key].width)
      expect(second[key].effect).toBe('non-scaling-stroke')
    }
    expect(first['B:A'].color).not.toBe(before['B:A'].color)
    expect(second['B:A'].color).toBe(before['B:A'].color)
    expect(second['C:B'].color).toBe(first['C:B'].color)
    expect(second['C:B'].highlighted).toBe('true')
    expect(second['B:E'].color).not.toBe(before['B:E'].color)
    expect(second['M:A'].color).toBe(before['M:A'].color)
    expect(await page.evaluate(() => (window as unknown as { kinshipWrites: string[] }).kinshipWrites)).toEqual([])
    console.log('shared segments and geometry', JSON.stringify({ before, first, second, geometryWrites: 0 }))
    await swap(page).click()
    await expect(panel(page)).toContainText('Внук')
    await expect(pairPanel(page)).toContainText('Первый человек: Марьям')
    await expect(pairPanel(page)).toContainText('Второй человек: Умар')
    await swap(page).click()
    await expect(panel(page)).toContainText('Бабушка')
    let release!: (route: Route) => void
    const held = new Promise<Route>(resolve => { release = resolve })
    await page.route('**/api/tree/kinship?**firstId=C&secondId=E', route => release(route), { times: 1 })
    await swap(page).click()
    await expect(panel(page)).toContainText('Определяем родство')
    const late = await held
    await choose(page, 'Зара')
    await expect(panel(page)).toContainText('Недостаточно сведений о родстве')
    await late.fulfill(status === 200 ? { json: found } : { status }).catch(() => {})
    await expect(panel(page)).toContainText('Недостаточно сведений о родстве')
    await expect(page.locator('path[data-kinship-path=true]')).toHaveCount(0)
    expect(await groupIds(page)).toEqual(['E'])
    await page.goBack()
    await expect(pairPanel(page)).toHaveCount(0)
    expect(await groupIds(page)).toEqual(['E'])
    await expect(portrait(page, 'A')).toBeVisible()
  })
}

test('FT-004 W2 · свёрнутая ветвь раскрывает только ID пути и возвращает исходный вид', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, true)
  await portrait(page, 'C').click()
  await page.getByRole('button', { name: 'Свернуть ветвь', exact: true }).click()
  await expect(portrait(page, 'C')).toHaveCount(0)
  await expect(portrait(page, 'F')).toHaveCount(0)
  await expect(portrait(page, 'G')).toHaveCount(0)
  const base = await page.locator('button[data-person]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-person')).sort())
  await compare(page).click()
  await portrait(page, 'A').click()
  await choose(page, 'Саида')
  await expect(panel(page)).toContainText('Марьям')
  await expect(panel(page)).toContainText('Саида')
  await expect(portrait(page, 'C')).toHaveCount(0)
  await panel(page).getByRole('button', { name: 'Показать скрытые участки пути' }).click()
  await expect(portrait(page, 'C')).toBeVisible()
  await expect(portrait(page, 'F')).toBeVisible()
  await expect(portrait(page, 'G')).toHaveCount(0)
  await panel(page).getByRole('button', { name: 'Вернуть ветви' }).click()
  await expect(portrait(page, 'C')).toHaveCount(0)
  await expect(portrait(page, 'G')).toHaveCount(0)
  await endCompare(page).click()
  await expect(pairPanel(page)).toHaveCount(0)
  await expect(portrait(page, 'F')).toHaveCount(0)
  expect(await page.locator('button[data-person]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-person')).sort())).toEqual(base)
  console.log('temporary reveal base IDs', base, 'extra path IDs C,F; G untouched')
})

test('FT-004 W2 · брак подсвечивается по точному ID без изменения геометрии', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const tree = await open(page)
  tree.marriages.push({ id: 'z-old', firstId: 'A', secondId: 'D', active: false },
    { id: 'a-current', firstId: 'A', secondId: 'D', active: true })
  let marriageId = 'a-current', active = true
  await page.route('**/api/tree/kinship?**secondId=D', route => route.fulfill({ json: {
    kind: 'found', nodes: [{ personId: 'A', name: 'Али' }, { personId: 'D', name: 'Зара' }],
    steps: [{ fromId: 'A', toId: 'D', direction: 'spouse', type: 'marriage', certainty: 'confirmed',
      marriageId, active, roleCode: active ? 'wife' : 'formerWife' }],
    roleCode: active ? 'wife' : 'formerWife',
  } }))
  await page.reload()
  await expect(portrait(page, 'D')).toBeVisible()
  const original = await lines(page)
  await portrait(page, 'D').click()
  await expect(panel(page)).toContainText('Жена')
  await expect(panel(page).locator('[data-marriage-id="a-current"]')).toHaveAttribute('data-kinship-path', 'true')
  await expect(portrait(page, 'A')).toHaveAttribute('data-kinship-marriages', 'a-current')
  await expect(portrait(page, 'D')).toHaveAttribute('data-kinship-marriages', 'a-current')
  expect(await lines(page)).toEqual(original)
  expect(await page.locator('[data-divorce-marriage-id="z-old"][data-kinship-path=true]').count()).toBe(0)
  tree.marriages[1].active = false
  active = false
  await page.reload()
  await choose(page, 'Зара')
  await expect(panel(page)).toContainText('Бывшая жена')
  await expect(panel(page).locator('[data-marriage-id="a-current"]')).toHaveAttribute('data-kinship-path', 'true')
  await expect(page.locator('[data-divorce-marriage-id="z-old"][data-kinship-path=true]')).toHaveCount(0)
})

test('FT-004 W2 · перенос и зум не вычисляют путь повторно', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, true)
  let reads = 0
  page.on('request', req => { if (req.url().includes('/api/tree/kinship?')) reads++ })
  await portrait(page, 'C').click()
  await expect(panel(page)).toContainText('Бабушка')
  expect(reads).toBe(1)
  await portrait(page, 'B').click({ modifiers: ['Control'] })
  const before = await lines(page)
  const rect = await portrait(page, 'B').boundingBox()
  expect(rect).not.toBeNull()
  const { x, y, width, height } = rect!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2 - 55, y + height / 2, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => (await lines(page))['B:A'].d).not.toBe(before['B:A'].d)
  await expect(page.locator('path[data-parent="B"][data-child="A"]')).toHaveAttribute('data-kinship-path', 'true')
  await page.getByRole('button', { name: 'Приблизить' }).click()
  await page.waitForTimeout(100)
  expect(reads).toBe(1)
  expect(await groupIds(page)).toEqual(['B'])
  await expect(panel(page)).toContainText('Бабушка')
  expect((await lines(page))['B:A'].width).toBe('1.8')
})

test('FT-004 W2 · поздний ответ старого сравнения после входа другого участника', async ({ page }) => {
  const tree = await open(page)
  await compare(page).click()
  await portrait(page, 'A').click()
  let release!: (route: Route) => void
  const held = new Promise<Route>(resolve => { release = resolve })
  await page.route('**/api/tree/kinship?**firstId=A&secondId=C', route => release(route), { times: 1 })
  await portrait(page, 'C').click()
  await expect(panel(page)).toContainText('Определяем родство')
  const late = await held
  tree.personId = 'B'
  await page.evaluate(() => {
    const channel = new BroadcastChannel('rodnik-logout')
    channel.postMessage('login')
    channel.close()
  })
  await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
  await expect(pairPanel(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Попробовать ещё раз', exact: true }).click()
  await expect(portrait(page, 'B')).toBeVisible()
  await late.fulfill({ status: 401 }).catch(() => {})
  await expect(portrait(page, 'B')).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
  await expect(pairPanel(page)).toHaveCount(0)
})

test('FT-004 W2 · Назад из настроек закрывает только настройки, затем пару', async ({ page }) => {
  await open(page)
  await compare(page).click()
  await portrait(page, 'A').click()
  await portrait(page, 'C').click()
  await expect(panel(page)).toContainText('Бабушка')
  await page.getByRole('button', { name: 'Настройки', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(pairPanel(page)).toBeVisible()
  await expect(panel(page)).toContainText('Бабушка')
  await page.goBack()
  await expect(pairPanel(page)).toHaveCount(0)
  await expect(portrait(page, 'A')).toBeVisible()
})
