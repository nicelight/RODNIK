import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

test('FT-001-AC-014 · Три поколения через безымянную карточку', async ({ browser }, info) => {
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
          await page.goto(address)
          const button = (name: string) => page.getByRole('button', { name, exact: true })
          await button('Войти через Telegram').click()
          if (mobile) {
            await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
            await button('Создать аккаунт').click()
            await page.getByLabel('Как вас зовут?').fill(name)
            await button('Начать дерево').click()
            const role = page.getByRole('combobox', { name: 'Кого добавить?' })
            await role.selectOption('separate')
            await expect(button('Добавить человека')).toBeDisabled()
            await page.getByLabel('Имя', { exact: true }).fill('Саид')
            await button('Добавить человека').click()
            await button('Саид').click()
            await button('Добавить родителя').click()
            await button('Родитель').click()
            await page.getByLabel('Имя мамы или папы').fill('Лола')
            await page.getByText('Варианты имени').click()
            await page.getByLabel('Каждый вариант с новой строки').fill('Лоло\nLola')
            await button('Добавить родителя').click()
          }
          await expect(button('Лола')).toBeVisible()
          const family = page.getByRole('region', { name: 'Семейное дерево' })
          await expect(family.locator('svg path')).toHaveCount(2)
          await expect(button(name)).toBeVisible()
          const ids = ['Саид', 'Родитель', 'Лола']
          const ys = await Promise.all(ids.map(async n => (await button(n).boundingBox())!.y))
          expect(ys[0]).toBeLessThan(ys[1])
          expect(ys[1]).toBeLessThan(ys[2])
          for (const n of [...ids, 'Родитель', 'Саид']) {
            await button(n).click()
            await expect(button(n)).toHaveAttribute('aria-pressed', 'true')
          }
          await page.screenshot({ path: info.outputPath(mobile ? 'phone.png' : 'desktop.png'), fullPage: true })
          const response = await context.request.get(address + '/api/tree')
          expect(response.status()).toBe(200)
          const tree: Family = (await response.json()).tree
          expect(tree.cards).toHaveLength(4)
          const child = tree.cards.find(c => c.name === 'Саид')!
          const middle = tree.cards.find(c => !c.name)!
          const grand = tree.cards.find(c => c.name === 'Лола')!
          expect(grand.variants).toEqual(['Лоло','Lola'])
          expect(tree.links).toHaveLength(2)
          expect(tree.links).toContainEqual({ parentId: grand.personId, childId: middle.personId })
          expect(tree.links).toContainEqual({ parentId: middle.personId, childId: child.personId })
          console.log(viewport, JSON.stringify(tree))
          if (mobile) first = tree
          else expect(tree).toEqual(first)
        } finally {
          await context.close()
        }
      })
    }
  })
  expect(existsSync(socket)).toBe(false)
})
