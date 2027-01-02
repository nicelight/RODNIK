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

async function open(page: Page) {
  const tree = {
    treeId: 'family', personId: 'A',
    cards: [card('A', 'Али'), card('B', 'Рашид'), card('C', 'Марьям'), card('D', 'Зара')],
    links: [
      { parentId: 'B', childId: 'A', role: 'primary', certainty: 'confirmed' },
      { parentId: 'C', childId: 'B', role: 'primary', certainty: 'unconfirmed' },
    ],
    marriages: [],
  }
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.fulfill({ path: 'dist-stage' + (path === '/' ? '/index.html' : path) })
    if (path === '/api/tree') return route.fulfill({ json: { tree } })
    if (path === '/api/tree/kinship') {
      const second = url.searchParams.get('secondId')
      return route.fulfill({ json: second === 'C' ? found : second === 'B' ? father : unknown })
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
