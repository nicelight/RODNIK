import { test, expect, type Page } from '@playwright/test'

const origin = 'https://family.test'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const portrait = (page: Page, id: string) => page.locator('button[data-person="' + id + '"]')
const card = (personId: string, name: string) => ({ id: 'c' + personId, personId, name, revision: 1, variants: [] as string[] })
const link = (parentId: string, childId: string) => ({ parentId, childId, role: 'primary', certainty: 'confirmed' })

async function open(page: Page, admin = false) {
  const tree = {
    treeId: 'family', personId: 'A',
    cards: [card('A', 'Вера'), card('B', 'Али'), card('C', 'Анна')],
    links: [link('A', 'C')],
    marriages: [{ id: 'm', firstId: 'A', secondId: 'B', active: true }],
  }
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.fulfill({ path: 'dist-stage' + (['/', '/admin'].includes(path) ? '/index.html' : path) })
    if (path === '/api/tree') return route.fulfill({ json: { tree } })
    if (path.endsWith('/private-photos')) return route.fulfill({json:{photos:[]}})
    if (path.startsWith('/api/tree/cards/') && route.request().method() === 'GET') {
      if (url.searchParams.get('viewerPersonId') !== tree.personId || url.searchParams.get('treeId') !== tree.treeId) return route.fulfill({ status: 403 })
      const found = tree.cards.find(c => c.id === path.split('/').at(-1))
      return found ? route.fulfill({ json: { card: found } }) : route.fulfill({ status: 404 })
    }
    if (path === '/api/tree/kinship') return route.fulfill({ json: { kind: 'unknown', nodes: [], steps: [] } })
    if (path === '/api/access/palette') return route.fulfill({ json: { palette: 'honey' } })
    if (path === '/api/tree/invitations') return route.fulfill({ status: 201, json: { id: '10', token: 'example' } })
    if (path === '/api/access/admin/counts') return route.fulfill({ json: { online: 2, registered: 3 } })
    if (path === '/api/access/admin/accounts') return route.fulfill({ json: { total: 1, page: 1, accounts: [{ id: 'test-id', lastHeartbeatAt: null }] } })
    if (path === '/api/access/invitations' || path === '/api/tree/relatives') return route.fulfill({ json: [] })
    return route.fulfill({ status: 204 })
  })
  await page.goto(origin + (admin ? '/admin' : '/'))
  if (!admin) await expect(portrait(page, 'A')).toBeVisible()
  return tree
}

// Отдаём ответ только после проверки промежуточного экрана.
function hold(page: Page, path: string) {
  return new Promise<import('@playwright/test').Route>(resolve => {
    void page.route('**' + path, route => resolve(route), { times: 1 })
  })
}

const closeCard = async (page: Page) => {
  const panel = page.getByRole('region', { name: 'Карточка человека' })
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(panel).toHaveCount(0)
}
async function reopenCard(page: Page) {
  await button(page, 'Карточка').click()
  await expect(page.getByRole('region', { name: 'Карточка человека' })).toBeVisible()
}
async function edit(page: Page) {
  await portrait(page, 'A').click()
  const opened = page.waitForResponse('**/api/tree?treeId=family')
  await button(page, 'Уточнить имя').click()
  await (await opened).finished()
  await page.locator('#edit-name').fill('Валерия')
}

async function divorce(page: Page) {
  await page.locator('.marriage-history summary').click()
  await button(page, 'Расторгнуть этот брак').click()
  await button(page, 'Подтвердить развод').click()
}

for (const source of ['добавление', 'развод', 'список приглашений', 'имя']) {
  test('Пустой 403 · ' + source + ' · дерево недоступно до сверки прав', async ({ page }) => {
    const tree = await open(page)
    if (source === 'имя') await edit(page)
    const check = hold(page, '/api/tree?treeId=family')
    if (source === 'имя') {
      await page.route('**/api/tree/cards/cA', r => r.fulfill({ status: 403 }))
      await button(page, 'Сохранить имя').click()
    } else if (source === 'список приглашений') {
      await page.route('**/api/access/invitations?*', r => r.fulfill({ status: 403 }))
      await portrait(page, 'A').click()
    } else {
      await portrait(page, 'A').click()
      await button(page, 'Пригласить').click()
      await expect(page.locator('input[readonly]')).toBeVisible()
      if (source === 'развод') {
        await page.route('**/api/tree/marriages/m', r => r.fulfill({ status: 403 }))
        await divorce(page)
      } else {
        await page.route('**/api/tree/cards', r => r.fulfill({ status: 403 }))
        await button(page, 'Добавить родителя').click()
      }
    }
    const pending = await check
    await expect(page.locator('h2[data-person],input[readonly],#edit-name')).toHaveCount(0)
    await expect(button(page, 'Скопировать приглашение')).toHaveCount(0)
    await pending.abort()
    await expect(button(page, 'Попробовать ещё раз')).toBeVisible()
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    if (source !== 'имя') tree.personId = 'B'
    await button(page, 'Попробовать ещё раз').click()
    if (source === 'имя') await expect(page.locator('#edit-name')).toHaveValue('Валерия')
    else {
      await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
      await expect(page.locator('h2[data-person],input[readonly]')).toHaveCount(0)
    }
  })
}

for (const source of ['форма', 'редактор']) {
  test('Другой участник того же дерева · ' + source, async ({ page }) => {
    const tree = await open(page)
    await edit(page)
    await closeCard(page)
    await portrait(page, 'C').click()
    tree.personId = 'B'
    if (source === 'форма') {
      await page.route('**/api/tree/cards', r => r.abort())
      await button(page, 'Добавить родителя').click()
      await button(page, 'Попробовать ещё раз').click()
    } else { await portrait(page, 'A').click(); await button(page, 'Карточка').click() }
    await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
    await expect(page.locator('html')).not.toHaveAttribute('data-palette')
    await button(page, 'Попробовать ещё раз').click()
    await portrait(page, 'A').click()
    await expect(button(page, 'Уточнить имя')).toBeVisible()
    await expect(page.locator('#edit-name')).toHaveCount(0)
  })
}

test('Сбой добавления · адресат, все поля и блокировка сохраняются при навигации и сбое сверки', async ({ page }) => {
  const tree = await open(page)
  await portrait(page, 'C').click()
  await page.locator('#name').fill('Марьям')
  await page.locator('form details summary').click()
  await page.locator('#variants').fill('Мария')
  await page.locator('#relative-gender').selectOption('female')
  await page.locator('#parent-role-new').selectOption('additionalBiological')
  await page.getByRole('checkbox').check()
  await page.route('**/api/tree/cards', r => r.abort())
  const submit = button(page, 'Добавить родителя')
  await submit.click()
  await expect(submit).toBeDisabled()
  await page.route('**/api/tree', r => r.abort(), { times: 1 })
  await button(page, 'Попробовать ещё раз').click()
  await expect(page.getByRole('alert')).toContainText('Не удалось открыть дерево')
  await portrait(page, 'A').click()
  await expect(page.locator('#name')).toHaveValue('')
  await portrait(page, 'C').click()
  await expect(submit).toBeDisabled()
  await button(page, 'Попробовать ещё раз').click()
  await expect(submit).toBeEnabled()
  await expect(page.locator('#name')).toHaveValue('Марьям')
  await expect(page.locator('#variants')).toHaveValue('Мария')
  await expect(page.locator('#relative-gender')).toHaveValue('female')
  await expect(page.locator('#parent-role-new')).toHaveValue('additionalBiological')
  await expect(page.getByRole('checkbox')).toBeChecked()
  await submit.click()
  tree.cards.push(card('D', 'Марьям'))
  tree.links.push({ ...link('D', 'C'), role: 'additionalBiological', certainty: 'unconfirmed' })
  await button(page, 'Попробовать ещё раз').click()
  await expect(page.getByRole('alert')).toContainText('появились новые карточки')
  await expect(submit).toBeDisabled()
  await expect(page.locator('#name')).toHaveValue('Марьям')
})

test('Потерянный развод и отказ другой записи · сверяем именно исходный брак', async ({ page }) => {
  const tree = await open(page)
  await portrait(page, 'A').click()
  await page.route('**/api/tree/marriages/m', r => r.abort())
  await divorce(page)
  await expect(button(page, 'Подтвердить развод')).toBeDisabled()
  await page.route('**/api/tree/cards', r => r.fulfill({ status: 409, json: { code: 'additional_parent_limit' } }))
  await page.locator('#parent-role-new').selectOption('additionalBiological')
  await button(page, 'Добавить родителя').click()
  await expect(button(page, 'Расторгнуть этот брак')).toBeDisabled()
  tree.marriages[0].active = false
  tree.marriages.push({ ...tree.marriages[0], id: 'new', active: true })
  await button(page, 'Обновить дерево').click()
  await expect(page.locator('[data-marriage-id=m]')).toContainText('Расторгнутый брак')
  await expect(page.locator('[data-marriage-id=new]')).toContainText('Действующий брак')
  await expect(button(page, 'Обновить дерево')).toHaveCount(0)
})

test('Поздний GET при сверке потерянного добавления · новая связь и подтверждённое имя видны вместе', async ({ page }) => {
  const tree = await open(page)
  await edit(page)
  const patch = hold(page, '/api/tree/cards/cA')
  await button(page, 'Сохранить имя').click()
  await closeCard(page)
  await portrait(page, 'C').click()
  const saved = card('D', 'Кирилл'), edge = link('D', 'C')
  tree.cards.push(saved)
  tree.links.push(edge)
  await page.route('**/api/tree/cards', r => r.abort())
  const read = hold(page, '/api/tree')
  await page.locator('#name').fill('Кирилл')
  await button(page, 'Добавить родителя').click()
  await button(page, 'Попробовать ещё раз').click()
  const stale = await read
  await (await patch).fulfill({ json: { revision: 2, card: { ...tree.cards[0], name: 'Валерия', revision: 2 } } })
  const label = page.locator('h2[data-person=A]')
  await expect(label).toHaveText('Валерия')
  await stale.fulfill({ json: { tree } })
  await expect(portrait(page, 'D')).toBeVisible()
  await expect(page.locator('path[data-parent=D][data-child=C]')).toHaveCount(1)
  await expect(label).toHaveText('Валерия')
})

for (const matches of [true, false]) {
  test('Потеря PATCH · сверка имени и вариантов · совпадение ' + matches, async ({ page }) => {
    const tree = await open(page)
    await edit(page)
    await page.locator('#edit-variants').fill('Валя')
    Object.assign(tree.cards[0], { name: 'Валерия', variants: [matches ? 'Валя' : 'Лера'], revision: 2 })
    let attempts = 0
    await page.route('**/api/tree/cards/cA', r => { attempts++; return r.abort() })
    const read = hold(page, '/api/tree?treeId=family')
    await button(page, 'Сохранить имя').click()
    const check = await read
    await expect(page.getByRole('alert')).toContainText('Не удалось подтвердить')
    await expect(page.locator('#edit-name')).toBeDisabled()
    await check.abort()
    await expect(button(page, 'Сохранить имя')).toBeDisabled()
    await button(page, 'Попробовать ещё раз').click()
    await expect(page.getByRole('alert')).toContainText(matches ? 'уже указаны эти данные' : 'Лера')
    await expect(page.locator('#edit-variants')).toHaveValue('Валя')
    await expect(button(page, 'Сохранить имя')).toHaveCount(0)
    expect(attempts).toBe(1)
  })
}

test('Развод не переносит черновик супруга в карточку владельца', async ({ page }) => {
  const tree = await open(page)
  await page.locator('#name').fill('Родитель А')
  await portrait(page, 'B').click()
  await page.locator('#name').fill('Родитель Б')
  await page.route('**/api/tree/marriages/m', r => r.fulfill({ json: { ...tree.marriages[0], active: false } }))
  await divorce(page)
  await expect(page.getByText('Выбранный брак расторгнут.')).toBeVisible()
  await expect(page.locator('#name')).toHaveValue('Родитель Б')
  await portrait(page, 'A').click()
  await expect(page.locator('#name')).toHaveValue('Родитель А')
})

for (const revoke of [false, true]) {
  const action = revoke ? 'Отзыв' : 'Выпуск'
  test(action + ' · потеря ответа, сбой сверки и несколько ссылок', async ({ page }) => {
    await open(page)
    await page.route('**/api/access/invitations?*', r => r.fulfill({ json: ['9'] }))
    await portrait(page, 'C').click()
    const issue = button(page, 'Пригласить')
    if (revoke) {
      await issue.click()
      await expect(page.locator('input[readonly]')).toBeVisible()
    }
    const mutation = hold(page, revoke ? '/api/access/invitations/revoke' : '/api/tree/invitations')
    const list = hold(page, '/api/access/invitations?*')
    await (revoke ? button(page, 'Отозвать приглашение № 10') : issue).click()
    const write = await mutation
    await expect(page.locator('input[readonly],textarea[readonly]')).toHaveCount(0)
    await expect(issue).toBeDisabled()
    await write.abort()
    const check = await list
    expect(new URL(check.request().url()).searchParams.get('cardId')).toBe('cC')
    await expect(issue).toBeDisabled()
    await check.abort()
    await expect(page.getByRole('alert')).toContainText('Не удалось загрузить приглашения')
    await expect(issue).toBeDisabled()
    await expect(button(page, 'Скопировать приглашение')).toHaveCount(0)
    await page.route('**/api/access/invitations?*', r => r.fulfill({ json: revoke ? ['9'] : ['9', '10'] }))
    await button(page, 'Попробовать ещё раз').click()
    await expect(issue).toBeEnabled()
    await expect(button(page, 'Отозвать приглашение № 9')).toBeEnabled()
    await expect(button(page, 'Отозвать приглашение № 10')).toHaveCount(revoke ? 0 : 1)
    await expect(page.locator('input[readonly]')).toHaveCount(0)
  })

  test(action + ' · после 403 и подтверждения чтения можно сообщить именно об отказе записи', async ({ page }) => {
    const tree = await open(page)
    await portrait(page, 'C').click()
    if (revoke) await button(page, 'Пригласить').click()
    const read = hold(page, '/api/tree?treeId=family')
    await page.route(revoke ? '**/api/access/invitations/revoke' : '**/api/tree/invitations',
      r => r.fulfill({ status: 403, json: { feedbackKey: 'test-key' } }))
    await button(page, revoke ? 'Отозвать приглашение № 10' : 'Пригласить').click()
    const check = await read
    await expect(page.locator('h2[data-person],input[readonly]')).toHaveCount(0)
    await check.fulfill({ json: { tree } })
    await expect(page.getByRole('alert')).toContainText(revoke ? 'Не удалось отозвать' : 'Нельзя пригласить')
    await expect(button(page, 'Написать разработчикам')).toBeVisible()
    await expect(portrait(page, 'C')).toBeVisible()
  })
}

test('Повторное открытие карточки во время выпуска ждёт завершения записи и сверяет ID', async ({ page }) => {
  await open(page)
  await portrait(page, 'C').click()
  const issue = hold(page, '/api/tree/invitations')
  await button(page, 'Пригласить').click()
  const request = await issue
  await portrait(page, 'A').click()
  await portrait(page, 'C').click()
  await expect(button(page, 'Пригласить')).toBeDisabled()
  await page.route('**/api/access/invitations?*', r => r.fulfill({ json: ['10'] }))
  await request.fulfill({ status: 201, json: { id: '10', token: 'example' } })
  await expect(button(page, 'Отозвать приглашение № 10')).toBeEnabled()
  await expect(page.locator('input[readonly]')).toHaveCount(0)
})

for (const admin of [true, false]) {
  test((admin ? 'Админка' : 'Аккаунт') + ' · выход скрывает данные до проверки сеанса', async ({ page }) => {
    await open(page, admin)
    if (admin) {
      await page.locator('dd button').first().click()
      await expect(page.getByText('test-id')).toBeVisible()
    } else {
      await edit(page)
      await button(page, 'Настройки').click()
    }
    const logout = hold(page, '/api/access/logout')
    const read = hold(page, admin ? '/api/access/admin/counts' : '/api/access/session')
    await button(page, 'Выйти').click()
    const write = await logout
    await expect(page.locator('dd button,#edit-name,h2[data-person]')).toHaveCount(0)
    await expect(page.getByText('test-id')).toHaveCount(0)
    await write.abort()
    const check = await read
    await expect(page.getByText(/Не удалось выйти/)).toHaveCount(0)
    await expect(page.locator('dd button,#edit-name,h2[data-person]')).toHaveCount(0)
    await check.abort()
    await expect(page.getByRole('alert')).toContainText('Не удалось проверить')
    if (admin) await page.route('**/api/access/admin/counts', r => r.fulfill({ status: 401 }))
    await button(page, 'Попробовать ещё раз').click()
    if (admin) {
      await expect(page.getByLabel('Логин')).toBeVisible()
      await expect(page.getByText('test-id')).toHaveCount(0)
    } else {
      await expect(page.getByText(/Не удалось выйти/)).toBeVisible()
      await portrait(page, 'A').click()
      await expect(page.locator('#edit-name')).toHaveCount(0)
    }
  })
}

test('Двойной обрыв при смене оттенка · повтор после открытия настроек только читает', async ({ page }) => {
  await open(page)
  await button(page, 'Настройки').click()
  await button(page, 'Интерфейс').click()
  const methods: string[] = []
  await page.route('**/api/access/palette', route => {
    methods.push(route.request().method())
    return methods.length <= 2 ? route.abort() : route.fulfill({ json: { palette: 'spring' } })
  })
  await button(page, 'Вода').click()
  await expect(page.getByRole('alert')).toContainText('Не удалось проверить')
  await page.goBack()
  await expect(button(page, 'Настройки')).toBeFocused()
  await button(page, 'Настройки').click()
  await button(page, 'Интерфейс').click()
  await button(page, 'Попробовать ещё раз').click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'spring')
  expect(methods).toEqual(['PATCH', 'GET', 'GET'])
})

for (const source of ['приглашение', 'выход']) {
  test('Смена сеанса и «Назад» · поздний ответ не возвращает дерево · ' + source, async ({ page }) => {
    await open(page)
    const leaving = source === 'выход'
    const late = hold(page, leaving ? '/api/access/session' : '/api/tree/invitations')
    if (leaving) {
      await page.route('**/api/access/logout', r => r.abort())
      await button(page, 'Настройки').click()
      await button(page, 'Выйти').click()
    } else {
      await portrait(page, 'C').click()
      await button(page, 'Пригласить').click()
      await button(page, 'Настройки').click()
    }
    const route = await late
    await page.evaluate(() => {
      const channel = new BroadcastChannel('rodnik-logout')
      channel.postMessage('login')
      channel.close()
    })
    const changed = page.getByText('Сеанс изменился или завершён.')
    await expect(changed).toBeVisible()
    await route.fulfill(leaving ? { status: 204 } : { status: 201, json: { id: '10', token: 'example' } })
    await page.evaluate(() => history.pushState({}, '', location.href))
    await page.goBack()
    await expect(changed).toBeVisible()
    await expect(page.locator('h2[data-person],input[readonly],textarea[readonly]')).toHaveCount(0)
    await expect(button(page, 'Скопировать приглашение')).toHaveCount(0)
  })
}

async function visitInvitation(page: Page) {
  await page.route('**/api/tree/invitations/preview', route =>
    route.fulfill({ status: 409, json: { code: 'already_member' } }), { times: 1 })
  await page.evaluate(() => { location.hash = 'fixture' })
  await expect(page.locator('.invitation-preview [role=alert]')).toBeVisible()
  await expect(page.locator('button[data-person],#name,#edit-name,input[readonly]')).toHaveCount(0)
  await button(page, 'Закрыть').click()
}

test('Переход к приглашению сохраняет редактор и не снимает блокировку добавления другого адресата', async ({ page }) => {
  await open(page)
  await edit(page)
  await page.locator('#edit-variants').fill('Лера')
  await closeCard(page)
  await portrait(page, 'C').click()
  await page.locator('#name').fill('Роза')
  await page.route('**/api/tree/cards', route => route.abort())
  await button(page, 'Добавить родителя').click()
  await expect(page.getByRole('alert')).toContainText('Не удалось подтвердить добавление')
  await visitInvitation(page)
  await expect(page.locator('#name')).toHaveValue('Роза')
  await expect(button(page, 'Добавить родителя')).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('Не удалось подтвердить добавление')
  await portrait(page, 'A').click()
  await reopenCard(page)
  await expect(page.locator('#edit-name')).toHaveValue('Валерия')
  await expect(page.locator('#edit-variants')).toHaveValue('Лера')
  await page.getByRole('region',{name:'Карточка человека'}).getByRole('button',{name:'Отмена',exact:true}).click()
  await closeCard(page)
  await expect(page.locator('#name')).toHaveValue('')
  await portrait(page, 'C').click()
  await expect(page.locator('#name')).toHaveValue('Роза')
  await button(page, 'Попробовать ещё раз').click()
  await expect(button(page, 'Добавить родителя')).toBeEnabled()
})

test('Возврат из приглашения · другой участник той же семьи не видит черновик и оформление', async ({ page }) => {
  const tree = await open(page)
  await edit(page)
  tree.personId = 'B'
  const check = hold(page, '/api/tree?treeId=family')
  await visitInvitation(page)
  const request = await check
  await expect(page.locator('button[data-person],#edit-name')).toHaveCount(0)
  await request.fulfill({ json: { tree } })
  await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-palette')
  await button(page, 'Попробовать ещё раз').click()
  await portrait(page, 'A').click()
  await expect(button(page, 'Уточнить имя')).toBeVisible()
  await expect(page.locator('#edit-name')).toHaveCount(0)
})

test('Обращение по конкретному отказу · ввод, ожидание и точный повтор остаются у своей карточки', async ({ page }) => {
  await open(page)
  await page.route('**/api/tree/invitations', route =>
    route.fulfill({ status: 503, json: { feedbackKey: 'issue-' + route.request().postDataJSON().cardId } }))
  const phone = page.getByLabel('Телефон для ответа')
  const message = page.getByLabel('Сообщение разработчикам')
  for (const id of ['C', 'B']) {
    await portrait(page, id).click()
    await button(page, 'Пригласить').click()
    await button(page, 'Написать разработчикам').click()
    await expect(phone).toHaveValue('')
    await expect(message).toHaveValue('')
    await phone.fill(id === 'C' ? '+000 100' : '+000 200')
    await message.fill('Ошибка ' + id)
  }
  await portrait(page, 'C').click()
  await visitInvitation(page)
  await expect(phone).toHaveValue('+000 100')
  await expect(message).toHaveValue('Ошибка C')
  const post = hold(page, '/api/access/invitation-feedback')
  await button(page, 'Отправить обращение').click()
  const write = await post
  await portrait(page, 'B').click()
  await expect(message).toHaveValue('Ошибка B')
  await expect(message).toBeEnabled()
  await portrait(page, 'C').click()
  await expect(message).toBeDisabled()
  await write.abort()
  const retry = hold(page, '/api/access/invitation-feedback')
  await button(page, 'Попробовать ещё раз').click()
  const same = await retry
  expect(same.request().postDataJSON()).toEqual({ feedbackKey: 'issue-cC', phone: '+000 100', message: 'Ошибка C' })
  expect(same.request().postData()).toBe(write.request().postData())
  await same.fulfill({ status: 204 })
  await expect(page.getByText('Обращение отправлено.')).toBeVisible()
  await portrait(page, 'B').click()
  await expect(message).toHaveValue('Ошибка B')
})

for (const revoke of [false, true]) {
  test('401 после перехода в другую карточку закрывает сеанс · ' + (revoke ? 'отзыв' : 'выпуск'), async ({ page }) => {
    await open(page)
    await portrait(page, 'C').click()
    if (revoke) await button(page, 'Пригласить').click()
    const pending = hold(page, revoke ? '/api/access/invitations/revoke' : '/api/tree/invitations')
    await button(page, revoke ? 'Отозвать приглашение № 10' : 'Пригласить').click()
    const write = await pending
    await portrait(page, 'A').click()
    await expect(button(page, 'Пригласить')).toBeEnabled()
    await button(page, 'Настройки').click()
    await write.fulfill({ status: 401 })
    await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
    await expect(page.locator('dialog,button[data-person],input[readonly]')).toHaveCount(0)
    await expect(page.locator('html')).not.toHaveAttribute('data-palette')
    await page.evaluate(() => history.pushState({}, '', location.href))
    await page.goBack()
    await expect(button(page, 'Пригласить')).toHaveCount(0)
  })
}

test('401 старого выпуска после нового входа не закрывает настройки и дерево нового участника', async ({ page }) => {
  const tree = await open(page)
  await portrait(page, 'C').click()
  const pending = hold(page, '/api/tree/invitations')
  await button(page, 'Пригласить').click()
  const write = await pending
  await page.evaluate(() => {
    const channel = new BroadcastChannel('rodnik-logout')
    channel.postMessage('login')
    channel.close()
  })
  tree.personId = 'B'
  await page.route('**/api/access/palette', r => r.fulfill({ json: { palette: 'leaf' } }))
  await button(page, 'Попробовать ещё раз').click()
  await expect(portrait(page, 'B')).toBeVisible()
  await button(page, 'Настройки').click()
  const late = page.waitForResponse('**/api/tree/invitations')
  await write.fulfill({ status: 401, json: { feedbackKey: 'old' } })
  await (await late).finished()
  await page.goBack()
  await expect(button(page, 'Настройки')).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'leaf')
  await expect(portrait(page, 'B')).toBeVisible()
  await expect(button(page, 'Написать разработчикам')).toHaveCount(0)
})

test('Поиск · запоздалое совпадение не возвращает прежнее имя, новая ревизия сразу видна на портрете', async ({ page }) => {
  const tree = await open(page)
  await edit(page)
  const delayed = hold(page, '/api/tree/search?*')
  const search = page.getByRole('searchbox')
  const result = page.getByRole('search').getByRole('button')
  await search.fill('Вера')
  const stale = await delayed
  const oldCard = { ...tree.cards[0] }
  await page.route('**/api/tree/search?*', r => r.fulfill({ json: [oldCard] }))
  await page.route('**/api/tree/cards/cA', r => {
    tree.cards[0] = { ...oldCard, name: 'Валерия', revision: 2 }
    return r.fulfill({ json: { revision: 2, card: tree.cards[0] } })
  })
  await button(page, 'Сохранить имя').click()
  await expect(portrait(page, 'A')).toHaveAccessibleName('Валерия')
  await stale.fulfill({ json: [oldCard] })
  await expect(page.getByRole('search')).toContainText('Совпадений нет')
  await expect(result).toHaveCount(0)
  const next = { ...tree.cards[0], revision: 3, name: 'Валя', variants: ['Лера'] }
  tree.cards[0] = next
  await page.route('**/api/tree/search?*', r => r.fulfill({ json: [next] }))
  await search.fill('Лера')
  await expect(result).toContainText('Валя')
  await expect(result).toContainText('Лера')
  await expect(portrait(page, 'A')).toHaveAccessibleName('Валя')
  await result.click()
  await button(page, 'Уточнить имя').click()
  await expect(page.locator('#edit-name')).toHaveValue('Валя')
  await expect(page.locator('#edit-variants')).toHaveValue('Лера')
})

test('Повторное открытие редактора убирает ошибку чтения, оставляет ввод и отказ записи', async ({ page }) => {
  await open(page)
  await portrait(page, 'A').click()
  await page.route('**/api/tree?treeId=family', route => route.abort(), { times: 1 })
  await button(page, 'Уточнить имя').click()
  await expect(page.getByRole('alert')).toContainText('Не удалось открыть дерево')
  await page.locator('#edit-name').fill('Валерия')
  const reopen = async () => {
    await closeCard(page)
    await portrait(page, 'C').click()
    const success = page.waitForResponse('**/api/tree?treeId=family')
    await portrait(page, 'A').click()
    await reopenCard(page)
    await (await success).finished()
    await expect(page.locator('#edit-name')).toHaveValue('Валерия')
  }
  await reopen()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.route('**/api/tree/cards/cA', r => r.fulfill({ status: 403, json: { code: 'approval_required' } }))
  await button(page, 'Сохранить имя').click()
  await expect(page.getByRole('alert')).toContainText('Нужно одобрение')
  await reopen()
  await expect(page.getByRole('alert')).toContainText('Нужно одобрение')
})

test('Добавление · только исходная форма заблокирована, карточка, связь и роли появляются без GET дерева', async ({ page }) => {
  await open(page)
  let reads = 0
  await page.route(/\/api\/tree(\?|$)/, r => { reads++; return r.abort() })
  const position = () => portrait(page, 'C').evaluate(el => el.closest('article')!.style.left)
  const initial = await position()
  const box = (await portrait(page, 'C').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2)
  await page.mouse.up()
  await expect.poll(position).not.toBe(initial)
  const manual = await position()
  await portrait(page, 'A').click()
  const pending = hold(page, '/api/tree/cards')
  await page.locator('#name').fill('Лола')
  await button(page, 'Добавить родителя').click()
  const post = await pending
  await expect(page.locator('#name')).toBeDisabled()
  await expect(button(page, 'Добавить родителя')).toBeDisabled()
  await expect(page.getByRole('searchbox')).toBeEnabled()
  await expect(button(page, 'Пригласить')).toBeEnabled()
  await expect(button(page, 'Уточнить имя')).toBeEnabled()
  await portrait(page, 'B').click()
  await page.locator('#name').fill('Другой ввод')
  await page.route('**/api/tree/relatives?*', route => route.fulfill({ json: [
    { personId: 'D', role: 'mother', certainty: 'confirmed' },
  ] }))
  await post.fulfill({ status: 201, json: { card: card('D', 'Лола'), link: link('D', 'A') } })
  await expect(portrait(page, 'D')).toBeVisible()
  await expect(page.locator('path[data-parent=D][data-child=A]')).toHaveCount(1)
  await expect(page.getByRole('article', { name: 'Мать', exact: true })).toBeVisible()
  await expect(portrait(page, 'B')).toHaveAttribute('aria-pressed', 'true')
  expect(await position()).toBe(manual)
  await expect(page.locator('#name')).toHaveValue('Другой ввод')
  await portrait(page, 'A').click()
  await expect(page.locator('#name')).toHaveValue('')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(reads).toBe(0)
})

test('Связь · обрыв POST разрешает точный повтор, повторный ответ не дублирует линию и не требует GET', async ({ page }) => {
  await open(page)
  let reads = 0
  await page.route(/\/api\/tree(\?|$)/, r => { reads++; return r.abort() })
  const writes: unknown[] = []
  await page.route('**/api/tree/links', r => {
    writes.push(r.request().postDataJSON())
    return writes.length === 1 ? r.abort() : r.fulfill({ json: link('B', 'C') })
  })
  const connect = async () => {
    await portrait(page, 'C').click()
    await button(page, 'Выбрать из дерева').click()
    await portrait(page, 'B').click()
    await button(page, 'Сохранить связь').click()
  }
  await connect()
  await expect(page.getByRole('alert')).toContainText('Не удалось подтвердить связь')
  await expect(page.locator('#parent-role-link')).toBeDisabled()
  await button(page, 'Попробовать ещё раз').click()
  const edge = page.locator('path[data-parent=B][data-child=C]')
  await expect(edge).toHaveCount(1)
  await connect()
  await expect(button(page, 'Сохранить связь')).toHaveCount(0)
  await expect(edge).toHaveCount(1)
  await expect(page.getByRole('alert')).toHaveCount(0)
  const payload = { treeId: 'family', ...link('B', 'C') }
  expect(writes).toEqual([payload, payload, payload])
  expect(reads).toBe(0)
})

test('Сохранение вариантов заново проверяет уже открытую выдачу', async ({ page }) => {
  const tree = await open(page)
  tree.cards[0].variants = ['Веруня']
  tree.cards[0].revision++
  await page.route('**/api/tree/search?*', r => r.fulfill({ json: tree.cards[0].variants.length ? [tree.cards[0]] : [] }))
  await portrait(page, 'A').click()
  await button(page, 'Уточнить имя').click()
  await expect(page.locator('#edit-variants')).toHaveValue('Веруня')
  await page.getByRole('searchbox').fill('Веруня')
  await expect(page.getByRole('search').getByRole('button')).toContainText('Веруня')
  await page.locator('#edit-variants').fill('')
  await page.route('**/api/tree/cards/cA', r => {
    expect(r.request().postDataJSON()).toEqual({ revision: 2, variants: [], treeId: 'family', viewerPersonId: 'A' })
    tree.cards[0].variants = []
    tree.cards[0].revision = 3
    return r.fulfill({ json: { revision: 3, card: { ...tree.cards[0], revision: 3 } } })
  })
  await button(page, 'Сохранить имя').click()
  await expect(page.getByRole('search')).toContainText('Совпадений нет')
  await expect(page.getByRole('search').getByRole('button')).toHaveCount(0)
})

test('Запоздалый развод не закрывает другую форму и не меняет её адресата', async ({ page }) => {
  const tree = await open(page)
  await portrait(page, 'A').click()
  const pending = hold(page, '/api/tree/marriages/m')
  await divorce(page)
  const post = await pending
  await expect(button(page, 'Подтвердить развод')).toBeDisabled()
  await expect(button(page, 'Добавить родителя')).toBeEnabled()
  await portrait(page, 'C').click()
  await page.locator('#name').fill('Для Анны')
  await post.fulfill({ json: { ...tree.marriages[0], active: false } })
  await expect(page.locator('article.paired')).toHaveCount(0)
  await expect(portrait(page, 'C')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#name')).toHaveValue('Для Анны')
  await expect(page.getByText('Выбранный брак расторгнут.')).toHaveCount(0)
})
