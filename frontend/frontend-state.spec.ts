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
    await portrait(page, 'C').click()
    tree.personId = 'B'
    if (source === 'форма') {
      await page.route('**/api/tree/cards', r => r.abort())
      await button(page, 'Добавить родителя').click()
      await button(page, 'Попробовать ещё раз').click()
    } else await portrait(page, 'A').click()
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

test('Поздний GET после добавления · новая связь и подтверждённое имя видны вместе', async ({ page }) => {
  const tree = await open(page)
  await edit(page)
  const patch = hold(page, '/api/tree/cards/cA')
  await button(page, 'Сохранить имя').click()
  await portrait(page, 'C').click()
  const saved = card('D', 'Кирилл'), edge = link('D', 'C')
  tree.cards.push(saved)
  tree.links.push(edge)
  await page.route('**/api/tree/cards', r => r.fulfill({ status: 201, json: { card: saved, link: edge } }))
  const read = hold(page, '/api/tree')
  await page.locator('#name').fill('Кирилл')
  await button(page, 'Добавить родителя').click()
  const stale = await read
  await (await patch).fulfill({ json: { revision: 2 } })
  const label = page.locator('h2[data-person=A]')
  await expect(label).toHaveText('Валерия')
  await stale.fulfill({ json: { tree } })
  await expect(portrait(page, 'D')).toBeVisible()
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
