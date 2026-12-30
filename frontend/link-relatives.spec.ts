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
        const link = { parentId: 'c', childId: 'e' }
        expect(await response.json()).toEqual(link)
        await expect(page.getByText('Сохранить связь')).toHaveCount(0)
        await expect(page.locator('section svg path')).toHaveCount(4)
        const after = await read()
        expect(after.cards).toEqual(before.cards)
        expect(after.links).toHaveLength(before.links.length + 1)
        expect(after.links).toEqual(expect.arrayContaining([...before.links, link]))
        console.log(mode, after.cards.map(c => c.id), after.links)
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})
