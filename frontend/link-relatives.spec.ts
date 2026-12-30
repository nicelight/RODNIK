import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { devices, expect, test } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

type Family = NonNullable<components['schemas']['FamilyTree']>

for (const mode of ['поиск', 'ветвь']) test(`FT-001-AC-003 · Связать готовые карточки · ${mode}`, async ({ browser }, info) => {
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
      const context = await browser.newContext({ ...devices['Pixel 5'], ignoreHTTPSErrors: true })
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
          INSERT INTO people VALUES ('a'),('b'),('c'),('d'),('e');
          INSERT INTO cards(id,tree_id,person_id,name,variants)
            SELECT 'c-'||p.id,t.tree_id,p.id,p.name,p.variants FROM tree_memberships t CROSS JOIN
            (VALUES ('a','Лола','{}'::text[]),('b','Саида','{}'),('e','Амина','{}'),('c','Ҷамшед','{Джамшед}')) p(id,name,variants);
          INSERT INTO parent_links SELECT tree_id,'a',person_id FROM tree_bindings
            UNION ALL SELECT tree_id,'b','a' FROM tree_bindings UNION ALL SELECT tree_id,'c','b' FROM tree_bindings;
          INSERT INTO cards(id,tree_id,person_id,name,variants) VALUES ('c-d','away','d','Ҷамшед','{Джамшед,Чужой}')`)
        await page.reload()
        const read = async (): Promise<Family> => (await (await context.request.get(address + '/api/tree')).json()).tree
        const before = await read()
        const person = (id: string) => page.locator(`button[data-person="${id}"]`)
        await person('e').tap()
        await page.getByText('Выбрать из дерева').tap()
        await expect(person('c')).toHaveCount(0)
        if (mode === 'поиск') {
          const search = page.getByRole('searchbox')
          const result = page.getByRole('search').getByRole('button')
          for (const spelling of ['Ҷамшед', 'Джамшед']) {
            const reply = page.waitForResponse(r => r.url().includes('/api/tree/search?'))
            await search.fill(spelling)
            expect(await (await reply).json()).toEqual([before.cards.find(card => card.id === 'c-c')])
            await expect(result).toHaveCount(1)
          }
          await result.tap()
        } else {
          await person('b').tap()
          await page.getByText('Раскрыть ветвь').tap()
          await person('c').tap()
        }
        await expect(page.locator('form strong')).toHaveText(['Родитель · Ҷамшед', 'Ребёнок · Амина'])
        expect(await read()).toEqual(before)
        const saved = page.waitForResponse(r => r.url().endsWith('/api/tree/links'))
        await page.getByText('Сохранить связь').tap()
        const response = await saved
        expect(response.request().headers()['x-rodnik']).toBe('1')
        expect(response.status()).toBe(200)
        const link = { parentId: 'c', childId: 'e', certainty: 'confirmed' as const, role: 'primary' as const }
        expect(await response.json()).toEqual(link)
        await expect(page.getByText('Сохранить связь')).toHaveCount(0)
        await expect(page.locator('section svg path')).toHaveCount(4)
        const after = await read()
        expect(after.cards).toEqual(before.cards)
        expect(after.links).toHaveLength(before.links.length + 1)
        expect(after.links).toEqual(expect.arrayContaining([...before.links, link]))
        const lookup = page.getByRole('searchbox')
        const match = page.getByRole('search').getByRole('button')
        await lookup.fill('Амина')
        await match.tap()
        await page.getByText('Выбрать из дерева').tap()
        await lookup.fill('Ҷамшед')
        await match.tap()
        await page.getByRole('checkbox', { name: 'Не подтверждено' }).check()
        const rejected = page.waitForResponse(r => r.url().endsWith('/api/tree/links') && r.status() === 409)
        await page.getByText('Сохранить связь').tap()
        expect(await (await rejected).json()).toEqual({ code: 'link_facts_conflict' })
        await expect(page.getByRole('alert')).toContainText('Связь уже существует с другими свойствами')
        expect(await read()).toEqual(after)
        await expect(page.locator('path[data-parent="c"][data-child="e"]')).toHaveAttribute('data-certainty', 'confirmed')
        console.log(mode, after.cards.map(c => c.id), after.links)
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})

test('FT-003-AC-002 · два брака, расторжение по ID и отдельный повторный брак', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  type Marriage = components['schemas']['Marriage']
  await run(binary, '', async directory => {
    socket = directory
    await run(binary, directory, async address => {
      const sql = (query: string) => execFileSync('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-h', directory,
        '-p', '5432', '-d', 'postgres', '-c', query], { encoding: 'utf8' }).trim()
      expect(sql('SHOW data_directory')).toBe(directory + '/data')
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true })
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
        const page = await context.newPage()
        page.setDefaultTimeout(5000)
        await page.goto(address)
        const button = (name: string) => page.getByRole('button', { name, exact: true })
        const person = (name: string) => page.locator('article').getByRole('button', { name, exact: true })
        await button('Войти через Telegram').click()
        await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
        await button('Создать аккаунт').click()
        await page.getByLabel('Как вас зовут?').fill('Али')
        await button('Начать дерево').click()
        await expect(person('Али')).toBeVisible()
        sql(`INSERT INTO people(id) VALUES ('wife1'),('wife2'),('child1'),('child2');
          INSERT INTO cards(id,tree_id,person_id,name,variants)
            SELECT 'c-'||p.id,t.tree_id,p.id,p.name,'{}'::text[] FROM tree_memberships t CROSS JOIN
            (VALUES ('wife1','Лола'),('wife2','Зухро'),('child1','Саид'),('child2','Надира')) p(id,name);
          INSERT INTO parent_links(tree_id,parent_id,child_id)
            SELECT tree_id,person_id,'child1' FROM tree_bindings
            UNION ALL SELECT tree_id,person_id,'child2' FROM tree_bindings
            UNION ALL SELECT tree_id,'wife1','child1' FROM tree_bindings
            UNION ALL SELECT tree_id,'wife2','child2' FROM tree_bindings;`)
        const read = async (): Promise<Family> => (await (await context.request.get(address + '/api/tree')).json()).tree
        const before = await read()
        const treeId = before.treeId
        await page.reload()
        const selectPair = async (a: string, b: string) => {
          await person(a).click()
          await page.getByRole('combobox', { name: 'Кого добавить?' }).selectOption('spouse')
          await expect(page.locator('#name')).toHaveCount(0)
          await button('Выбрать из дерева').click()
          await person(b).click()
          await expect(page.locator('form strong')).toHaveText([a, b])
        }
        const create = async (a: string, b: string): Promise<Marriage> => {
          await selectPair(a, b)
          const saved = page.waitForResponse(r => r.url().endsWith('/api/tree/marriages'))
          await button('Сохранить брак').click()
          const response = await saved
          expect(response.status()).toBe(200)
          expect(response.request().headers()['x-rodnik']).toBe('1')
          expect(response.request().method()).toBe('POST')
          await expect(page.getByText('Брак сохранён.', { exact: true })).toBeVisible()
          return await response.json()
        }
        const first = await create('Али', 'Лола')
        expect(await create('Лола', 'Али')).toEqual(first)
        const second = await create('Али', 'Зухро')
        expect(second.id).not.toBe(first.id)
        expect((await read()).marriages).toEqual(expect.arrayContaining([first, second]))
        const history = page.getByRole('complementary', { name: 'История браков' })
        const summary = history.locator('summary')
        await summary.click()
        const row = (id: string) => history.locator(`li[data-marriage-id="${id}"]`)
        await expect(row(first.id)).toContainText('Лола')
        await expect(row(second.id)).toContainText('Зухро')
        await row(first.id).getByRole('button', { name: 'Расторгнуть этот брак' }).click()
        const ended = page.waitForResponse(r => r.url().endsWith('/api/tree/marriages/' + first.id))
        await row(first.id).getByRole('button', { name: 'Подтвердить развод' }).click()
        const response = await ended
        expect(response.status()).toBe(200)
        expect(response.request().method()).toBe('PATCH')
        expect(response.request().postDataJSON()).toEqual({ treeId, active: false })
        const old: Marriage = await response.json()
        expect(old).toEqual({ ...first, active: false })
        await expect(row(first.id)).toContainText('Расторгнутый брак')
        await expect(row(second.id)).toContainText('Действующий брак')
        const repeat = await context.request.patch(address + '/api/tree/marriages/' + first.id, {
          headers: { 'X-Rodnik': '1' }, data: { treeId, active: false },
        })
        expect(await repeat.json()).toEqual(old)

        // Потерян ответ на успешно записанный новый союз. UI требует прочитать сервер.
        await selectPair('Али', 'Лола')
        let newMarriage: Marriage | undefined
        const lostResponse = async (route: import('@playwright/test').Route) => {
          const recorded = await route.fetch()
          expect(recorded.status()).toBe(200)
          newMarriage = await recorded.json()
          await route.abort()
        }
        await page.route('**/api/tree/marriages', lostResponse)
        await button('Сохранить брак').click()
        await expect(page.getByRole('alert')).toContainText('Не удалось подтвердить изменение брака')
        await expect(button('Сохранить брак')).toBeDisabled()
        await page.unroute('**/api/tree/marriages', lostResponse)
        await button('Обновить дерево').click()
        expect(newMarriage!.id).not.toBe(first.id)
        expect(newMarriage!.active).toBe(true)
        await page.reload()
        await person('Али').click()
        await history.locator('summary').click()
        await expect(row(old.id)).toContainText('Расторгнутый брак')
        await expect(row(newMarriage!.id)).toContainText('Действующий брак')
        await expect(row(second.id)).toContainText('Действующий брак')
        const after = await read()
        expect(after.marriages).toHaveLength(3)
        expect(after.marriages).toEqual(expect.arrayContaining([old, second, newMarriage!]))
        expect(after.links).toEqual(before.links)
        expect(after.cards).toEqual(before.cards)
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})
