import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { devices, expect, test } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

type Family = NonNullable<components['schemas']['FamilyTree']>

test('FT-001-AC-016 · Имя и вариант в свёрнутой ветви и смена аккаунта', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  await run(binary, '', async directory => {
    socket = directory
    await run(binary, directory, async address => {
      const sql = (query: string) => execFileSync('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-h', directory,
        '-p', '5432', '-d', 'postgres', '-c', query], { encoding: 'utf8' }).trim()
      expect(sql('SHOW data_directory')).toBe(directory + '/data')
      const context = await browser.newContext({ ...devices['Pixel 5'], ignoreHTTPSErrors: true,
        recordVideo: { dir: info.outputPath('video'), size: devices['Pixel 5'].viewport } })
      const page = await context.newPage()
      context.setDefaultTimeout(5000)
      try {
        await context.route('**/*', route => new URL(route.request().url()).origin === address
          ? route.continue() : route.abort())
        await context.addInitScript(() => {
          Object.assign(window, { Telegram: { Login: {
            async auth(options: { nonce: string }, done: (proof: object) => void) {
              const response = await fetch('/fake-login', { method: 'POST', body: options.nonce })
              done({ id_token: await response.text() })
            },
          } } })
        })
        await page.goto(address)
        await page.getByText('Войти через Telegram').click()
        await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
        await page.getByText('Создать аккаунт').click()
        await page.getByLabel('Как вас зовут?').fill('Зуҳро')
        await page.getByText('Начать дерево').click()
        await expect(page.getByRole('article')).toBeVisible()
        sql(`INSERT INTO family_trees VALUES ('away');
          INSERT INTO people VALUES ('a'),('b'),('c'),('d');
          INSERT INTO cards(id,tree_id,person_id,name,variants)
            SELECT 'c-'||p.id,t.tree_id,p.id,p.name,p.variants FROM tree_memberships t CROSS JOIN
            (VALUES ('a','Лола','{}'::text[]),('b','Саида','{}'),('c','Ҷамшед','{Джамшед}')) p(id,name,variants);
          INSERT INTO parent_links SELECT tree_id,'a',person_id FROM tree_bindings
            UNION ALL SELECT tree_id,'b','a' FROM tree_bindings UNION ALL SELECT tree_id,'c','b' FROM tree_bindings;
          INSERT INTO cards(id,tree_id,person_id,name,variants) VALUES ('c-d','away','d','Ҷамшед','{Джамшед,Чужой}')`)
        await page.reload()
        const search = page.getByRole('searchbox')
        const result = page.getByRole('search').getByRole('button')
        const selected = page.locator('button[data-person="c"]')
        await expect(search).toBeVisible()
        await expect(selected).toHaveCount(0)
        const read = async (): Promise<Family> => (await (await context.request.get(address + '/api/tree')).json()).tree
        const tree = await read()
        const match = tree.cards.find(c => c.id === 'c-c')!
        expect(match).toMatchObject({ personId: 'c', name: 'Ҷамшед', variants: ['Джамшед'] })
        console.log('Pixel 5, cards', tree.cards.length, 'portraits', await page.getByRole('article').count())
        for (const spelling of ['Ҷамшед', 'Джамшед', 'Ҷамшед', 'Джамшед']) {
          await search.scrollIntoViewIfNeeded()
          await search.evaluate(el => el.addEventListener('input', () => {
            performance.mark('input')
            const observer = new MutationObserver(() => {
              if (!document.querySelector('[role=search] button')) return
              observer.disconnect()
              requestAnimationFrame(() => requestAnimationFrame(() => performance.measure('shown', 'input')))
            })
            observer.observe(el.parentElement!, { childList: true, subtree: true })
          }, { once: true }))
          const reply = page.waitForResponse(r => r.url().includes('/api/tree/search?'))
          await search.fill(spelling)
          const response = await reply
          expect(response.status()).toBe(200)
          expect(response.request().headers()['x-rodnik']).toBe('1')
          expect(await response.json()).toEqual([match])
          await expect(result).toHaveCount(1)
          await expect(result).toContainText('Ҷамшед')
          await expect(result).toBeInViewport()
          await page.waitForFunction(() => performance.getEntriesByName('shown').length > 0)
          const elapsed = await page.evaluate(() => {
            const duration = performance.getEntriesByName('shown')[0].duration
            performance.clearMeasures()
            return duration
          })
          console.log(spelling, await response.json(), 'input to frame ms', elapsed)
          // Подпись только в записи Playwright, после завершения замера.
          await page.evaluate(text => {
            const label = document.createElement('div')
            label.id = 'measurement'
            label.style.cssText = 'position:fixed;bottom:0;left:0;right:0;background:black;color:white;padding:8px;text-align:center;pointer-events:none'
            label.textContent = text
            document.body.append(label)
          }, `${spelling} → ${match.id} · ${elapsed.toFixed(1)} мс`)
          await result.tap()
          await expect(selected).toHaveAttribute('aria-pressed', 'true')
          const profile=page.getByRole('region',{name:'Карточка человека'})
          await expect(profile).toContainText('Ҷамшед')
          await expect(page.getByText('Чужой')).toHaveCount(0)
          await page.locator('#measurement').evaluate(el => el.remove())
          await profile.getByRole('button',{name:'Закрыть',exact:true}).click()
          await expect(profile).toHaveCount(0)
          await page.getByText('К центру').click()
        }
        await search.fill('Чужой')
        await expect(page.getByText('Совпадений нет.')).toBeVisible()
        await expect(result).toHaveCount(0)
        const denied = await context.request.get(address + '/api/tree/search?treeId=away&name=Джамшед')
        expect(denied.status()).toBe(403)
        expect(await denied.text()).toBe('')
        expect(await read()).toEqual(tree)

        // Вторая вкладка с открытой формой входа. Имитируем второго пользователя тестового Telegram.
        const other = await context.newPage()
        await other.route('**/api/access/session', route => route.fulfill({ status: 401 }), { times: 1 })
        await other.goto(address)
        await search.fill('Джамшед')
        await expect(result).toHaveCount(1)
        const first = sql('SELECT telegram_id FROM accounts WHERE id=1')
        try {
          sql(`UPDATE accounts SET telegram_id=990011 WHERE id=1;
            INSERT INTO accounts(telegram_id) VALUES (${first});
            INSERT INTO tree_memberships VALUES (2,'away');
            INSERT INTO tree_bindings VALUES (2,'away','d')`)
          await other.getByText('Войти через Telegram').click()
          await expect(other.locator('button[data-person="d"]')).toBeVisible()
          await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
          await expect(search).toHaveCount(0)
          await expect(page.getByText('Ҷамшед')).toHaveCount(0)
          await page.getByText('Попробовать ещё раз').click()
          await expect(page.locator('button[data-person="d"]')).toBeVisible()
          await search.fill('Чужой')
          await expect(result).toContainText('Чужой')
          let release!: () => void
          const delay = new Promise<void>(resolve => { release = resolve })
          let ready!: () => void
          const received = new Promise<void>(resolve => { ready = resolve })
          let delivered!: () => void
          const sent = new Promise<void>(resolve => { delivered = resolve })
          await page.route('**/api/tree/search?*', async route => {
            const response = await route.fetch()
            expect(response.status()).toBe(200)
            expect(await response.text()).toContain('Чужой')
            ready()
            await delay
            await route.fulfill({ response })
            delivered()
          })
          await search.fill('Ҷамшед')
          await received
          await other.getByRole('button', { name: 'Настройки' }).click()
          await other.getByText('Выйти').click()
          await expect(page.getByText('Сеанс изменился или завершён.')).toBeVisible()
          release()
          await sent
          await expect(search).toHaveCount(0)
          await expect(page.getByText(/Чужой|Ҷамшед/)).toHaveCount(0)
          expect((await context.request.get(address + '/api/tree/search?treeId=away&name=Джамшед')).status()).toBe(401)
          console.log('account switch c → d, delayed 200 after logout hidden, replay 401')
        } finally {
          sql(`DELETE FROM account_sessions WHERE account_id=2; DELETE FROM account_devices WHERE account_id=2;
            DELETE FROM tree_bindings WHERE account_id=2; DELETE FROM tree_memberships WHERE account_id=2;
            DELETE FROM accounts WHERE id=2; UPDATE accounts SET telegram_id=${first} WHERE id=1`)
        }
      } finally {
        await context.close()
        await page.video()!.saveAs(info.outputPath('search.webm'))
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})

test('FT-001-AC-016 · Отказ маячка закрывает только текущую выдачу', async ({ page }) => {
  const origin = 'https://family.test'
  const card = { id: 'a', personId: 'a', name: 'Лола', variants: [], revision: 1 }
  const tree: Family = { treeId: 'one', personId: 'a', cards: [card], links: [], marriages: [] }
  let releaseOld!: () => void
  const old = new Promise<void>(resolve => { releaseOld = resolve })
  let releaseSearch!: () => void
  const late = new Promise<void>(resolve => { releaseSearch = resolve })
  let beats = 0
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/access/heartbeat') {
      const beat = ++beats
      if (beat === 1) await old
      return route.fulfill({ status: beat === 3 ? 204 : 401 })
    }
    if (url.pathname === '/api/access/session') return route.fulfill({ status: 204 })
    if (url.pathname === '/api/access/palette') return route.fulfill({ json: { palette: 'honey' } })
    if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
    if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
    if (url.pathname === '/api/tree/search') {
      if (url.searchParams.get('name') === 'Лол') await late
      return route.fulfill({ json: [card] })
    }
    return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
  })
  await page.clock.install({ time: new Date('2027-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2027-01-01T00:01:00Z'))
  await page.goto(origin)
  const search = page.getByRole('searchbox')
  const result = page.getByRole('search').getByRole('button')
  await search.fill('Лола')
  await expect(result).toHaveText('Лола')
  await expect.poll(() => beats).toBe(1)
  await page.clock.fastForward(300000)
  await expect(search).toHaveCount(0, { timeout: 1500 })
  await expect(page.getByText('Лола')).toHaveCount(0)
  await page.getByText('Попробовать ещё раз').click()
  await search.fill('Лола')
  await expect(result).toHaveText('Лола')
  await expect.poll(() => beats).toBe(3)
  const failure = page.waitForResponse(r => r.url().endsWith('/heartbeat') && r.status() === 401)
  releaseOld()
  expect((await failure).status()).toBe(401)
  await expect(result).toHaveText('Лола')
  const pending = page.waitForRequest(r => r.url().includes('/api/tree/search?'))
  await search.fill('Лол')
  const request = await pending
  await page.clock.fastForward(300000)
  await expect(search).toHaveCount(0)
  releaseSearch()
  await request.response()
  await expect(page.getByText('Лола')).toHaveCount(0)
  await expect(page.getByRole('article')).toHaveCount(0)
})
