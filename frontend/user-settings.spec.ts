import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { devices, expect, test, type Page } from '@playwright/test'
import { run } from './browser-site'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

for (const mobile of [false, true]) {
  test('FT-035-AC-001 · возврат к дереву ' + (mobile ? 'Mini App' : 'сайт'), async ({ browser }) => {
    const context = await browser.newContext(mobile ? devices['Pixel 5'] : { viewport: { width: 1440, height: 900 } })
    try {
      const names = ['Али', 'Лола', 'Умар', 'Вера', 'Саида', 'Юсуф', 'Лейла', 'Иван']
      const tree = {
        treeId: 'family', personId: 'Али',
        cards: names.map((name, i) => ({ name, personId: name, id: 'c' + i, revision: 1, variants: [] })),
        marriages: [],
        links: [[1,0],[2,0],[3,1],[4,2],[5,3],[6,4],[7,5]]
          .map(([p,c]) => ({ parentId: names[p], childId: names[c], certainty: 'confirmed', role: 'primary' })),
      }
      const page = await context.newPage()
      page.setDefaultTimeout(4000)
      if (mobile) await page.addInitScript(() => {
        let close: (() => void) | undefined
        Object.assign(window, { Telegram: { WebApp: { BackButton: {
          show() { document.body.dataset.back = 'on' },
          hide() { delete document.body.dataset.back },
          onClick(fn: () => void) { close = fn },
          offClick(fn: () => void) { if (fn === close) close = undefined },
        } } } })
        window.addEventListener('mini-back', () => close?.())
      })
      let loads = 0
      await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://family.test') return route.abort()
        if (url.pathname === '/api/tree') {
          loads++
          return route.fulfill({ json: { tree } })
        }
        if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
        if (url.pathname === '/api/tree/kinship') return route.fulfill({ json: { kind: 'unknown', nodes: [], steps: [] } })
        if (url.pathname === '/api/access/palette') return route.fulfill({ json: { palette: 'honey' } })
        if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
        return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
      })
      await page.goto('https://family.test')
      const press = (name: string) => mobile ? button(page, name).tap() : button(page, name).click()
      await press('Вера')
      await press('Раскрыть ветвь')
      await expect(button(page, 'Юсуф')).toBeVisible()
      await press('Приблизить')
      if (mobile) await press('Выбрать')
      for (const name of ['Лола','Умар']) {
        if (mobile) await press(name)
        else await button(page, name).click({ modifiers: ['Control'] })
      }
      const portrait = button(page, 'Лола')
      const rect = (await portrait.boundingBox())!
      const x = rect.x + rect.width/2, y = rect.y + rect.height/2
      if (mobile) {
        const session = await context.newCDPSession(page)
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await page.waitForTimeout(80)
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x+14, y: y+8 }] })
        await page.waitForTimeout(100)
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x+14, y+8)
        await page.mouse.up()
      }
      await expect.poll(async () => (await portrait.boundingBox())!.x).toBeCloseTo(rect.x+14, 0)
      await expect(page.locator('.in-group')).toHaveCount(2)
      const gear = button(page, 'Настройки')
      await gear.scrollIntoViewIfNeeded()
      const family = page.locator('.family-tree')
      const state = () => family.evaluate(el => [scrollY, el.scrollTop, el.scrollLeft, el.innerHTML])
      const before = await state()
      const changes = await family.evaluateHandle(el => {
        const mutations: MutationRecord[] = []
        new MutationObserver(records => mutations.push(...records)).observe(el, { subtree: true, attributes: true, childList: true })
        return mutations
      })
      for (const method of ['button', 'esc', 'back', ...(mobile ? ['telegram'] : [])]) {
        await press('Настройки')
        const dialog = page.getByRole('dialog', { name: 'Настройки' })
        await expect(dialog).toBeVisible()
        await expect(button(page, 'Закрыть')).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(button(page, 'Выйти')).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(button(page, 'Закрыть')).toBeFocused()
        await press('Интерфейс')
        await expect(button(page, 'Мёд')).toHaveAttribute('aria-pressed', 'true')
        await dialog.evaluate(el => { el.style.maxHeight = '270px' })
        await dialog.locator('.content').hover()
        await page.mouse.wheel(0, 300)
        await expect.poll(() => dialog.locator('.content').evaluate(el => el.scrollTop)).toBeGreaterThan(0)
        await expect(button(page, 'Закрыть')).toBeInViewport()
        await page.mouse.click(5, 5)
        await page.mouse.wheel(0, 400)
        if (method === 'button') await press('Закрыть')
        if (method === 'esc') await page.keyboard.press('Escape')
        if (method === 'back') await page.goBack()
        if (method === 'telegram') {
          await expect(page.locator('body')).toHaveAttribute('data-back', 'on')
          await page.evaluate(() => dispatchEvent(new Event('mini-back')))
          await expect(page.locator('body')).not.toHaveAttribute('data-back', 'on')
        }
        await expect(dialog).toHaveCount(0)
        await expect(gear).toBeFocused()
        expect(await state()).toEqual(before)
        expect(loads).toBe(1)
        expect(await changes.evaluate(records => records.length)).toBe(0)
      }
      if (!mobile) {
        await press('Настройки')
        await press('Интерфейс')
        const palette = '**/api/access/palette'
        await page.route(palette, route => route.fulfill({ status: 403 }), { times: 1 })
        await press('Вода')
        const retry = page.getByRole('dialog').getByRole('button', { name: 'Попробовать ещё раз' })
        await retry.focus()
        await expect(retry).toBeFocused()
        let release!: () => void
        const held = new Promise<void>(resolve => { release = resolve })
        await page.route(palette, async route => {
          await held
          await route.fulfill({ json: { palette: 'spring' } })
        }, { times: 1 })
        try {
          const request = page.waitForRequest(palette)
          await page.keyboard.press('Enter')
          expect((await request).method()).toBe('PATCH')
          await expect(retry).toHaveCount(0)
          await expect(button(page, 'Закрыть')).toBeFocused()
          await page.keyboard.press('Escape')
          await expect(gear).toBeFocused()
          expect(await page.locator('.in-group').count()).toBe(2)
          expect(await state()).toEqual(before)
        } finally {
          release()
        }
      }
    } finally {
      await context.close()
    }
  })
}

test('FT-035-AC-002 и AC-003 · сеансы и личные оттенки', async ({ browser }, info) => {
  test.setTimeout(90000)
  const cluster = info.outputPath('cluster.test')
  const binary = info.outputPath('site.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', cluster, './access'], { cwd: '..' })
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './cmd/rodnik'], { cwd: '..' })
  const logins = Array.from({ length: 16 }, () => randomUUID())
  const config = {
    ADMIN_LOGIN: randomUUID(), ADMIN_PASSWORD: randomUUID(),
    STAGE_LOGINS: logins.join(','), STAGE_PASSWORD: randomUUID(),
  }
  let socket = ''
  await run(cluster, '', async directory => {
    socket = directory
    await run(binary, directory, async origin => {
      const context = await browser.newContext({ ignoreHTTPSErrors: true })
      const a = await context.newPage()
      const b = await browser.newPage({ ...devices['Pixel 5'], ignoreHTTPSErrors: true })
      const palette = origin + '/api/access/palette'
      const saved = async (page: Page) => (await (await page.request.get(palette)).json()).palette
      const enter = async (page: Page, account: number) => {
        await page.getByLabel('Логин').fill(logins[account])
        await expect(button(page, 'Настройки')).toHaveCount(0)
        await page.getByLabel('Пароль').fill(config.STAGE_PASSWORD)
        await button(page, 'Войти').click()
        await expect(page.getByRole('searchbox')).toBeVisible()
      }
      const open = async (page: Page) => {
        await button(page, 'Настройки').click()
        await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(4)
        await button(page, 'Интерфейс').click()
      }
      const check = async (page: Page, name: string) => {
        await expect(button(page, name)).toHaveAttribute('aria-disabled', 'false')
        await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true')
        await expect(button(page, name).locator('svg')).toBeVisible()
      }
      const logout = async (page: Page) => {
        await button(page, 'Аккаунт').click()
        await button(page, 'Выйти').click()
        await expect(page.getByLabel('Логин')).toBeVisible()
        await expect(page.locator('html')).not.toHaveAttribute('data-palette')
        expect((await page.request.get(palette)).status()).toBe(401)
      }
      try {
        for (const page of [a,b]) {
          page.setDefaultTimeout(6000)
          await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
          await page.goto(origin + '/stage')
        }
        await enter(a, 0)
        await open(a)
        await check(a, 'Мёд')
        await a.route(palette, r => r.fulfill({ status: 403 }), { times: 1 })
        await button(a, 'Вода').click()
        await expect(a.getByRole('alert')).toContainText('Не удалось сохранить оттенок')
        await check(a, 'Мёд')
        expect(await saved(a)).toBe('honey')
        await button(a, 'Попробовать ещё раз').click()
        await check(a, 'Вода')
        await expect(a.locator('.central span').first()).toHaveCSS('color', 'rgb(140, 232, 219)')
        await enter(b, 0)
        await open(b)
        await check(b, 'Вода')
        await logout(a)
        expect(await saved(b)).toBe('spring')
        await enter(a, 1)
        await open(a)
        await check(a, 'Мёд')
        const read = a.waitForResponse(r => r.url() === palette && r.request().method() === 'GET')
        await a.route(palette, async route => {
          expect((await route.fetch()).status()).toBe(200)
          await route.abort()
        }, { times: 1 })
        await button(a, 'Листва').click()
        expect((await read).status()).toBe(200)
        await check(a, 'Листва')
        await expect(a.getByRole('alert')).toHaveCount(0)
        expect(await saved(a)).toBe('leaf')
        expect(await saved(b)).toBe('spring')

        // Ответ старого сеанса приходит, когда в той же вкладке уже другой владелец.
        let release!: () => void
        const held = new Promise<void>(resolve => { release = resolve })
        const delayed = a.waitForResponse(r => r.url() === palette && r.request().method() === 'PATCH')
        await a.route(palette, async route => {
          const response = await route.fetch()
          await held
          await route.fulfill({ response })
        }, { times: 1 })
        await button(a, 'Мёд').click()
        await expect(a.locator('.central span').first()).toHaveCSS('color', 'rgb(245, 212, 156)')
        await expect.poll(() => saved(a)).toBe('honey')
        const other = await context.newPage()
        await other.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
        await other.goto(origin + '/stage')
        await button(other, 'Настройки').click()
        await button(other, 'Выйти').click()
        await expect(a.getByText('Сеанс изменился или завершён.')).toBeVisible()
        await expect(a.getByRole('dialog')).toHaveCount(0)
        await expect(a.locator('html')).not.toHaveAttribute('data-palette')
        await button(a, 'Попробовать ещё раз').click()
        await enter(a, 0)
        await open(a)
        await check(a, 'Вода')
        release()
        await delayed
        await check(a, 'Вода')
        await expect(a.locator('html')).toHaveAttribute('data-palette', 'spring')
        await button(a, 'Мёд').click()
        await check(a, 'Мёд')
        expect(await saved(a)).toBe('honey')
        await logout(a)
        await a.goto(origin + '/admin')
        await expect(a.getByLabel('Логин')).toBeVisible()
        await expect(button(a, 'Настройки')).toHaveCount(0)
        await a.goto(origin + '/stage#interview-example')
        await expect(a.getByLabel('Логин')).toBeVisible()
        await expect(button(a, 'Настройки')).toHaveCount(0)
      } finally {
        await context.close()
        await b.context().close()
      }
    }, config)
  })
  expect(existsSync(socket)).toBe(false)
})
