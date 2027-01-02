import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

test('FT-001-AC-002 · Уточнение имени и сохранение ввода', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  type Family = NonNullable<components['schemas']['FamilyTree']>
  const name = 'Зуҳро'
  await run(binary, '', async directory => {
    socket = directory
    await run(binary, directory, async address => {
      const viewport = { width: 360, height: 740 }
      const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true, hasTouch: true })
      try {
        await context.route('**/*', route => {
          const url = new URL(route.request().url())
          if (url.origin === address) return route.continue()
          if (url.href !== 'https://oauth.telegram.org/js/telegram-login.js') return route.abort()
          return route.fulfill({ contentType: 'text/javascript', body: `
            window.Telegram = { Login: { auth: async (options, done) => {
              const response = await fetch('/fake-login', { method: 'POST', body: options.nonce })
              done({ id_token: await response.text() })
            } } }
          ` })
        })
        const page = await context.newPage()
        page.setDefaultTimeout(5000)
        await page.goto(address)
        const button = (name: string) => page.getByRole('button', { name, exact: true })
        await button('Войти через Telegram').click()
        await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
        await button('Создать аккаунт').click()
        await page.getByLabel('Как вас зовут?').fill(name)
        await button('Начать дерево').click()
        await button('Добавить родителя').click()
        await button('Родитель').click()
        await page.getByLabel('Имя мамы или папы').fill('Лола')
        await button('Добавить родителя').click()
        await button('Лола').click()
        await button('Родитель').click()
        const read = async (): Promise<Family> => (await (await context.request.get(address + '/api/tree')).json()).tree
        const before = await read()
        const middle = before.cards.find(c => !c.name)!
        const sql = (query: string) => execFileSync('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-h', directory, '-p', '5432', '-d', 'postgres', '-c', query], { encoding: 'utf8' }).trim()
        expect(sql('SHOW data_directory')).toBe(directory + '/data')
        await button('Уточнить имя').click()
        const panel = page.getByRole('region',{name:'Карточка человека'})
        const close = async()=>{await panel.getByRole('button',{name:'Закрыть',exact:true}).click();await expect(panel).toHaveCount(0)}
        const openProfile = async()=>{await button('Карточка').click();await expect(panel).toBeVisible()}
        const field = page.getByLabel('Имя в карточке')
        const save = async (value: string, status: number) => {
          await field.fill(value)
          const response = page.waitForResponse(r => r.request().method() === 'PATCH')
          await button('Сохранить имя').click()
          const patch = await response
          expect(patch.status()).toBe(status)
          expect(patch.url()).toBe(address + '/api/tree/cards/' + middle.id)
          expect(patch.request().postDataJSON()).toEqual({ revision: status === 200 ? 1 : 2, name: value, treeId: before.treeId, viewerPersonId: before.personId })
          if (status === 403) expect(await patch.json()).toEqual({ code: 'approval_required' })
        }
        await save('Саид', 200)
        await close()
        await button('Саид').click()
        middle.name = 'Саид'
        middle.revision++
        expect(await read()).toEqual(before)
        try {
          sql(`INSERT INTO accounts(telegram_id,last_heartbeat_at) SELECT 81111,max(signed_in_at) FROM account_sessions;
            INSERT INTO tree_memberships SELECT a.id,c.tree_id FROM accounts a,cards c WHERE a.telegram_id=81111 AND c.name='Лола';
            INSERT INTO tree_bindings SELECT a.id,c.tree_id,c.person_id FROM accounts a,cards c WHERE a.telegram_id=81111 AND c.name='Лола'`)
          await button('Уточнить имя').click()
          await save('Саидҷон', 403)
          await expect(field).toHaveValue('Саидҷон')
          await expect(page.getByRole('alert')).toContainText('Нужно одобрение. Запрос не отправлен')
          expect(await read()).toEqual(before)
          expect(sql('SELECT count(DISTINCT (card_id,revision)) FROM card_change_history')).toBe('1')
          await page.screenshot({ path: info.outputPath('approval.png'), fullPage: true })
        } finally {
          sql(`DELETE FROM tree_bindings WHERE account_id=(SELECT id FROM accounts WHERE telegram_id=81111);
               DELETE FROM tree_memberships WHERE account_id=(SELECT id FROM accounts WHERE telegram_id=81111);
               DELETE FROM accounts WHERE telegram_id=81111`)
        }
        await close()
        await button('Лола').click()
        const refreshed = page.waitForResponse(r => r.url().includes('/api/tree?treeId='))
        await button('Саид').click()
        await openProfile()
        await refreshed
        await expect(field).toHaveValue('Саидҷон')
        const concurrent = await context.request.patch(address + '/api/tree/cards/' + middle.id, {
          headers: { 'X-Rodnik': '1' }, data: { revision: 2, name: 'Саидбек' },
        })
        expect(concurrent.status()).toBe(200)
        await save('Саидҷон', 409)
        await expect(field).toHaveValue('Саидҷон')
        await expect(page.getByRole('alert')).toContainText('Саидбек')
        await expect(button('Сохранить имя')).toHaveCount(0)
        await field.fill('Саид')
        await expect(field).toHaveValue('Саидбек')
        await expect(button('Сохранить имя')).toHaveCount(0)
        expect(sql('SELECT count(DISTINCT (card_id,revision)) FROM card_change_history')).toBe('2')
        await close()
        await button('Лола').click()
        const changed = await context.request.patch(address + '/api/tree/cards/' + middle.id, {
          headers: { 'X-Rodnik': '1' }, data: { revision: 3, variants: ['Saidbek'] },
        })
        expect(changed.status()).toBe(200)
        await button('Саидбек').click()
        await openProfile()
        const variants = page.getByLabel(/Каждый вариант/)
        await expect(variants).toHaveValue('Saidbek')
        await variants.fill('Saidbek\nСаидҷон')
        await expect(button('Сохранить имя')).toBeVisible()
        await variants.fill('Saidbek\n')
        await expect(button('Сохранить имя')).toHaveCount(0)
        await variants.fill('  \nSaidbek\n  ')
        await expect(button('Сохранить имя')).toHaveCount(0)
        expect(sql('SELECT count(DISTINCT (card_id,revision)) FROM card_change_history')).toBe('3')
        await field.fill('Саид')
        const saved = page.waitForResponse(r => r.request().method() === 'PATCH')
        await button('Сохранить имя').click()
        const response = await saved
        expect(response.request().postDataJSON()).toEqual({ revision: 4, name: 'Саид', treeId: before.treeId, viewerPersonId: before.personId })
        expect(response.status()).toBe(200)
        await expect(button('Саид')).toBeVisible()
        expect(sql('SELECT count(DISTINCT (card_id,revision)) FROM card_change_history')).toBe('4')
        expect((await read()).cards.find(c => c.id === middle.id)).toMatchObject({
          variants: ['Saidbek'], name: 'Саид', revision: 5,
        })
        await expect(button('Сохранить имя')).toHaveCount(0)
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})
