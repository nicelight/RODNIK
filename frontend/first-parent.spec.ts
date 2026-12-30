import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

test('FT-001-AC-001 · Первая связь на телефоне и после входа на компьютере', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  type Family = NonNullable<components['schemas']['FamilyTree']>
  let first: Family | undefined
  const name = 'Зуҳро'
  await run(binary, '', async directory => {
    socket = directory
    for (const mobile of [true, false]) {
      await run(binary, directory, async address => {
        const viewport = mobile ? { width: 360, height: 740 } : { width: 1440, height: 900 }
        const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true, hasTouch: mobile })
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
          const started = Date.now()
          await page.goto(address)
          const button = (name: string) => page.getByRole('button', { name, exact: true })
          await button('Войти через Telegram').click()
          if (mobile) {
            await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
            await button('Создать аккаунт').click()
            await page.getByLabel('Как вас зовут?').fill(name)
            await button('Начать дерево').click()
            await page.getByLabel('Имя мамы или папы').fill('Лола')
            await page.screenshot({ path: info.outputPath('add.png') })
            await button('Добавить родителя').click()
          }
          const family = page.getByRole('region', { name: 'Семейное дерево' })
          const child = family.getByRole('article', { name: 'Ваша карточка' })
          const parent = family.getByRole('article', { name: 'Родитель' })
          await expect(child.getByRole('heading', { name })).toBeInViewport()
          await expect(parent.getByRole('heading', { name: 'Лола' })).toBeInViewport()
          await expect(family.locator('svg path')).toBeInViewport()
          if (mobile) console.log('First link in automated mobile scenario (ms)', Date.now() - started)
          expect((await parent.boundingBox())!.y).toBeGreaterThan((await child.boundingBox())!.y)
          await page.screenshot({ path: info.outputPath(mobile ? 'phone.png' : 'desktop.png') })
          const response = await context.request.get(address + '/api/tree')
          expect(response.status()).toBe(200)
          const tree: Family = (await response.json()).tree
          expect(tree.cards).toHaveLength(2)
          const owner = tree.cards.find(c => c.personId === tree.personId)!
          const mother = tree.cards.find(c => c.name === 'Лола')!
          expect(owner.name).toBe(name)
          expect(tree.links).toEqual([{ parentId: mother.personId, childId: owner.personId, certainty: 'confirmed' as const, role: 'primary' as const }])
          const denied = await context.request.post(address + '/api/tree/parents', {
            headers: { 'X-Rodnik': '1' }, data: { name: 'Лола', childId: mother.personId },
          })
          expect(denied.status()).toBe(403)
          expect(await denied.text()).toBe('')
          console.log(viewport, tree, 'substituted child', denied.status())
          if (mobile) first = tree
          else expect(tree).toEqual(first)
          return JSON.stringify({
            treeId: tree.treeId, cardId: owner.id, personId: owner.personId, name,
            parentId: mother.personId, parentCardId: mother.id, parentName: mother.name,
          })
        } finally {
          await context.close()
        }
      })
    }
  })
  expect(existsSync(socket)).toBe(false)
})
